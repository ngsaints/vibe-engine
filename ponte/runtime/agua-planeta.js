// Oceano de planeta: uma casca de água em volta da bola. Dados em planeta.userData.agua = { nivel, estilo, cor, ... }
// nivel = metros acima (ou abaixo) do raio do planeta. A casca usa os mesmos pontos do relevo, então a
// profundidade de cada ponto é exata. Em qualidade alta, também distorce o fundo e faz espuma no que a toca.
import * as THREE from 'three';
import { aguas, criarPaisagem, completarAgua } from './agua.js';
import { luzesDaCena } from './iluminacao.js';

/** Um nível que molha as baixadas e deixa seco o alto, onde o personagem começa. */
export function nivelPadrao(geometria) {
	const alturas = Array.from(geometria.dados.alturas).sort((a, b) => a - b);
	return Math.round(Math.min(alturas[Math.floor(alturas.length * 0.38)], -0.15) * 100) / 100;
}

const VERTICE = `
uniform float tempo, ondas, velocidade;
attribute float fundo;
varying vec3 vMundo, vInclinacao;
varying float vFundo, vDistancia;

// ondas que atravessam a bola em quatro direções: [direção, frequência], altura
const vec4 ONDA[4] = vec4[4](vec4(0.80, 0.36, 0.48, 1.1), vec4(-0.45, 0.74, -0.50, 1.8), vec4(0.22, -0.52, 0.83, 2.9), vec4(-0.77, -0.55, -0.32, 4.3));
const float ALTURA[4] = float[4](1.0, 0.55, 0.3, 0.16);

void main() {
	vec3 cima = normalize(position);
	float forca = ondas * 0.11 * smoothstep(0.0, 0.9, fundo);
	float sobe = 0.0;
	vec3 inclinacao = vec3(0.0);
	for (int i = 0; i < 4; i++) {
		vec4 o = ONDA[i];
		float fase = dot(o.xyz, position) * o.w + tempo * velocidade * sqrt(o.w) * 2.0;
		sobe += sin(fase) * ALTURA[i] * forca;
		inclinacao += o.xyz * cos(fase) * o.w * ALTURA[i] * forca;
	}
	inclinacao -= cima * dot(inclinacao, cima); // só a parte deitada na superfície
	vInclinacao = mat3(modelMatrix) * inclinacao;
	vFundo = fundo;
	vec4 mundo = modelMatrix * vec4(position + cima * sobe, 1.0);
	vMundo = mundo.xyz;
	vec4 daCamera = viewMatrix * mundo;
	vDistancia = -daCamera.z;
	gl_Position = projectionMatrix * daCamera;
}`;

const FRAGMENTO = `
#include <common>
uniform float tempo, ondas, velocidade, espuma, clareza, raio;
uniform vec3 centro, cor, corFunda, solDirecao, solLuz, ceuLuz, ceuLiso;
uniform sampler2D ceu, mapaEmbaixo, mapaDistancia;
uniform float temCeu, ceuForca, temPaisagem;
uniform mat4 projecaoInversa, mundoDaCamera;
uniform vec4 janela;
varying vec3 vMundo, vInclinacao;
varying float vFundo, vDistancia;

float acaso(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float ruido(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = mix(mix(acaso(i), acaso(i + vec3(1, 0, 0)), f.x), mix(acaso(i + vec3(0, 1, 0)), acaso(i + vec3(1, 1, 0)), f.x), f.y);
	float b = mix(mix(acaso(i + vec3(0, 0, 1)), acaso(i + vec3(1, 0, 1)), f.x), mix(acaso(i + vec3(0, 1, 1)), acaso(i + vec3(1, 1, 1)), f.x), f.y);
	return mix(a, b, f.z);
}
float crespo(vec3 p, float t) {
	return ruido(p * 1.4 + vec3(t * 0.35, t * 0.22, -t * 0.28)) * 0.6 + ruido(p * 3.1 - vec3(t * 0.42, -t * 0.3, t * 0.37)) * 0.4;
}

vec4 pontoAtras(vec2 tela) {
	float d = texture2D(mapaDistancia, tela).x;
	#ifdef USE_REVERSED_DEPTH_BUFFER
		if (d <= 0.0000001) return vec4(0.0);
		vec4 p = projecaoInversa * vec4(tela * 2.0 - 1.0, d, 1.0);
	#else
		if (d >= 0.9999999) return vec4(0.0);
		vec4 p = projecaoInversa * vec4(vec3(tela, d) * 2.0 - 1.0, 1.0);
	#endif
	return vec4((mundoDaCamera * vec4(p.xyz / p.w, 1.0)).xyz, 1.0);
}

void main() {
	vec3 cima = normalize(vMundo - centro);
	float t = tempo * velocidade;
	vec2 tela = (gl_FragCoord.xy - janela.xy) / janela.zw;
	float fundura = vFundo;
	vec4 atras = vec4(0.0);
	if (temPaisagem > 0.5) {
		atras = pontoAtras(tela);
		fundura = atras.w > 0.5 ? raio - length(atras.xyz - centro) : 20.0;
	}
	if (fundura < -0.2) discard;

	const float E = 0.07;
	float base = crespo(vMundo, t);
	vec3 miudo = vec3(crespo(vMundo + vec3(E, 0, 0), t), crespo(vMundo + vec3(0, E, 0), t), crespo(vMundo + vec3(0, 0, E), t)) - base;
	miudo /= E;
	miudo -= cima * dot(miudo, cima);
	vec3 inclinacao = vInclinacao + miudo * (0.1 + ondas * 0.12) * (1.0 - 0.7 * smoothstep(20.0, 90.0, vDistancia));
	vec3 normal = normalize(cima - inclinacao);
	vec3 olho = normalize(cameraPosition - vMundo);

	float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, olho), 0.0, 1.0), 5.0);
	vec3 refletido = reflect(-olho, normal);
	vec3 reflexo = temCeu > 0.5 ? textureLod(ceu, equirectUv(normalize(refletido)), 0.0).rgb * ceuForca : ceuLiso;

	vec3 luz = (solLuz * max(dot(cima, solDirecao), 0.0) + ceuLuz) * RECIPROCAL_PI;
	float molhado = max(fundura, 0.0);
	vec3 corpo = mix(cor, corFunda, 1.0 - exp(-molhado / max(clareza, 0.05))) * luz * 1.15;
	vec3 saida;
	float opacidade;
	if (temPaisagem > 0.5) {
		vec3 desvio = mat3(viewMatrix) * inclinacao;
		vec2 torta = clamp(tela + desvio.xy * 0.04 * clamp(molhado, 0.0, 1.0), 0.001, 0.999);
		vec4 la = pontoAtras(torta);
		if (la.w > 0.5 && length(la.xyz - cameraPosition) < length(vMundo - cameraPosition)) { torta = tela; la = atras; }
		float coluna = la.w > 0.5 ? max(raio - length(la.xyz - centro), 0.0) : 20.0;
		vec3 embaixo = texture2D(mapaEmbaixo, torta).rgb;
		if (la.w > 0.5) {
			float a = ruido(la.xyz * 1.4 + t * 0.4), b = ruido(la.xyz * 1.9 - t * 0.33);
			embaixo *= 1.0 + pow(1.0 - abs(a - b), 9.0) * smoothstep(0.03, 0.35, coluna) * exp(-coluna / max(clareza, 0.05)) * clamp(dot(cima, solDirecao) * 1.6, 0.0, 1.0);
		}
		float passa = exp(-coluna / max(clareza * 0.8, 0.05));
		saida = mix(mix(corpo, embaixo * mix(vec3(1.0), cor * 1.7, 1.0 - passa * 0.8), passa), reflexo, clamp(fresnel + 0.03, 0.0, 1.0));
		opacidade = 1.0;
	} else {
		saida = mix(corpo, reflexo, fresnel);
		opacidade = clamp(mix(0.35, 0.96, 1.0 - exp(-molhado / max(clareza * 0.55, 0.05))) + fresnel * 0.7, 0.0, 0.98);
	}
	saida += solLuz * pow(max(dot(refletido, solDirecao), 0.0), 320.0) * 2.0 * step(0.0, dot(cima, solDirecao));

	float grao = ruido(vMundo * 3.2 + t * 0.4) * 0.65 + ruido(vMundo * 8.0 - t * 0.7) * 0.35;
	// faixas estreitas: o mar de um planeta pequeno é raso, e espuma larga viraria mancha branca
	float borda = 1.0 - smoothstep(0.0, 0.015 + espuma * 0.07, molhado + (grao - 0.5) * 0.07);
	float linha = smoothstep(0.84, 1.0, sin(molhado * 48.0 - t * 2.2 + grao * 3.0)) * (1.0 - smoothstep(0.05, 0.08 + espuma * 0.22, molhado)) * smoothstep(0.4, 0.7, grao);
	float branco = clamp((borda + linha * 0.75) * step(0.001, espuma), 0.0, 1.0);
	saida = mix(saida, vec3(0.92) * luz * 1.5 + reflexo * 0.12, branco);
	opacidade = max(opacidade, branco * 0.92) * smoothstep(temPaisagem > 0.5 ? 0.0 : -0.15, 0.05, fundura);

	gl_FragColor = vec4(saida, opacidade);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

/** Casca de água de um planeta, com a mesma forma de uso da superfície plana. */
export function criarOceano(geometriaDoPlaneta, entrada) {
	const dados = completarAgua(entrada);
	const nivel = geometriaDoPlaneta.dados.raio + (dados.nivel ?? nivelPadrao(geometriaDoPlaneta));
	const lugares = geometriaDoPlaneta.attributes.position;
	const posicao = new Float32Array(lugares.count * 3), fundo = new Float32Array(lugares.count);
	const p = new THREE.Vector3();
	const geometria = new THREE.BufferGeometry();
	geometria.setIndex(geometriaDoPlaneta.index.clone()); // cópia: descartar o oceano não mexe no planeta
	geometria.setAttribute('position', new THREE.BufferAttribute(posicao, 3));
	geometria.setAttribute('fundo', new THREE.BufferAttribute(fundo, 1));

	let versao = -1;
	/** O relevo mudou (pincel): refaz a profundidade de cada ponto. */
	function medirFundo() {
		if (versao === lugares.version) return;
		versao = lugares.version;
		for (let i = 0; i < lugares.count; i++) {
			p.fromBufferAttribute(lugares, i);
			fundo[i] = nivel - p.length();
			p.normalize().multiplyScalar(nivel).toArray(posicao, i * 3);
		}
		geometria.attributes.position.needsUpdate = true;
		geometria.attributes.fundo.needsUpdate = true;
	}
	medirFundo();

	const vazio = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
	vazio.needsUpdate = true;
	const u = (value) => ({ value });
	const material = new THREE.ShaderMaterial({
		vertexShader: VERTICE, fragmentShader: FRAGMENTO, transparent: true, depthWrite: false,
		uniforms: {
			tempo: u(0), ondas: u(dados.ondas), velocidade: u(dados.velocidade), espuma: u(dados.espuma), clareza: u(dados.clareza),
			raio: u(nivel), centro: u(new THREE.Vector3()), cor: u(new THREE.Color(dados.cor)), corFunda: u(new THREE.Color(dados.corFunda)),
			solDirecao: u(new THREE.Vector3(0.4, 0.8, 0.3).normalize()), solLuz: u(new THREE.Color(2, 2, 2)), ceuLuz: u(new THREE.Color(1.5, 1.6, 1.8)),
			ceuLiso: u(new THREE.Color('#223055')), ceu: u(vazio), temCeu: u(0), ceuForca: u(1),
			mapaEmbaixo: u(vazio), mapaDistancia: u(vazio), temPaisagem: u(0), janela: u(new THREE.Vector4(0, 0, 1, 1)),
			projecaoInversa: u(new THREE.Matrix4()), mundoDaCamera: u(new THREE.Matrix4()),
		},
	});
	const malha = new THREE.Mesh(geometria, material);
	malha.userData.particula = true;
	malha.frustumCulled = false;
	malha.raycast = () => {};
	malha.renderOrder = -1;
	aguas.add(malha);

	const paisagem = dados.qualidade === 'leve' ? null : criarPaisagem();
	let cenaDaFase = null;
	malha.onBeforeRender = (renderer, c, camera, g, usado) => {
		if (usado !== material) return;
		const v = material.uniforms;
		const debaixo = camera.getWorldPosition(p).distanceTo(v.centro.value) <= v.raio.value + 0.02;
		const pronta = !!paisagem && !!cenaDaFase && !debaixo && paisagem.desenhar(renderer, cenaDaFase, camera, null);
		v.temPaisagem.value = pronta ? 1 : 0;
		renderer.getCurrentViewport(v.janela.value);
		if (pronta) {
			v.mapaEmbaixo.value = paisagem.embaixo.texture;
			v.mapaDistancia.value = paisagem.embaixo.depthTexture;
			v.projecaoInversa.value.copy(camera.projectionMatrixInverse);
			v.mundoDaCamera.value.copy(camera.matrixWorld);
		}
		material.uniformsNeedUpdate = true;
	};

	const posSol = new THREE.Vector3(), alvo = new THREE.Vector3(), escala = new THREE.Vector3();
	return {
		malha,
		dados,
		atualizar(cena, doPlaneta, tempo) {
			cenaDaFase = cena;
			medirFundo();
			const v = material.uniforms;
			v.tempo.value = tempo % 3600;
			v.centro.value.setFromMatrixPosition(doPlaneta);
			v.raio.value = nivel * escala.setFromMatrixScale(doPlaneta).x;
			const { sol, ambiente } = luzesDaCena(cena);
			if (sol) {
				sol.getWorldPosition(posSol);
				sol.target.getWorldPosition(alvo);
				v.solDirecao.value.copy(posSol.sub(alvo)).normalize();
				v.solLuz.value.copy(sol.color).multiplyScalar(sol.intensity);
			}
			if (ambiente) v.ceuLuz.value.copy(ambiente.color).lerp(ambiente.groundColor, 0.25).multiplyScalar(ambiente.intensity);
			const atras = cena.background;
			const panorama = !!atras?.isTexture && atras.mapping === THREE.EquirectangularReflectionMapping;
			v.temCeu.value = panorama ? 1 : 0;
			v.ceu.value = panorama ? atras : vazio;
			v.ceuForca.value = panorama ? cena.backgroundIntensity ?? 1 : 1;
			if (atras?.isColor) v.ceuLiso.value.copy(atras);
		},
		descartar() { aguas.delete(malha); paisagem?.descartar(); geometria.dispose(); material.dispose(); vazio.dispose(); malha.removeFromParent(); },
	};
}
