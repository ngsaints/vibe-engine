// Água de planeta: uma casca em volta da bola, com o oceano (um nível só) e/ou poças pintadas, cada uma no seu.
// Dados em planeta.userData.agua = { nivel, semMar, pocas: [[x, y, z, raio, nivel]], estilo, cor, ... }
// nivel = metros acima (ou abaixo) do raio; x, y, z = direção do centro da pincelada.
// Em qualidade alta usa as mesmas ondas de vento da água plana, projetadas pelos três eixos.
import * as THREE from 'three';
import { aguas, criarPaisagem, completarAgua } from './agua.js';
import { ondasDe } from './agua-ondas.js';
import { texturaDeEspuma } from './agua-fundo.js';
import { luzesDaCena } from './iluminacao.js';
import { ehCelular } from './qualidade.js';

/** Um nível que molha as baixadas e deixa seco o alto, onde o personagem começa. */
export function nivelPadrao(geometria) {
	const alturas = Array.from(geometria.dados.alturas).sort((a, b) => a - b);
	return Math.round(Math.min(alturas[Math.floor(alturas.length * 0.38)], -0.15) * 100) / 100;
}

const COMUM = `
uniform float tempo, ondas, velocidade, amplitude;
uniform vec3 centro, lados;
#ifdef ONDAS_FFT
uniform sampler2D onda1, onda2, inclina1, inclina2;
vec3 eixosDe(vec3 cima) { vec3 e = pow(abs(cima), vec3(5.0)); return e / (e.x + e.y + e.z); }
#endif`;

const VERTICE = `${COMUM}
attribute float fundo;
varying vec3 vMundo;
varying float vFundo, vDistancia, vNivel, vAltura;

void main() {
	vec4 mundo = modelMatrix * vec4(position, 1.0);
	vec3 q = mundo.xyz - centro;
	vec3 cima = normalize(q);
	float calma = smoothstep(0.0, 0.6, fundo);
	#ifdef ONDAS_FFT
		vec3 e = eixosDe(cima);
		float sobe = textureLod(onda1, q.zy / lados.y, 0.0).y * e.x + textureLod(onda1, q.xz / lados.y, 0.0).y * e.y + textureLod(onda1, q.xy / lados.y, 0.0).y * e.z
			+ textureLod(onda2, q.zy / lados.z, 0.0).y * e.x + textureLod(onda2, q.xz / lados.z, 0.0).y * e.y + textureLod(onda2, q.xy / lados.z, 0.0).y * e.z;
		sobe *= amplitude * calma;
	#else
		float sobe = (sin(dot(q, vec3(0.8, 0.36, 0.48)) * 1.8 + tempo * velocidade * 2.6) + 0.5 * sin(dot(q, vec3(-0.45, 0.74, -0.5)) * 3.1 + tempo * velocidade * 3.4)) * ondas * 0.07 * calma;
	#endif
	vNivel = length(q);
	vAltura = sobe;
	vFundo = fundo;
	mundo.xyz += cima * sobe;
	vMundo = mundo.xyz;
	vec4 daCamera = viewMatrix * mundo;
	vDistancia = -daCamera.z;
	gl_Position = projectionMatrix * daCamera;
}`;

const FRAGMENTO = `
#include <common>
${COMUM}
uniform float espuma, clareza;
uniform vec3 cor, corFunda, solDirecao, solLuz, ceuLuz, ceuLiso;
uniform sampler2D ceu, mapaEmbaixo, mapaDistancia, renda;
uniform float temCeu, ceuForca, temPaisagem;
uniform mat4 projecaoInversa, mundoDaCamera;
uniform vec4 janela;
varying vec3 vMundo;
varying float vFundo, vDistancia, vNivel, vAltura;

float acaso(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float ruido(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = mix(mix(acaso(i), acaso(i + vec3(1, 0, 0)), f.x), mix(acaso(i + vec3(0, 1, 0)), acaso(i + vec3(1, 1, 0)), f.x), f.y);
	float b = mix(mix(acaso(i + vec3(0, 0, 1)), acaso(i + vec3(1, 0, 1)), f.x), mix(acaso(i + vec3(0, 1, 1)), acaso(i + vec3(1, 1, 1)), f.x), f.y);
	return mix(a, b, f.z);
}
float crespo(vec3 p, float t) {
	return ruido(p * 1.9 + vec3(t * 0.35, t * 0.22, -t * 0.28)) * 0.6 + ruido(p * 4.3 - vec3(t * 0.42, -t * 0.3, t * 0.37)) * 0.4;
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
	vec3 q = vMundo - centro;
	vec3 cima = normalize(q);
	float t = tempo * velocidade;
	vec2 tela = (gl_FragCoord.xy - janela.xy) / janela.zw;
	float fundura = vFundo;
	vec4 atras = vec4(0.0);
	if (temPaisagem > 0.5) {
		atras = pontoAtras(tela);
		fundura = atras.w > 0.5 ? vNivel - length(atras.xyz - centro) : 20.0;
	}
	if (fundura < -0.2 || vFundo < -0.42) discard;

	const float E = 0.05;
	float base = crespo(q, t);
	vec3 miudo = (vec3(crespo(q + vec3(E, 0, 0), t), crespo(q + vec3(0, E, 0), t), crespo(q + vec3(0, 0, E), t)) - base) / E;
	float quebra = 0.0;
	#ifdef ONDAS_FFT
		vec3 e = eixosDe(cima);
		vec4 a = texture2D(inclina1, q.zy / lados.y) + texture2D(inclina2, q.zy / lados.z);
		vec4 b = texture2D(inclina1, q.xz / lados.y) + texture2D(inclina2, q.xz / lados.z);
		vec4 c = texture2D(inclina1, q.xy / lados.y) + texture2D(inclina2, q.xy / lados.z);
		vec3 inclinacao = (vec3(0.0, a.y, a.x) * e.x + vec3(b.x, 0.0, b.y) * e.y + vec3(c.x, c.y, 0.0) * e.z) * amplitude * (0.3 + 0.7 * smoothstep(0.0, 0.6, vFundo));
		inclinacao += miudo * 0.025;
		quebra = (texture2D(onda1, q.zy / lados.y).a * e.x + texture2D(onda1, q.xz / lados.y).a * e.y + texture2D(onda1, q.xy / lados.y).a * e.z) * smoothstep(0.2, 1.0, ondas);
	#else
		vec3 inclinacao = miudo * (0.08 + ondas * 0.12);
	#endif
	inclinacao -= cima * dot(inclinacao, cima);
	vec3 normal = normalize(cima - inclinacao);
	vec3 olho = normalize(cameraPosition - vMundo);

	float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, olho), 0.0, 1.0), 5.0);
	vec3 refletido = reflect(-olho, normal);
	vec3 reflexo = temCeu > 0.5 ? textureLod(ceu, equirectUv(normalize(refletido)), 0.0).rgb * ceuForca : ceuLiso;
	// o ar em volta do planeta também aparece refletido, mesmo com o espaço escuro atrás
	reflexo += ceuLuz * vec3(0.05, 0.09, 0.16) * smoothstep(-0.2, 0.7, dot(cima, solDirecao) + 0.3);

	vec3 luz = (solLuz * max(dot(cima, solDirecao), 0.0) + ceuLuz) * RECIPROCAL_PI;
	vec3 engole = vec3(3.8, 1.9, 1.55) / max(clareza, 0.05); // o mar é raso: a cor precisa fechar cedo
	float contra = pow(max(dot(-olho, normalize(solDirecao - cima * dot(solDirecao, cima) + vec3(0.0001))), 0.0), 3.0);
	vec3 translucida = cor * solLuz * RECIPROCAL_PI * clamp(vAltura / (0.04 + ondas * 0.2) + 0.15, 0.0, 1.0) * (0.15 + contra * 0.8) * 0.8;
	float molhado = max(fundura, 0.0);
	vec3 saida;
	float opacidade;
	if (temPaisagem > 0.5) {
		vec3 desvio = mat3(viewMatrix) * inclinacao;
		vec2 torta = clamp(tela + desvio.xy * 0.05 * clamp(molhado, 0.0, 1.0), 0.001, 0.999);
		vec4 la = pontoAtras(torta);
		if (la.w > 0.5 && length(la.xyz - cameraPosition) < length(vMundo - cameraPosition)) { torta = tela; la = atras; }
		float coluna = la.w > 0.5 ? max(vNivel - length(la.xyz - centro), 0.0) : 20.0;
		vec3 embaixo = texture2D(mapaEmbaixo, torta).rgb;
		if (la.w > 0.5) {
			float x = ruido(la.xyz * 2.2 + t * 0.45), y = ruido(la.xyz * 3.0 - t * 0.38);
			embaixo *= 1.0 + pow(1.0 - abs(x - y), 10.0) * 0.6 * smoothstep(0.02, 0.2, coluna) * exp(-coluna * 2.0) * clamp(dot(cima, solDirecao) * 1.6, 0.0, 1.0);
		}
		vec3 passa = exp(-coluna * engole);
		vec3 massa = mix(cor, corFunda, 1.0 - exp(-coluna / max(clareza, 0.05))) * luz * 1.15 + translucida;
		saida = mix(embaixo * passa + massa * (1.0 - passa.g), reflexo, clamp(fresnel + 0.02, 0.0, 1.0));
		opacidade = 1.0;
	} else {
		vec3 massa = mix(cor, corFunda, 1.0 - exp(-molhado / max(clareza, 0.05))) * luz * 1.15 + translucida;
		saida = mix(massa, reflexo, fresnel);
		opacidade = clamp(mix(0.4, 0.96, 1.0 - exp(-molhado / max(clareza * 0.55, 0.05))) + fresnel * 0.7, 0.0, 0.98);
	}
	// brilho do sol (GGX)
	float aspero = 0.07 + 0.14 * smoothstep(8.0, 70.0, vDistancia);
	float a2 = aspero * aspero * aspero * aspero;
	vec3 meio = normalize(solDirecao + olho);
	float nh = max(dot(normal, meio), 0.0), espalhado = nh * nh * (a2 - 1.0) + 1.0;
	float brilho = a2 / (PI * espalhado * espalhado) * (0.02 + 0.98 * pow(1.0 - max(dot(olho, meio), 0.0), 5.0)) / (4.0 * max(dot(normal, olho), 0.12)) * step(0.0, dot(cima, solDirecao));
	saida += min(solLuz * brilho, vec3(30.0));

	// espuma fina e rendada: o mar de um planeta é raso, e faixas largas viram manchas brancas
	float grao = ruido(q * 4.0 + t * 0.4) * 0.6 + ruido(q * 9.0 - t * 0.7) * 0.4;
	vec3 pesoDaRenda = pow(abs(cima), vec3(4.0));
	pesoDaRenda /= pesoDaRenda.x + pesoDaRenda.y + pesoDaRenda.z;
	vec3 onde = q * 1.5 + t * 0.03;
	float rendado = texture2D(renda, onde.zy).r * pesoDaRenda.x + texture2D(renda, onde.xz).r * pesoDaRenda.y + texture2D(renda, onde.xy).r * pesoDaRenda.z;
	float borda = 1.0 - smoothstep(0.0, 0.008 + espuma * 0.05, molhado + (grao - 0.5) * 0.04);
	float linha = smoothstep(0.9, 1.0, sin(molhado * 55.0 - t * 2.2 + grao * 4.0)) * (1.0 - smoothstep(0.04, 0.06 + espuma * 0.14, molhado));
	float cobre = clamp((borda * 0.62 + linha * 0.35 + quebra * 1.4 * espuma) * step(0.001, espuma), 0.0, 1.0);
	float branco = smoothstep(0.9 - cobre * 0.85, 1.1 - cobre * 0.7, rendado + cobre * 0.2) * smoothstep(0.02, 0.2, cobre);
	saida = mix(saida, vec3(0.9) * luz * 1.45 + reflexo * 0.12, branco);
	opacidade = max(opacidade, branco * 0.9) * smoothstep(temPaisagem > 0.5 ? 0.0 : -0.12, 0.03, fundura);

	gl_FragColor = vec4(saida, opacidade);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

/** Casca de água de um planeta, com a mesma forma de uso da superfície plana. */
export function criarOceano(geometriaDoPlaneta, entrada) {
	const dados = { ...completarAgua(entrada) };
	const raio = geometriaDoPlaneta.dados.raio;
	const comVento = dados.qualidade !== 'leve' && !ehCelular();
	const mar = dados.semMar ? null : raio + (dados.nivel ?? nivelPadrao(geometriaDoPlaneta));
	const lugares = geometriaDoPlaneta.attributes.position;
	const posicao = new Float32Array(lugares.count * 3), fundo = new Float32Array(lugares.count);
	const p = new THREE.Vector3();
	const geometria = new THREE.BufferGeometry();
	geometria.setIndex(geometriaDoPlaneta.index.clone()); // cópia: descartar a água não mexe no planeta
	geometria.setAttribute('position', new THREE.BufferAttribute(posicao, 3));
	geometria.setAttribute('fundo', new THREE.BufferAttribute(fundo, 1));

	let versao = -1;
	/** O relevo ou as pinceladas mudaram: refaz o nível e a fundura de cada ponto. */
	function medirFundo() {
		if (versao === lugares.version) return;
		versao = lugares.version;
		const pocas = (dados.pocas ?? []).map(([x, y, z, r, n]) => ({ x, y, z, nivel: raio + n, dentro: Math.cos(r / raio), perto: Math.cos(Math.min((r + 1.1) / raio, Math.PI)) }));
		for (let i = 0; i < lugares.count; i++) {
			p.fromBufferAttribute(lugares, i);
			const chao = p.length();
			p.divideScalar(chao);
			let nivel = mar ?? -Infinity;
			for (const q of pocas) {
				if (q.nivel <= nivel) continue;
				const c = p.x * q.x + p.y * q.y + p.z * q.z;
				// fora do círculo só continua onde o chão encobre a água; senão ela ficaria pendurada no ar
				if (c >= q.dentro || (c >= q.perto && chao > q.nivel - 0.15)) nivel = q.nivel;
			}
			if (nivel === -Infinity) nivel = chao - 0.5; // seco
			fundo[i] = nivel - chao;
			p.multiplyScalar(nivel).toArray(posicao, i * 3);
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
		defines: comVento ? { ONDAS_FFT: '' } : {},
		uniforms: {
			tempo: u(0), ondas: u(dados.ondas), velocidade: u(dados.velocidade), espuma: u(dados.espuma), clareza: u(dados.clareza),
			amplitude: u(Math.min(0.5 + dados.ondas * 0.8, 1.6) * Math.min(dados.ondas * 8, 1)),
			centro: u(new THREE.Vector3()), lados: u(new THREE.Vector3(1, 1, 1)), onda1: u(vazio), onda2: u(vazio), inclina1: u(vazio), inclina2: u(vazio),
			cor: u(new THREE.Color(dados.cor)), corFunda: u(new THREE.Color(dados.corFunda)),
			solDirecao: u(new THREE.Vector3(0.4, 0.8, 0.3).normalize()), solLuz: u(new THREE.Color(2, 2, 2)), ceuLuz: u(new THREE.Color(1.5, 1.6, 1.8)),
			ceuLiso: u(new THREE.Color('#223055')), ceu: u(vazio), temCeu: u(0), ceuForca: u(1),
			mapaEmbaixo: u(vazio), mapaDistancia: u(vazio), temPaisagem: u(0), janela: u(new THREE.Vector4(0, 0, 1, 1)),
			projecaoInversa: u(new THREE.Matrix4()), mundoDaCamera: u(new THREE.Matrix4()), renda: u(texturaDeEspuma()),
		},
	});
	const malha = new THREE.Mesh(geometria, material);
	malha.userData.particula = true;
	malha.frustumCulled = false;
	malha.raycast = () => {};
	malha.renderOrder = -1;
	aguas.add(malha);

	const paisagem = comVento ? criarPaisagem() : null;
	let cenaDaFase = null, vento = null;
	malha.onBeforeRender = (renderer, c, camera, g, usado) => {
		if (usado !== material) return;
		const v = material.uniforms;
		if (comVento) {
			vento ??= ondasDe(renderer, { pontos: 128, vento: 3 + dados.ondas * 8, alcance: 900 }, dados.velocidade);
			vento.calcular(renderer, v.tempo.value * dados.velocidade);
			v.onda1.value = vento.deslocamento[1];
			v.onda2.value = vento.deslocamento[2];
			v.inclina1.value = vento.derivadas[1];
			v.inclina2.value = vento.derivadas[2];
			v.lados.value.fromArray(vento.lados);
		}
		const debaixo = mar !== null && camera.getWorldPosition(p).distanceTo(v.centro.value) <= mar + 0.02;
		const pronta = !!paisagem && !!cenaDaFase && !debaixo && paisagem.desenhar(renderer, cenaDaFase, camera, null, v.tempo.value);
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

	const posSol = new THREE.Vector3(), alvo = new THREE.Vector3();
	return {
		malha,
		dados,
		/** O pincel mudou as poças. */
		repintar(pocas) {
			dados.pocas = pocas;
			versao = -1;
		},
		atualizar(cena, doPlaneta, tempo) {
			cenaDaFase = cena;
			medirFundo();
			const v = material.uniforms;
			v.tempo.value = tempo % 3600;
			v.centro.value.setFromMatrixPosition(doPlaneta);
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
		descartar() { aguas.delete(malha); paisagem?.descartar(); vento?.descartar(); geometria.dispose(); material.dispose(); vazio.dispose(); malha.removeFromParent(); },
	};
}
