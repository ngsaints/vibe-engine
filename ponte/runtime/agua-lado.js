// Água das fases 2D: vista de lado, pintada no plano XY. Superfície que ondula, escurece com a fundura,
// tem linha de espuma em cima e feixes de luz descendo.
import * as THREE from 'three';
import { luzesDaCena } from './iluminacao.js';
import { abrirMascara, medidas, texturaDaMascara } from './agua-pintada.js';

const VERTICE = `
varying vec2 vUv;
varying vec3 vMundo;
void main() {
	vUv = uv;
	vec4 mundo = modelMatrix * vec4(position, 1.0);
	vMundo = mundo.xyz;
	gl_Position = projectionMatrix * viewMatrix * mundo;
}`;

const FRAGMENTO = `
#include <common>
uniform float tempo, ondas, velocidade, espuma, clareza;
uniform vec3 cor, corFunda, luz;
uniform sampler2D mascara;
uniform vec2 tamanho;
varying vec2 vUv;
varying vec3 vMundo;

float acaso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(acaso(i), acaso(i + vec2(1.0, 0.0)), f.x), mix(acaso(i + vec2(0.0, 1.0)), acaso(i + vec2(1.0, 1.0)), f.x), f.y);
}
float ha(vec2 deslocar) { return texture2D(mascara, vUv + deslocar / tamanho).r; }

void main() {
	float t = tempo * velocidade, x = vMundo.x;
	float onda = (sin(x * 2.1 + t * 2.2) * 0.6 + sin(x * 4.7 - t * 3.1) * 0.3 + (ruido(vec2(x * 3.0, t * 1.4)) - 0.5)) * (0.03 + ondas * 0.12);
	float perto = 1.0 - smoothstep(0.1, 0.5, ha(vec2(0.0, 0.45))); // há ar logo acima
	vec2 mexe = vec2(0.0, -onda * perto);
	float dentro = smoothstep(0.42, 0.58, ha(mexe));
	if (dentro < 0.01) discard;
	float fundura = (ha(vec2(0.0, 0.35)) * 0.35 + ha(vec2(0.0, 0.8)) * 0.45 + ha(vec2(0.0, 1.6)) * 0.8 + ha(vec2(0.0, 3.2)) * 1.6);
	float escuro = 1.0 - exp(-fundura / max(clareza, 0.3));
	vec3 saida = mix(cor, corFunda, escuro) * luz;
	// feixes de luz inclinados e o reflexo trêmulo perto da superfície
	float feixe = pow(ruido(vec2((x + vMundo.y * 0.45) * 1.7 - t * 0.25, t * 0.12)), 3.0) * (1.0 - escuro);
	float fios = pow(1.0 - abs(ruido(vec2(x * 2.6 + t * 0.5, vMundo.y * 3.4)) - ruido(vec2(x * 3.5 - t * 0.4, vMundo.y * 2.7 + t * 0.3))), 8.0) * exp(-fundura * 1.6);
	saida += (cor * 0.55 + 0.12) * luz * (feixe * 0.7 + fios * 0.55);
	float linha = 1.0 - smoothstep(0.4, 0.7, ha(mexe + vec2(0.0, 0.09 + ruido(vec2(x * 7.0 + t, t * 2.0)) * 0.07 * espuma)));
	float opacidade = mix(0.42, 0.86, escuro);
	saida = mix(saida, vec3(0.9, 0.97, 1.0) * luz, linha * (0.35 + 0.65 * espuma));
	opacidade = mix(opacidade, 0.95, linha) * dentro;
	gl_FragColor = vec4(saida, opacidade);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

export function criarAguaDeLado(entrada) {
	const dados = { estilo: 'lago', cor: '#4fb7b0', corFunda: '#0d4a6e', ondas: 0.25, velocidade: 1, espuma: 0.5, clareza: 1.6, ...entrada };
	const u = (value) => ({ value });
	const material = new THREE.ShaderMaterial({
		vertexShader: VERTICE, fragmentShader: FRAGMENTO, transparent: true, depthWrite: false,
		uniforms: {
			tempo: u(0), ondas: u(dados.ondas), velocidade: u(dados.velocidade), espuma: u(dados.espuma), clareza: u(dados.clareza),
			cor: u(new THREE.Color(dados.cor)), corFunda: u(new THREE.Color(dados.corFunda)), luz: u(new THREE.Color(1, 1, 1)),
			mascara: u(null), tamanho: u(new THREE.Vector2(1, 1)),
		},
	});
	const malha = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
	malha.userData.particula = true;
	malha.raycast = () => {};
	malha.renderOrder = 2; // fica na frente do que está mergulhado
	let mascara = null;
	function repintar(salva) {
		const m = abrirMascara(salva), t = medidas(m);
		mascara?.dispose();
		mascara = texturaDaMascara(m);
		material.uniforms.mascara.value = mascara;
		material.uniforms.tamanho.value.set(t.largura, t.altura);
		malha.geometry.dispose();
		malha.geometry = new THREE.PlaneGeometry(t.largura, t.altura);
	}
	repintar(dados.pintada);
	return {
		malha,
		dados,
		repintar,
		atualizar(cena, doObjeto, tempo) {
			material.uniforms.tempo.value = tempo % 3600;
			const { sol, ambiente } = luzesDaCena(cena);
			const luz = material.uniforms.luz.value.setScalar(0.35);
			if (sol) luz.add(sol.color.clone().multiplyScalar(sol.intensity * 0.16));
			if (ambiente) luz.add(ambiente.color.clone().multiplyScalar(ambiente.intensity * 0.22));
			if (!sol && !ambiente) luz.setScalar(1);
		},
		descartar() { mascara?.dispose(); malha.geometry.dispose(); material.dispose(); malha.removeFromParent(); },
	};
}
