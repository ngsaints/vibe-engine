// Efeitos visuais por fase (pós-processamento): bloom, oclusão de ambiente e profundidade de campo.
// Dados em cena.userData.visual = { bloom 0..2, oclusao 0..1, desfoque 0..1, cinema 0..1, foco em metros (0 = no personagem) }
// Fase sem efeitos continua sendo desenhada direto, sem custo nenhum.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { personagemPrincipal } from './camera.js';
import { ehCelular } from './qualidade.js';
import { padroes } from '../../compartilhado/sdk.mjs';

export const VISUAL_PADRAO = padroes('visual');
export const completarVisual = (dados = {}) => ({ ...padroes('visual', dados), ...dados });
export const temVisual = (dados) => !!dados && (dados.bloom > 0 || dados.oclusao > 0 || dados.desfoque > 0 || dados.cinema > 0);

const SEM_DISTANCIA = 1000; // o que não tem nada atrás (céu) conta como muito longe

/** Material que escreve a distância até a câmera, em metros. Vale para malhas com ossos e instâncias. */
function materialDeDistancia() {
	const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
	material.onBeforeCompile = (programa) => {
		programa.vertexShader = programa.vertexShader
			.replace('void main() {', 'varying float vDistancia;\nvoid main() {')
			.replace('#include <project_vertex>', '#include <project_vertex>\nvDistancia = -mvPosition.z;');
		programa.fragmentShader = programa.fragmentShader
			.replace('void main() {', 'varying float vDistancia;\nvoid main() {')
			.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor = vec4(vDistancia, 0.0, 0.0, 1.0);');
	};
	return material;
}

// Desfoque em espiral: cada ponto vizinho entra na mistura se o próprio desfoque dele alcança até aqui.
const DESFOQUE = {
	uniforms: { tDiffuse: { value: null }, tDistancia: { value: null }, foco: { value: 8 }, raio: { value: 0 }, ponto: { value: new THREE.Vector2() } },
	vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
	fragmentShader: `
		uniform sampler2D tDiffuse, tDistancia;
		uniform float foco, raio;
		uniform vec2 ponto;
		varying vec2 vUv;
		float borrao(float d) { return clamp((abs(d - foco) - foco * 0.12 - 0.5) / (foco * 1.3 + 3.0), 0.0, 1.0) * raio; }
		void main() {
			float aqui = texture2D(tDistancia, vUv).r, meu = borrao(aqui), total = 1.0;
			vec3 cor = texture2D(tDiffuse, vUv).rgb;
			for (int i = 0; i < 90; i++) {
				float r = sqrt((float(i) + 0.5) / 90.0) * raio, a = float(i) * 2.39996323;
				vec2 onde = vUv + vec2(cos(a), sin(a)) * r * ponto;
				float d = texture2D(tDistancia, onde).r, dele = borrao(d);
				if (d > aqui) dele = min(dele, meu * 2.0); // o fundo não vaza por cima do que está nítido
				cor += mix(cor / total, texture2D(tDiffuse, onde).rgb, smoothstep(r - 0.75, r + 0.75, dele));
				total += 1.0;
			}
			gl_FragColor = vec4(cor / total, 1.0);
		}`,
};

// Acabamento de filme, já nas cores da tela: contraste em S, sombras frias, luzes quentes e cantos escurecidos.
const ACABAMENTO = {
	uniforms: { tDiffuse: { value: null }, forca: { value: 0 } },
	vertexShader: DESFOQUE.vertexShader,
	fragmentShader: `
		uniform sampler2D tDiffuse;
		uniform float forca;
		varying vec2 vUv;
		void main() {
			vec3 c = texture2D(tDiffuse, vUv).rgb;
			float l = dot(c, vec3(0.299, 0.587, 0.114));
			vec3 f = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
			f = mix(vec3(dot(f, vec3(0.299, 0.587, 0.114))), f, 1.1);
			f += mix(vec3(-0.012, 0.0, 0.022), vec3(0.022, 0.006, -0.018), smoothstep(0.15, 0.75, l));
			vec2 q = vUv - 0.5;
			f *= 1.0 - smoothstep(0.18, 0.62, dot(q, q)) * 0.45;
			f += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
			gl_FragColor = vec4(mix(c, f, forca), 1.0);
		}`,
};

/** Distância em que a imagem fica nítida: a escolhida ou, no automático, a do personagem principal. */
function distanciaDoFoco(cena, camera, dados) {
	if (dados.foco > 0) return dados.foco;
	const quem = personagemPrincipal(cena);
	if (!quem) return 8;
	camera.updateMatrixWorld();
	const d = -quem.getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse).z;
	return d > 1.5 ? d : 8; // em primeira pessoa a câmera está dentro do personagem
}

/** Desenha cenas com os efeitos em um WebGLRenderer. Monta as etapas só quando precisa. */
export function criarDesenhista(renderer) {
	let composer, etapas, chave = '';
	const tamanho = new THREE.Vector2(), corAntes = new THREE.Color();

	function descartar() {
		if (!composer) return;
		for (const passo of composer.passes) passo.dispose?.();
		composer.dispose();
		etapas.distancia?.dispose();
		etapas.material?.dispose();
		composer = etapas = undefined;
		chave = '';
	}

	function montar(cena, camera, dados) {
		const { x: largura, y: altura } = renderer.getDrawingBufferSize(tamanho);
		const perspectiva = !!camera.isPerspectiveCamera; // oclusão e desfoque não fazem sentido na vista 2D
		const quais = [dados.bloom > 0, perspectiva && dados.oclusao > 0, perspectiva && dados.desfoque > 0, dados.cinema > 0];
		const nova = [...quais, largura, altura].join();
		if (nova === chave) return;
		descartar();
		chave = nova;
		const [comBloom, comOclusao, comDesfoque, comCinema] = quais;
		composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(largura, altura, { type: THREE.HalfFloatType, samples: 4 }));
		etapas = { base: new RenderPass(cena, camera) };
		composer.addPass(etapas.base);
		if (comOclusao) {
			etapas.oclusao = new GTAOPass(cena, camera, largura, altura);
			etapas.oclusao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.5, scale: 1.2, samples: 16 });
			etapas.oclusao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 16 });
			composer.addPass(etapas.oclusao);
		}
		if (comDesfoque) {
			etapas.distancia = new THREE.WebGLRenderTarget(largura, altura, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
			etapas.material = materialDeDistancia();
			etapas.desfoque = new ShaderPass(DESFOQUE);
			etapas.desfoque.uniforms.tDistancia.value = etapas.distancia.texture;
			etapas.desfoque.uniforms.ponto.value.set(1 / largura, 1 / altura);
			composer.addPass(etapas.desfoque);
		}
		if (comBloom) {
			etapas.bloom = new UnrealBloomPass(new THREE.Vector2(largura, altura), 0.5, 0.45, 0.62);
			composer.addPass(etapas.bloom);
		}
		composer.addPass(new OutputPass()); // tom e cor da tela, como no desenho direto
		if (comCinema) {
			etapas.cinema = new ShaderPass(ACABAMENTO);
			composer.addPass(etapas.cinema);
		}
	}

	/** Desenha a distância de cada ponto; partículas e linhas ficam de fora. */
	function medir(cena, camera) {
		const escondidos = [];
		cena.traverse((o) => { if ((o.isPoints || o.isLine || o.isSprite) && o.visible) { o.visible = false; escondidos.push(o); } });
		const { background, overrideMaterial, fog } = cena;
		const alfa = renderer.getClearAlpha();
		renderer.getClearColor(corAntes);
		Object.assign(cena, { background: null, overrideMaterial: etapas.material, fog: null });
		try {
			renderer.setRenderTarget(etapas.distancia);
			renderer.setClearColor(new THREE.Color(SEM_DISTANCIA, 0, 0), 1);
			renderer.clear();
			renderer.render(cena, camera);
		} finally {
			Object.assign(cena, { background, overrideMaterial, fog });
			renderer.setClearColor(corAntes, alfa);
			renderer.setRenderTarget(null);
			for (const o of escondidos) o.visible = true;
		}
	}

	return {
		desenhar(cena, camera, dados) {
			if (!temVisual(dados)) return renderer.render(cena, camera);
			montar(cena, camera, dados);
			etapas.base.scene = cena;
			etapas.base.camera = camera;
			if (etapas.oclusao) {
				etapas.oclusao.scene = cena;
				etapas.oclusao.camera = camera;
				etapas.oclusao.blendIntensity = dados.oclusao;
			}
			if (etapas.desfoque) {
				medir(cena, camera);
				etapas.desfoque.uniforms.foco.value = distanciaDoFoco(cena, camera, dados);
				etapas.desfoque.uniforms.raio.value = dados.desfoque * 0.018 * tamanho.y;
			}
			if (etapas.bloom) {
				etapas.bloom.strength = dados.bloom * 0.55;
				// com o tom de cinema, só o sol e os reflexos dele brilham em volta; o céu claro não vira um clarão
				etapas.bloom.threshold = dados.cinema > 0 ? 1.7 : 0.62;
			}
			if (!etapas.cinema) return composer.render();
			// curva de filme (ACES): o brilho do sol na água deixa de estourar em branco chapado
			etapas.cinema.uniforms.forca.value = dados.cinema;
			const { toneMapping, toneMappingExposure } = renderer;
			renderer.toneMapping = THREE.ACESFilmicToneMapping;
			renderer.toneMappingExposure = toneMappingExposure * 0.92;
			try {
				composer.render();
			} finally {
				renderer.toneMapping = toneMapping;
				renderer.toneMappingExposure = toneMappingExposure;
			}
		},
		descartar,
	};
}

/** Sistema do jogo: assume o desenho quando a fase tem efeitos. */
export function criarVisual(cena, camera, renderer) {
	if (!temVisual(cena.userData.visual)) return null;
	if (!renderer?.isWebGLRenderer) {
		console.warn('Os efeitos visuais da fase precisam do renderizador WebGL.');
		return null;
	}
	const dados = completarVisual(cena.userData.visual);
	if (ehCelular()) {
		if (dados.cinema <= 0) return null;
		const { toneMapping, toneMappingExposure } = renderer;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = toneMappingExposure * 0.92;
		return {
			atualizar() {},
			parar() {
				renderer.toneMapping = toneMapping;
				renderer.toneMappingExposure = toneMappingExposure;
			},
		};
	}
	const desenhista = criarDesenhista(renderer);
	return {
		atualizar() {},
		desenhar: (cenaAtual, cameraAtual) => desenhista.desenhar(cenaAtual, cameraAtual, dados),
		parar: () => desenhista.descartar(),
	};
}
