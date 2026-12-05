// Partículas. Dados em objeto.userData.particulas =
// { tipo, quantidade?, cor?, tamanho?, velocidade?, brilho?, textura?, colunas?, linhas?, mistura?, luz?, ativo? }
// Em scripts: this.userData.particulas.ativo = false  ou  this.userData.particulas.estourar = true
// Cada efeito soma camadas (ex.: fogo = chamas + brasas + clarão + fumaça); a primeira é a principal.
import * as THREE from 'three';
import { texturaDeParticula } from './particulas-texturas.js';
import { TIPOS } from './particulas-tipos.js';
import { urlDoAsset } from './caminhos.js';

export { TIPOS };

const MAXIMO = 3000; // por camada
const LUZES_POR_FASE = 4; // cada luz custa desenho: só os primeiros efeitos acendem uma

const VERTICE = `
attribute vec3 centro, rumo, tinta;
attribute vec4 dados; // tamanho, giro, opacidade, quadro
attribute float largura;
uniform vec2 grade;
uniform float esticar;
varying vec2 vUv;
varying vec3 vCor;
varying float vAlfa;
#include <fog_pars_vertex>
void main() {
	vec4 mvPosition = modelViewMatrix * vec4(centro, 1.0);
	vec2 canto;
	if (esticar > 0.0) { // risco: comprido na direção do movimento
		vec2 v = (modelViewMatrix * vec4(rumo, 0.0)).xy;
		float c = length(v);
		vec2 d = c > 0.0001 ? v / c : vec2(0.0, 1.0);
		canto = d * (position.x * (dados.x + c * esticar)) + vec2(-d.y, d.x) * (position.y * dados.x);
	} else {
		float s = sin(dados.y), c = cos(dados.y);
		canto = mat2(c, s, -s, c) * (position.xy * vec2(largura, 1.0) * dados.x);
	}
	vAlfa = dados.z * smoothstep(0.15, 1.2, -mvPosition.z); // some antes de encostar na câmera
	mvPosition.xy += canto;
	float q = floor(dados.w);
	vUv = (uv + vec2(mod(q, grade.x), grade.y - 1.0 - floor(q / grade.x))) / grade;
	vCor = tinta;
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`;

const FRAGMENTO = `
uniform sampler2D mapa;
uniform float forca;
varying vec2 vUv;
varying vec3 vCor;
varying float vAlfa;
#include <fog_pars_fragment>
void main() {
	vec4 t = texture2D(mapa, vUv);
	gl_FragColor = vec4(vCor * t.rgb * forca, t.a * vAlfa);
	if (gl_FragColor.a < 0.003) discard;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`;

const entre = ([a, b]) => a + Math.random() * (b - a);
const meio = () => Math.random() * 2 - 1;

const importadas = new Map();
function texturaImportada(arquivo) {
	if (!importadas.has(arquivo)) {
		const textura = new THREE.TextureLoader().load(urlDoAsset(arquivo), undefined, undefined, () => console.error('Não consegui abrir a imagem de partícula: ' + arquivo));
		textura.colorSpace = THREE.SRGBColorSpace;
		importadas.set(arquivo, textura);
	}
	return importadas.get(arquivo);
}

/** Troca a camada principal pela imagem do usuário (folha de quadros, como na Unity). */
function comImagemPropria(camadas, dados) {
	if (!dados.textura) return camadas;
	const colunas = dados.colunas ?? 1, linhas = dados.linhas ?? 1;
	return [{
		...camadas[0], arquivo: dados.textura, grade: [colunas, linhas], animar: colunas * linhas > 1,
		cores: ['#ffffff', '#ffffff', '#ffffff'], paleta: undefined, alfa: Math.max(camadas[0].alfa ?? 1, 0.9), forca: 1,
		tamanhoDaImagem: 1.6,
	}];
}

function criarCamada(base, dados, tipo) {
	const quantidade = dados.quantidade ?? tipo.quantidade;
	const n = Math.min(MAXIMO, Math.max(1, base.fixo ?? Math.round(quantidade * base.n)));
	const tamanho = (dados.tamanho ?? tipo.tamanho) * (base.s ?? 1) * (base.tamanhoDaImagem ?? 1);
	const soma = dados.mistura ? dados.mistura === 'brilho' : !!base.soma;

	let cores = base.cores, paleta = base.paleta;
	if (dados.cor && (base.tingir || dados.textura)) {
		const c = new THREE.Color(dados.cor);
		cores = [c.clone().lerp(new THREE.Color('#ffffff'), 0.55), c, c.clone().multiplyScalar(0.45)];
		paleta = undefined;
	}
	const gradiente = cores.map((c) => new THREE.Color(c));
	const escolhas = paleta?.map((c) => new THREE.Color(c));

	const imagem = base.arquivo ? texturaImportada(base.arquivo) : texturaDeParticula(base.textura);
	const [colunas, linhas] = base.grade ?? [imagem.userData.colunas ?? 1, imagem.userData.linhas ?? 1];
	const quadros = colunas * linhas;

	const plano = new THREE.PlaneGeometry(1, 1);
	const geometria = new THREE.InstancedBufferGeometry();
	geometria.index = plano.index;
	geometria.setAttribute('position', plano.attributes.position);
	geometria.setAttribute('uv', plano.attributes.uv);
	const atributo = (nome, itens) => {
		const a = new THREE.InstancedBufferAttribute(new Float32Array(n * itens), itens).setUsage(THREE.DynamicDrawUsage);
		geometria.setAttribute(nome, a);
		return a;
	};
	const centro = atributo('centro', 3), rumo = atributo('rumo', 3), tinta = atributo('tinta', 3), visual = atributo('dados', 4), largura = atributo('largura', 1);
	geometria.instanceCount = n;

	const material = new THREE.ShaderMaterial({
		vertexShader: VERTICE, fragmentShader: FRAGMENTO, transparent: true, depthWrite: false,
		blending: soma ? THREE.AdditiveBlending : THREE.NormalBlending,
		fog: !soma, // neblina somada à luz clarearia o efeito
		uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { forca: { value: 1 }, esticar: { value: base.esticar ?? 0 }, grade: { value: new THREE.Vector2(colunas, linhas) } }]),
	});
	material.uniforms.mapa = { value: imagem };
	material.uniforms.forca.value = (base.forca ?? 1) * (dados.brilho ?? 1);

	const malha = new THREE.Mesh(geometria, material);
	malha.userData.particula = true;
	malha.frustumCulled = false;
	malha.raycast = () => {};
	malha.renderOrder = soma ? 2 : 1;
	// Passes que trocam o material (oclusão, desfoque, vista de normais) não enxergam partículas.
	malha.onBeforeRender = (r, c, k, g, usado) => { geometria.instanceCount = usado === material ? n : 0; };
	malha.onAfterRender = () => { geometria.instanceCount = n; };

	const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), vida = new Float32Array(n), dura = new Float32Array(n), espera = new Float32Array(n);
	const giro = new Float32Array(n), angulo = new Float32Array(n), escala = new Float32Array(n), fase = new Float32Array(n), quadro = new Float32Array(n), cor = new Uint8Array(n);
	const area = base.area ?? [0, 0, 0], v0 = base.vel ?? [0, 0, 0];
	const espalhar = Array.isArray(base.espalhar) ? base.espalhar : [base.espalhar ?? 0, base.espalhar ?? 0, base.espalhar ?? 0];

	function nascer(i) {
		let x, y, z;
		if (base.forma === 'esfera') {
			do { x = meio(); y = meio(); z = meio(); } while (x * x + y * y + z * z > 1);
		} else if (base.forma === 'disco') {
			do { x = meio(); z = meio(); } while (x * x + z * z > 1);
			y = meio();
		} else { x = meio(); y = meio(); z = meio(); }
		pos.set([x * area[0] / 2, y * area[1] / 2 + (base.y ?? 0), z * area[2] / 2], i * 3);
		let rx = meio(), ry = meio(), rz = meio();
		const r = (base.radial ?? 0) * (0.35 + Math.random() * 0.65) / (Math.hypot(rx, ry, rz) || 1);
		vel.set([v0[0] + meio() * espalhar[0] + rx * r, v0[1] + meio() * espalhar[1] + ry * r, v0[2] + meio() * espalhar[2] + rz * r], i * 3);
		vida[i] = dura[i] = entre(base.vida);
		angulo[i] = base.reto ? 0 : Math.random() * Math.PI * 2;
		giro[i] = meio() * (base.giro ?? 0);
		escala[i] = 1 + meio() * (base.variar ?? 0.3);
		fase[i] = Math.random() * 100;
		quadro[i] = Math.floor(Math.random() * quadros);
		cor[i] = escolhas ? Math.floor(Math.random() * escolhas.length) : 0;
	}

	const misturada = new THREE.Color();
	let relogio = 0;
	function simular(dt, ativo) {
		relogio += dt;
		const freio = Math.exp(-(base.arrasto ?? 0) * dt), turbulencia = base.turbulencia ?? 0, orbita = (base.orbita ?? 0) * dt;
		const co = Math.cos(orbita), so = Math.sin(orbita), [de, ate] = base.tam ?? [1, 1];
		for (let i = 0; i < n; i++) {
			if (vida[i] <= 0) {
				if (tipo.estouro) {
					if (espera[i] >= 0) { espera[i] -= dt; if (espera[i] < 0) nascer(i); }
				} else if (ativo) {
					espera[i] -= dt;
					if (espera[i] <= 0) nascer(i);
				}
				if (vida[i] <= 0) { visual.array[i * 4] = visual.array[i * 4 + 2] = 0; continue; }
			}
			vida[i] -= dt;
			if (vida[i] <= 0) {
				if (tipo.estouro) espera[i] = -1;
				else if (ativo) nascer(i);
				if (vida[i] <= 0) { visual.array[i * 4] = visual.array[i * 4 + 2] = 0; continue; }
			}
			const k = i * 3;
			vel[k] *= freio; vel[k + 1] = vel[k + 1] * freio - (base.g ?? 0) * dt; vel[k + 2] *= freio;
			if (turbulencia) {
				vel[k] += Math.sin(relogio * 2.3 + fase[i] + pos[k + 1] * 2.1) * turbulencia * dt;
				vel[k + 2] += Math.cos(relogio * 1.9 + fase[i] * 1.7 + pos[k + 1] * 1.7) * turbulencia * dt;
			}
			for (let e = 0; e < 3; e++) pos[k + e] += vel[k + e] * dt;
			if (orbita) {
				const x = pos[k], z = pos[k + 2];
				pos[k] = x * co - z * so; pos[k + 2] = x * so + z * co;
			}
			const idade = 1 - vida[i] / dura[i];
			if (idade < 0.5) misturada.lerpColors(gradiente[0], gradiente[1], idade * 2);
			else misturada.lerpColors(gradiente[1], gradiente[2], idade * 2 - 1);
			if (escolhas) misturada.copy(escolhas[cor[i]]);
			angulo[i] += giro[i] * dt;
			let alfa = (base.alfa ?? 1) * Math.min(1, idade / (base.entra ?? 0.08), (1 - idade) / (base.sai ?? 0.4));
			if (base.tremer) alfa *= 0.7 + 0.3 * Math.sin(relogio * 28 + fase[i] * 9);
			centro.array.set([pos[k], pos[k + 1], pos[k + 2]], k);
			rumo.array.set([vel[k], vel[k + 1], vel[k + 2]], k);
			tinta.array.set([misturada.r, misturada.g, misturada.b], k);
			visual.array.set([tamanho * escala[i] * (de + (ate - de) * idade), angulo[i], alfa, base.animar ? Math.min(quadros - 1, idade * quadros) : quadro[i]], i * 4);
			largura.array[i] = base.achatar ? Math.max(0.08, Math.abs(Math.cos(relogio * 7 + fase[i]))) : 1;
		}
	}

	return {
		malha,
		estourar() {
			for (let i = 0; i < n; i++) { vida[i] = 0; espera[i] = (base.atraso ?? 0) + Math.random() * 0.03; }
		},
		/** Estado de partida: contínuos já cheios; estouros esperando o disparo. */
		preparar(ativo) {
			if (tipo.estouro) { espera.fill(-1); return; }
			for (let i = 0; i < n; i++) espera[i] = Math.random() * base.vida[1];
			if (ativo) for (let passo = 0; passo < 60; passo++) simular(base.vida[1] / 30, true);
		},
		atualizar(dt, ativo) {
			simular(dt, ativo);
			for (const a of [centro, rumo, tinta, visual, largura]) a.needsUpdate = true;
		},
		descartar() { geometria.dispose(); material.dispose(); plano.dispose(); },
	};
}

/** acenderLuz: cria a luz do efeito (fogo, explosão...) junto com as partículas. */
export function criarEmissor(dados, { acenderLuz = false } = {}) {
	const tipo = TIPOS[dados.tipo] ?? TIPOS.magia;
	const pontos = new THREE.Group();
	pontos.userData.particula = true;
	const camadas = comImagemPropria(tipo.camadas, dados).map((base) => criarCamada(base, dados, tipo));
	for (const camada of camadas) pontos.add(camada.malha);

	let luz;
	if (acenderLuz && tipo.luz && dados.luz !== false && !dados.textura) {
		luz = new THREE.PointLight(dados.cor ?? tipo.luz.cor, 0, tipo.luz.alcance);
		luz.position.y = tipo.luz.y ?? 0.5;
		pontos.add(luz);
	}
	let relogio = 0, desdeEstouro = Infinity, acesa = 0;
	const estourar = () => { desdeEstouro = 0; for (const c of camadas) c.estourar(); };

	const ativoNoComeco = dados.ativo !== false;
	for (const camada of camadas) camada.preparar(ativoNoComeco);
	if (tipo.estouro && ativoNoComeco) estourar();
	for (const camada of camadas) camada.atualizar(0, ativoNoComeco);

	return {
		pontos,
		estourar,
		atualizar(dt, ativo = true) {
			const passo = dt * (dados.velocidade ?? 1);
			relogio += passo;
			desdeEstouro += passo;
			for (const camada of camadas) camada.atualizar(passo, ativo);
			if (!luz) return;
			if (tipo.estouro) luz.intensity = tipo.luz.forca * Math.exp(-desdeEstouro * 7);
			else {
				acesa += ((ativo ? 1 : 0) - acesa) * Math.min(1, passo * 4);
				const tremor = tipo.luz.tremer ? 0.82 + 0.1 * Math.sin(relogio * 17) + 0.08 * Math.sin(relogio * 41) : 1;
				luz.intensity = tipo.luz.forca * acesa * tremor;
			}
		},
		descartar() {
			for (const camada of camadas) camada.descartar();
			luz?.dispose();
			pontos.removeFromParent();
		},
	};
}

export function criarParticulas(cena, camera, renderer) {
	if (renderer && !renderer.isWebGLRenderer) {
		console.warn('As partículas precisam do renderizador WebGL.');
		return null;
	}
	const itens = [];
	cena.traverse((o) => { if (o.userData.particulas) itens.push({ objeto: o }); });
	if (!itens.length) return null;
	let luzes = 0;
	for (const item of itens) {
		const dados = item.objeto.userData.particulas;
		const jaIlumina = item.objeto.children.some((f) => f.isLight);
		const acenderLuz = !!TIPOS[dados.tipo]?.luz && !jaIlumina && dados.luz !== false && luzes < LUZES_POR_FASE;
		if (acenderLuz) luzes++;
		item.emissor = criarEmissor(dados, { acenderLuz });
		item.objeto.add(item.emissor.pontos);
	}
	return {
		atualizar(dt) {
			for (const { objeto, emissor } of itens) {
				const d = objeto.userData.particulas;
				if (d.estourar) { emissor.estourar(); d.estourar = false; }
				emissor.atualizar(Math.min(dt, 0.1), d.ativo !== false);
			}
		},
		parar() { for (const { emissor } of itens) emissor.descartar(); },
	};
}
