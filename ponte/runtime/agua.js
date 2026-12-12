// Água. Dados em objeto.userData.agua = { largura, profundidade, cor, corFunda, ondas, velocidade, espuma, clareza, qualidade }
// A altura da água é a posição Y do objeto. Reflete o céu da fase e o sol.
// qualidade "alta" (padrão): ondas de vento calculadas na placa (agua-ondas.js), reflete a paisagem, distorce o que
// está embaixo (refração), desenha luz no fundo e faz espuma; a cena é desenhada mais duas vezes para isso.
// qualidade "leve": quatro ondas e só o céu; a profundidade e a espuma vêm das alturas do terreno.
import * as THREE from 'three';
import { luzesDaCena } from './iluminacao.js';
import { criarOceano } from './agua-planeta.js';
import { ondasDe } from './agua-ondas.js';
import { abrirMascara, medidas, texturaDaMascara } from './agua-pintada.js';
import { criarAguaDeLado } from './agua-lado.js';
import { criarVistaDeBaixo, texturaDeEspuma } from './agua-fundo.js';
import { ehCelular } from './qualidade.js';

export const ESTILOS = {
	lago: { cor: '#4fb7b0', corFunda: '#0d4a6e', ondas: 0.25, velocidade: 1, espuma: 0.5, clareza: 1.6 },
	mar: { cor: '#2f93b8', corFunda: '#082f57', ondas: 0.8, velocidade: 1.1, espuma: 0.8, clareza: 2.2 },
	tropical: { cor: '#5ee6cf', corFunda: '#0a6f93', ondas: 0.35, velocidade: 0.9, espuma: 0.6, clareza: 3.5 },
	pantano: { cor: '#7d8f4a', corFunda: '#22301a', ondas: 0.08, velocidade: 0.5, espuma: 0.15, clareza: 0.6 },
};

export const completarAgua = (dados) => ({ largura: 20, profundidade: 20, qualidade: 'alta', ...ESTILOS.lago, ...dados });

const LADO_DO_FUNDO = 256; // pontos do mapa de profundidade

const VERTICE = `
uniform float tempo, ondas, velocidade;
uniform sampler2D mapaDoFundo;
varying vec3 vMundo;
varying vec2 vUv;
varying vec2 vInclinacao;
varying float vDistancia;
varying vec2 vOnde;
varying float vAltura;

#ifdef ONDAS_FFT
uniform sampler2D onda0, onda1, onda2;
uniform vec3 lados;
uniform vec2 centro, meio;
uniform float amplitude, temMascara;
uniform sampler2D mascara;

void main() {
	// grade que se concentra em volta da câmera: detalhe perto, poucos triângulos longe
	vec2 g = position.xz;
	float alcance = 2.0 * max(meio.x, meio.y);
	vec2 local = clamp(centro + g * (0.1 + 0.9 * g * g) * alcance, -meio, meio);
	vUv = vec2(local.x / meio.x, -local.y / meio.y) * 0.5 + 0.5;
	vec4 mundo = modelMatrix * vec4(local.x, 0.0, local.y, 1.0);
	float calma = smoothstep(-0.05, 0.7, texture2D(mapaDoFundo, vUv).r); // na beira as ondas se acalmam
	calma *= mix(1.0, smoothstep(0.25, 0.95, textureLod(mascara, vec2(vUv.x, 1.0 - vUv.y), 0.0).r), temMascara);
	float longe = distance(mundo.xyz, cameraPosition);
	vOnde = mundo.xz;
	vec3 d = textureLod(onda0, vOnde / lados.x, 0.0).xyz + textureLod(onda1, vOnde / lados.y, 0.0).xyz * (1.0 - smoothstep(45.0, 110.0, longe))
		+ textureLod(onda2, vOnde / lados.z, 0.0).xyz * (1.0 - smoothstep(12.0, 30.0, longe));
	d *= amplitude * calma;
	mundo.xyz += d;
	vAltura = d.y;
	vInclinacao = vec2(0.0);
	vMundo = mundo.xyz;
	vec4 daCamera = viewMatrix * mundo;
	vDistancia = -daCamera.z;
	gl_Position = projectionMatrix * daCamera;
}
#else
// quatro ondas em direções diferentes: [direção x, direção z, frequência, altura]
const vec4 ONDA[4] = vec4[4](vec4(0.96, 0.28, 0.75, 1.0), vec4(-0.52, 0.85, 1.25, 0.6), vec4(0.31, -0.95, 2.1, 0.3), vec4(-0.9, -0.44, 3.4, 0.17));

void main() {
	vUv = uv;
	vec4 mundo = modelMatrix * vec4(position, 1.0);
	float fundo = texture2D(mapaDoFundo, uv).r;
	float forca = ondas * 0.13 * smoothstep(0.0, 0.9, fundo); // na beira as ondas se acalmam
	vec2 inclinacao = vec2(0.0);
	float altura = 0.0;
	for (int i = 0; i < 4; i++) {
		vec4 o = ONDA[i];
		float fase = dot(o.xy, mundo.xz) * o.z + tempo * velocidade * sqrt(o.z) * 2.1;
		altura += sin(fase) * o.w * forca;
		inclinacao += o.xy * cos(fase) * o.z * o.w * forca;
	}
	mundo.y += altura;
	vAltura = altura;
	vOnde = mundo.xz;
	vInclinacao = inclinacao;
	vMundo = mundo.xyz;
	vec4 daCamera = viewMatrix * mundo;
	vDistancia = -daCamera.z;
	gl_Position = projectionMatrix * daCamera;
}
#endif`;

const FRAGMENTO = `
#include <common>
uniform float tempo, ondas, velocidade, espuma, clareza;
uniform vec3 cor, corFunda, solDirecao, solLuz, ceuLuz, ceuLiso, nevoaCor;
uniform sampler2D mapaDoFundo, ceu, renda;
uniform float debaixo;
uniform float temCeu, ceuForca, ceuGiro, nevoaDe, nevoaAte;
uniform sampler2D mapaReflexo, mapaEmbaixo, mapaDistancia;
uniform mat4 matrizReflexo, projecaoInversa, mundoDaCamera;
uniform vec4 janela;
uniform float temPaisagem, temMascara;
uniform sampler2D mascara;
varying vec3 vMundo;
varying vec2 vUv;
varying vec2 vInclinacao;
varying float vDistancia;
varying vec2 vOnde;
varying float vAltura;
#ifdef ONDAS_FFT
uniform sampler2D onda0, onda1, onda2, inclina0, inclina1, inclina2;
uniform vec3 lados;
uniform float amplitude;
#endif

/** Onde está, no espaço da câmera, o que foi desenhado naquele ponto da tela (w = 0: só céu). */
vec4 pontoAtras(vec2 tela) {
	float d = texture2D(mapaDistancia, tela).x;
	#ifdef USE_REVERSED_DEPTH_BUFFER
		if (d <= 0.0000001) return vec4(0.0);
		vec4 p = projecaoInversa * vec4(tela * 2.0 - 1.0, d, 1.0);
	#else
		if (d >= 0.9999999) return vec4(0.0);
		vec4 p = projecaoInversa * vec4(vec3(tela, d) * 2.0 - 1.0, 1.0);
	#endif
	return vec4(p.xyz / p.w, 1.0);
}

float acaso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(acaso(i), acaso(i + vec2(1.0, 0.0)), f.x), mix(acaso(i + vec2(0.0, 1.0)), acaso(i + vec2(1.0, 1.0)), f.x), f.y);
}
// relevo miúdo: três camadas de ruído correndo em sentidos diferentes
float crespo(vec2 p, float t) {
	return ruido(p * 1.3 + vec2(t * 0.35, t * 0.22)) * 0.55 + ruido(p * 2.9 - vec2(t * 0.42, -t * 0.3)) * 0.3 + ruido(p * 6.1 + vec2(-t * 0.6, t * 0.5)) * 0.15;
}

void main() {
	float fundo = texture2D(mapaDoFundo, vUv).r;
	vec2 tela = (gl_FragCoord.xy - janela.xy) / janela.zw;
	float semDistorcer = fundo;
	vec4 atras = vec4(0.0);
	if (temPaisagem > 0.5) {
		// a profundidade vem do que está de fato atrás da água: terreno, pedra, personagem...
		atras = pontoAtras(tela);
		fundo = atras.w > 0.5 ? vMundo.y - (mundoDaCamera * vec4(atras.xyz, 1.0)).y : 20.0;
		semDistorcer = fundo;
	}
	if (fundo < -0.25) discard;
	float t = tempo * velocidade;
	vec2 p = vMundo.xz;
	float dentro = 1.0;
	if (temMascara > 0.5) { // água pintada: só onde o pincel passou, com a borda irregular
		dentro = smoothstep(0.32, 0.68, texture2D(mascara, vec2(vUv.x, 1.0 - vUv.y)).r + (ruido(p * 2.1) - 0.5) * 0.3);
		if (dentro < 0.01) discard;
	}
	const float E = 0.06;
	float base = crespo(p, t);
	vec2 miudo = vec2(crespo(p + vec2(E, 0.0), t) - base, crespo(p + vec2(0.0, E), t) - base) / E;
	float perto = 1.0 - smoothstep(18.0, 70.0, vDistancia); // longe, o relevo miúdo some para não cintilar
	float quebra = 0.0;
	#ifdef ONDAS_FFT
		float calma = 0.25 + 0.75 * smoothstep(-0.05, 0.7, texture2D(mapaDoFundo, vUv).r);
		vec4 d = texture2D(inclina0, vOnde / lados.x) + texture2D(inclina1, vOnde / lados.y) + texture2D(inclina2, vOnde / lados.z) * (0.35 + 0.65 * perto);
		vec2 inclinacao = amplitude * calma * d.xy / max(1.0 + amplitude * d.zw, vec2(0.35)) + miudo * 0.025 * perto;
		quebra = max(max(texture2D(onda0, vOnde / lados.x).a, texture2D(onda1, vOnde / lados.y).a), texture2D(onda2, vOnde / lados.z).a * 0.5) * smoothstep(0.1, 0.8, ondas);
	#else
		vec2 inclinacao = vInclinacao + miudo * (0.09 + ondas * 0.1) * (0.35 + 0.65 * perto);
	#endif
	vec3 normal = normalize(vec3(-inclinacao.x, 1.0, -inclinacao.y));
	vec3 olho = normalize(cameraPosition - vMundo);
	if (debaixo > 0.5) {
		// de baixo: o céu inteiro cabe numa janela redonda; fora dela a superfície vira espelho
		vec3 subindo = -olho;
		vec3 fora = refract(subindo, -normal, 1.33);
		float visao = clamp(clareza * 7.0, 6.0, 30.0);
		vec3 engole = vec3(3.2, 1.15, 0.9) / visao;
		float prof = max(vMundo.y - cameraPosition.y, 0.0);
		vec3 luzDentro = (solLuz * max(solDirecao.y, 0.0) + ceuLuz) * RECIPROCAL_PI * exp(-prof * 0.1);
		vec3 massa = mix(cor, corFunda, clamp(0.72 + prof * 0.08 - subindo.y * 1.1, 0.0, 1.0)) * luzDentro * 0.95;
		// fora da janela, as ondas deixam o espelho com manchas claras e escuras
		vec3 vista = mix(cor, corFunda, 0.5) * luzDentro * 1.15 * (1.0 + clamp(dot(inclinacao, subindo.xz) * 4.5, -0.45, 0.6));
		if (dot(fora, fora) > 0.01) {
			vec3 ceuAli = ceuLiso;
			if (temCeu > 0.5) {
				float c = cos(ceuGiro), s = sin(ceuGiro);
				ceuAli = textureLod(ceu, equirectUv(normalize(vec3(c * fora.x - s * fora.z, fora.y, s * fora.x + c * fora.z))), 0.0).rgb * ceuForca;
			}
			float volta = 0.02 + 0.98 * pow(1.0 - clamp(dot(fora, normal), 0.0, 1.0), 5.0);
			ceuAli = ceuAli * vec3(0.8, 0.97, 1.02) + solLuz * pow(max(dot(fora, solDirecao), 0.0), 300.0) * 3.0;
			vista = mix(ceuAli, vista, volta);
		}
		vec3 passa = exp(-distance(vMundo, cameraPosition) * engole);
		gl_FragColor = vec4(vista * passa + massa * (1.0 - passa), dentro);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		return;
	}
	if (olho.y < 0.0) normal.y = -normal.y;

	float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(normal, olho), 0.0), 5.0);
	vec3 refletido = reflect(-olho, normal);
	refletido.y = abs(refletido.y);
	vec3 reflexo = ceuLiso;
	if (temCeu > 0.5) {
		float c = cos(ceuGiro), s = sin(ceuGiro);
		vec3 d = vec3(c * refletido.x - s * refletido.z, refletido.y, s * refletido.x + c * refletido.z);
		reflexo = textureLod(ceu, equirectUv(normalize(d)), 0.0).rgb * ceuForca;
	}

	vec3 luz = (solLuz * max(solDirecao.y, 0.0) + ceuLuz) * RECIPROCAL_PI;
	float fundura = max(fundo, 0.0);
	vec3 corpo = mix(cor, corFunda, 1.0 - exp(-fundura / max(clareza, 0.05))) * luz * 1.15;
	// brilho do sol (GGX): fino de perto; longe, as ondas que não se veem viram aspereza e abrem o rastro de luz
	float aspero = 0.055 + 0.17 * smoothstep(8.0, 160.0, vDistancia);
	float a2 = aspero * aspero * aspero * aspero;
	vec3 meioDoCaminho = normalize(solDirecao + olho);
	float nh = max(dot(normal, meioDoCaminho), 0.0);
	float espalhado = nh * nh * (a2 - 1.0) + 1.0;
	float brilho = a2 / (PI * espalhado * espalhado) * (0.02 + 0.98 * pow(1.0 - max(dot(olho, meioDoCaminho), 0.0), 5.0)) / (4.0 * max(dot(normal, olho), 0.12)) * step(0.0, solDirecao.y);
	// quanto de cada cor a água engole por metro: o vermelho some primeiro
	vec3 engole = vec3(2.3, 0.85, 0.68) / max(clareza, 0.05);
	// luz que atravessa a crista da onda, vista contra o sol
	float contra = pow(max(dot(-olho.xz, normalize(solDirecao.xz + vec2(0.0001))), 0.0), 3.0);
	vec3 translucida = cor * solLuz * RECIPROCAL_PI * clamp(vAltura / (0.05 + ondas * 0.35) + 0.15, 0.0, 1.0) * (0.18 + contra * 0.9) * (1.0 - normal.y * 0.6) * 0.9;
	vec3 saida;
	float opacidade;

	if (temPaisagem > 0.5) {
		// reflexo: a cena vista de baixo, tremida pelas ondas; onde não há nada, o céu já vem junto
		vec4 espelho = matrizReflexo * vec4(vMundo.x, vMundo.y, vMundo.z, 1.0);
		vec2 ondeReflete = espelho.xy / espelho.w + clamp(inclinacao * 0.05, -0.09, 0.09);
		reflexo = texture2D(mapaReflexo, clamp(ondeReflete, 0.001, 0.999)).rgb;

		// refração: o que está embaixo aparece deslocado, mais quanto mais fundo
		vec2 desvio = inclinacao * 0.045 * clamp(fundura, 0.0, 1.0) / (1.0 + vDistancia * 0.04);
		vec2 torta = clamp(tela + desvio, 0.001, 0.999);
		vec4 la = pontoAtras(torta);
		if (la.w > 0.5 && -la.z < vDistancia) { torta = tela; la = atras; } // não puxa o que está fora d'água
		vec3 noFundo = (mundoDaCamera * vec4(la.xyz, 1.0)).xyz;
		float coluna = la.w > 0.5 ? max(vMundo.y - noFundo.y, 0.0) : 20.0;
		vec3 embaixo = texture2D(mapaEmbaixo, torta).rgb;
		if (la.w > 0.5) {
			// cáusticas: as ondas juntam a luz do sol em fios que correm pelo fundo
			#ifdef ONDAS_FFT
				// onde a superfície acima está côncava, os raios se juntam
				vec2 q = noFundo.xz + solDirecao.xz / max(solDirecao.y, 0.25) * coluna;
				vec2 lente = texture2D(inclina1, q / lados.y * 1.9).zw + texture2D(inclina2, q / lados.z * 1.3).zw;
				float fios = clamp(pow(1.0 / max(abs(1.0 + (lente.x + lente.y) * 1.25), 0.22), 1.6) - 0.85, 0.0, 2.2) * 0.75;
			#else
				vec2 q = noFundo.xz * 1.35;
				float a = ruido(q + vec2(t * 0.45, t * 0.28)), b = ruido(q * 1.4 - vec2(t * 0.36, -t * 0.41));
				float fios = pow(1.0 - abs(a - b), 9.0);
			#endif
			embaixo *= 1.0 + fios * 1.1 * smoothstep(0.03, 0.35, coluna) * exp(-coluna / max(clareza, 0.05)) * clamp(solDirecao.y * 1.6, 0.0, 1.0);
		}
		vec3 passa = exp(-coluna * engole); // quanto do fundo ainda se vê, cor por cor
		vec3 massa = mix(cor, corFunda, 1.0 - exp(-coluna / max(clareza, 0.05))) * luz * 1.15 + translucida;
		vec3 atraves = embaixo * passa + massa * (1.0 - passa.g);
		saida = mix(atraves, reflexo, clamp(fresnel + 0.015, 0.0, 1.0));
		opacidade = 1.0; // o fundo já está desenhado aqui dentro
	} else {
		saida = mix(corpo + translucida, reflexo, fresnel);
		opacidade = mix(0.28, 0.95, 1.0 - exp(-fundura / max(clareza * 0.55, 0.05)));
		opacidade = clamp(opacidade + fresnel * 0.7, 0.0, 0.98);
	}
	saida += min(solLuz * brilho, vec3(40.0));

	// espuma: borda na beira e uma segunda linha que avança e recua
	float grao = ruido(p * 3.2 + t * 0.4) * 0.65 + ruido(p * 8.0 - t * 0.7) * 0.35;
	float borda = 1.0 - smoothstep(0.0, 0.05 + espuma * 0.26, fundura + (grao - 0.5) * 0.18);
	float linha = smoothstep(0.82, 1.0, sin(fundura * 17.0 - t * 2.2 + grao * 3.0)) * (1.0 - smoothstep(0.12, 0.2 + espuma * 0.55, fundura)) * smoothstep(0.35, 0.65, grao);
	// quanto de espuma cabe aqui; a rede de bolhas decide onde ela aparece
	float rendado = texture2D(renda, vOnde * 0.42 + vec2(t * 0.018, t * 0.011)).r * 0.62 + texture2D(renda, vOnde * 1.27 - vec2(t * 0.031, -t * 0.023)).r * 0.38;
	float cobre = clamp((borda * 0.74 + linha * 0.45 + quebra * 1.4 * espuma) * step(0.001, espuma), 0.0, 1.0);
	float branco = smoothstep(0.96 - cobre * 0.8, 1.16 - cobre * 0.6, rendado + cobre * 0.24) * smoothstep(0.02, 0.2, cobre);
	saida = mix(saida, vec3(0.92) * luz * 1.5 + reflexo * 0.12, branco);
	opacidade = max(opacidade, branco * 0.92);
	opacidade *= temPaisagem > 0.5 ? smoothstep(0.0, 0.05, semDistorcer) : smoothstep(-0.2, 0.03, fundo); // desmancha na beira

	opacidade *= dentro;
	saida = mix(saida, nevoaCor, smoothstep(nevoaDe, nevoaAte, vDistancia));
	gl_FragColor = vec4(saida, opacidade);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

const terrenosDa = (cena) => { const lista = []; cena.traverse((o) => { if (o.geometry?.type === 'TerrenoGeometry') lista.push(o); }); return lista; };

/** Altura do terreno (no mundo) num ponto, ou null fora dele. Terrenos girados de lado não contam. */
function alturaDoTerreno(terreno, x, z, ponto) {
	ponto.set(x, 0, z).applyMatrix4(terreno.userData.inversa);
	const { largura, profundidade, nx, nz, alturas } = terreno.geometry.dados;
	const u = (ponto.x / largura + 0.5) * (nx - 1), v = (ponto.z / profundidade + 0.5) * (nz - 1);
	if (u < 0 || v < 0 || u > nx - 1 || v > nz - 1) return null;
	const i = Math.min(nx - 2, Math.floor(u)), j = Math.min(nz - 2, Math.floor(v)), a = u - i, b = v - j, n = j * nx + i;
	const h = (alturas[n] * (1 - a) + alturas[n + 1] * a) * (1 - b) + (alturas[n + nx] * (1 - a) + alturas[n + nx + 1] * a) * b;
	return ponto.set(ponto.x, h, ponto.z).applyMatrix4(terreno.matrixWorld).y;
}

export const aguas = new Set(); // superfícies vivas: nenhuma aparece nos desenhos que alimentam o reflexo

const cenaVazia = new THREE.Scene(); // só para o renderizador esquecer o corte do reflexo (veja desenhar)

// Cada água desenha os seus passes e se pinta logo em seguida: um só conjunto de telas por renderizador serve a todas.
let alvos = new WeakMap(), paisagens = 0;
const criados = new Set();
function alvosDe(renderer) {
	if (!alvos.has(renderer)) {
		const opcoes = { type: THREE.HalfFloatType };
		const par = {
			embaixo: new THREE.WebGLRenderTarget(4, 4, { ...opcoes, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }),
			reflexo: new THREE.WebGLRenderTarget(4, 4, opcoes),
			feito: null, espelhado: null, quando: 0, // o que já está desenhado nelas
		};
		alvos.set(renderer, par);
		criados.add(par);
	}
	return alvos.get(renderer);
}

/**
 * Os dois desenhos extras da água de qualidade alta, vistos da câmera atual:
 * "embaixo" (cor e profundidade do que a água cobre) e "reflexo" (a cena espelhada no nível da água).
 */
export function criarPaisagem() {
	paisagens++;
	const espelho = new THREE.PerspectiveCamera();
	const plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
	const olho = new THREE.Vector3(), frente = new THREE.Vector3(), cima = new THREE.Vector3(), giro = new THREE.Matrix4(), tamanho = new THREE.Vector4();

	return {
		embaixo: null, reflexo: null, espelho,
		matriz: new THREE.Matrix4(),
		/** Devolve false quando não dá (vista 2D, câmera embaixo d'água). nivel null = sem reflexo (planeta).
		 * "marca" identifica o instante: várias águas no mesmo quadro aproveitam os mesmos desenhos. */
		desenhar(renderer, cena, camera, nivel, marca) {
			if (!camera.isPerspectiveCamera) return false;
			olho.setFromMatrixPosition(camera.matrixWorld);
			if (nivel !== null && olho.y <= nivel + 0.02) return false;
			const par = alvosDe(renderer);
			const { embaixo, reflexo } = par;
			this.embaixo = embaixo;
			this.reflexo = reflexo;
			renderer.getCurrentViewport(tamanho);
			const largura = Math.max(4, Math.round(tamanho.z)), altura = Math.max(4, Math.round(tamanho.w));
			if (embaixo.width !== largura || embaixo.height !== altura) {
				embaixo.setSize(largura, altura);
				reflexo.setSize(Math.max(4, largura >> 1), Math.max(4, altura >> 1));
				par.feito = par.espelhado = null;
			}
			const agora = performance.now();
			if (agora - par.quando > 40) par.feito = par.espelhado = null;
			const instante = marca === undefined ? null : `${marca}|${cena.uuid}|${camera.uuid}|${camera.matrixWorld.elements.join()}`;
			const temEmbaixo = instante !== null && par.feito === instante;
			const doNivel = nivel === null || instante === null ? null : `${instante}|${Math.round(nivel * 20)}`;
			const temReflexo = doNivel !== null && par.espelhado === doNivel;
			// câmera espelhada no nível da água, olhando para o ponto espelhado
			giro.extractRotation(camera.matrixWorld);
			frente.set(0, 0, -1).applyMatrix4(giro).add(olho);
			cima.set(0, 1, 0).applyMatrix4(giro);
			espelho.position.set(olho.x, 2 * nivel - olho.y, olho.z);
			espelho.up.set(cima.x, -cima.y, cima.z);
			espelho.lookAt(frente.x, 2 * nivel - frente.y, frente.z);
			espelho.near = camera.near;
			espelho.far = camera.far;
			espelho.projectionMatrix.copy(camera.projectionMatrix);
			espelho.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
			espelho.updateMatrixWorld();
			this.matriz.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(espelho.projectionMatrix).multiply(espelho.matrixWorldInverse);

			if (temEmbaixo && (nivel === null || temReflexo)) return true; // outra água já desenhou isto neste quadro
			const antes = { alvo: renderer.getRenderTarget(), cortes: renderer.clippingPlanes, limpar: renderer.autoClear, sombras: renderer.shadowMap.autoUpdate };
			let refletiu = false;
			const visiveis = [...aguas].filter((m) => m.visible);
			for (const m of visiveis) m.visible = false;
			renderer.autoClear = true;
			renderer.shadowMap.autoUpdate = false; // as sombras do quadro já estão prontas
			try {
				if (!temEmbaixo) {
					renderer.setRenderTarget(embaixo);
					renderer.clear();
					renderer.render(cena, camera);
					par.feito = instante;
					par.quando = agora;
				}
				if (nivel === null) return true;
				plano.constant = -(nivel - 0.03); // no reflexo só entra o que está acima da água
				renderer.clippingPlanes = [plano];
				renderer.setRenderTarget(reflexo);
				renderer.clear();
				renderer.render(cena, espelho);
				par.espelhado = doNivel;
				refletiu = true;
			} finally {
				renderer.clippingPlanes = antes.cortes;
				renderer.shadowMap.autoUpdate = antes.sombras;
				renderer.autoClear = antes.limpar;
				renderer.setRenderTarget(antes.alvo);
				for (const m of visiveis) m.visible = true;
				if (refletiu) {
					// O renderizador só atualiza o corte no começo de cada desenho: sem isto, o plano do reflexo continuava
					// valendo no resto do quadro e apagava tudo abaixo do nível da água (setas e caixa de seleção, partículas).
					renderer.autoClear = false;
					renderer.render(cenaVazia, camera);
					renderer.autoClear = antes.limpar;
				}
			}
			return true;
		},
		descartar() {
			if (--paisagens > 0) return;
			for (const { embaixo, reflexo } of criados) { embaixo.depthTexture.dispose(); embaixo.dispose(); reflexo.dispose(); }
			criados.clear();
			alvos = new WeakMap();
		},
	};
}

/** Uma superfície de água pronta para desenhar. Chame atualizar(cena, matrizDoObjeto, tempo) a cada quadro. */
export function criarSuperficie(entrada) {
	const dados = completarAgua(entrada);
	const pintada = !!dados.pintada;
	const leve = dados.qualidade === 'leve' || ehCelular();
	const comVento = !leve;
	const divisoes = (m) => Math.min(220, Math.max(8, Math.round(m * 3)));
	const plana = () => new THREE.PlaneGeometry(dados.largura, dados.profundidade, divisoes(dados.largura), divisoes(dados.profundidade)).rotateX(-Math.PI / 2);
	let mascara = null;
	const abrir = (salva) => {
		const m = abrirMascara(salva), t = medidas(m);
		dados.largura = t.largura;
		dados.profundidade = t.altura;
		mascara?.dispose();
		mascara = texturaDaMascara(m);
	};
	if (pintada) abrir(dados.pintada);
	// poças e lagos pequenos não precisam da grade de um mar
	const lado = pintada ? 128 : Math.round(THREE.MathUtils.clamp(Math.max(dados.largura, dados.profundidade) * 8, 96, 300));
	let geometria = comVento
		? new THREE.PlaneGeometry(2, 2, lado, lado).rotateX(-Math.PI / 2) // grade de -1 a 1; o sombreador a espalha
		: plana();
	const limitar = () => { if (comVento) geometria.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(dados.largura, dados.profundidade) / 2 + 2); };
	if (pintada) limitar();
	const valores = new Uint16Array(LADO_DO_FUNDO * LADO_DO_FUNDO);
	const mapa = new THREE.DataTexture(valores, LADO_DO_FUNDO, LADO_DO_FUNDO, THREE.RedFormat, THREE.HalfFloatType);
	mapa.magFilter = mapa.minFilter = THREE.LinearFilter;
	const vazio = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
	vazio.needsUpdate = true;
	const u = (value) => ({ value });
	const material = new THREE.ShaderMaterial({
		vertexShader: VERTICE, fragmentShader: FRAGMENTO, transparent: true, depthWrite: false, side: THREE.DoubleSide,
		uniforms: {
			tempo: u(0), ondas: u(dados.ondas), velocidade: u(dados.velocidade), espuma: u(dados.espuma), clareza: u(dados.clareza),
			cor: u(new THREE.Color(dados.cor)), corFunda: u(new THREE.Color(dados.corFunda)),
			solDirecao: u(new THREE.Vector3(0.4, 0.8, 0.3).normalize()), solLuz: u(new THREE.Color(2, 2, 2)), ceuLuz: u(new THREE.Color(1.5, 1.6, 1.8)),
			ceuLiso: u(new THREE.Color('#9fc4e8')), ceu: u(vazio), temCeu: u(0), ceuForca: u(1), ceuGiro: u(0),
			nevoaCor: u(new THREE.Color()), nevoaDe: u(1e8), nevoaAte: u(2e8), mapaDoFundo: u(mapa),
			mapaReflexo: u(vazio), mapaEmbaixo: u(vazio), mapaDistancia: u(vazio), temPaisagem: u(0), janela: u(new THREE.Vector4(0, 0, 1, 1)),
			matrizReflexo: u(new THREE.Matrix4()), projecaoInversa: u(new THREE.Matrix4()), mundoDaCamera: u(new THREE.Matrix4()),
			onda0: u(vazio), onda1: u(vazio), onda2: u(vazio), inclina0: u(vazio), inclina1: u(vazio), inclina2: u(vazio),
			lados: u(new THREE.Vector3(1, 1, 1)), centro: u(new THREE.Vector2()), meio: u(new THREE.Vector2(dados.largura / 2, dados.profundidade / 2)),
			amplitude: u(Math.min(0.45 + dados.ondas * 0.75, 1.6) * Math.min(dados.ondas * 8, 1)),
			mascara: u(mascara ?? vazio), temMascara: u(pintada ? 1 : 0), renda: u(texturaDeEspuma()), debaixo: u(0),
		},
		defines: comVento ? { ONDAS_FFT: '' } : {},
	});
	const malha = new THREE.Mesh(geometria, material);
	malha.userData.particula = true; // é um efeito: não some com o personagem em primeira pessoa
	malha.frustumCulled = pintada; // várias poças: a que está fora da vista não custa nada
	malha.raycast = () => {};
	malha.renderOrder = -1; // partículas e transparentes vêm por cima
	aguas.add(malha);

	const paisagem = leve ? null : criarPaisagem();
	let cenaDaFase = null, vento = null;
	const naCamera = new THREE.Vector3(), paraDentro = new THREE.Matrix4();
	/** Altura da água, se a câmera estiver mergulhada nela; senão null. */
	function mergulhada(camera) {
		if (!camera.isPerspectiveCamera) return null;
		naCamera.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(paraDentro.copy(malha.matrixWorld).invert());
		if (naCamera.y > -0.03 || Math.abs(naCamera.x) > dados.largura / 2 || Math.abs(naCamera.z) > dados.profundidade / 2) return null;
		if (pintada) {
			const { data, width, height } = mascara.image;
			const i = Math.min(width - 1, Math.floor((naCamera.x / dados.largura + 0.5) * width)), j = Math.min(height - 1, Math.floor((naCamera.z / dados.profundidade + 0.5) * height));
			if (data[j * width + i] < 110 || naCamera.y < -6) return null;
		}
		return malha.matrixWorld.elements[13];
	}
	const deBaixo = paisagem ? criarVistaDeBaixo(material, paisagem, mergulhada, () => cenaDaFase) : null;
	if (deBaixo) malha.add(deBaixo.malha);
	const naAgua = new THREE.Vector3(), paraAgua = new THREE.Matrix4();
	malha.onBeforeRender = (renderer, c, camera, g, usado) => {
		if (usado !== material) return; // passes de oclusão e desfoque
		const v = material.uniforms;
		v.debaixo.value = mergulhada(camera) === null ? 0 : 1;
		if (comVento) {
			const grande = !pintada && Math.max(dados.largura, dados.profundidade) >= 80;
			vento ??= ondasDe(renderer, { pontos: grande ? 256 : 128, vento: 3 + dados.ondas * 8, alcance: pintada ? 900 : THREE.MathUtils.clamp(Math.max(dados.largura, dados.profundidade) * 70, 600, 80000) }, dados.velocidade);
			vento.calcular(renderer, v.tempo.value * dados.velocidade);
			vento.deslocamento.forEach((t, i) => (v['onda' + i].value = t));
			vento.derivadas.forEach((t, i) => (v['inclina' + i].value = t));
			v.lados.value.fromArray(vento.lados);
			naAgua.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(paraAgua.copy(malha.matrixWorld).invert());
			// anda em passos, para os vértices não "nadarem" quando a câmera se mexe
			v.centro.value.set(Math.round(THREE.MathUtils.clamp(naAgua.x, -dados.largura / 2, dados.largura / 2) * 2) / 2, Math.round(THREE.MathUtils.clamp(naAgua.z, -dados.profundidade / 2, dados.profundidade / 2) * 2) / 2);
		}
		const pronta = !!paisagem && !!cenaDaFase && paisagem.desenhar(renderer, cenaDaFase, camera, malha.matrixWorld.elements[13], v.tempo.value);
		v.temPaisagem.value = pronta ? 1 : 0;
		renderer.getCurrentViewport(v.janela.value);
		if (pronta) {
			v.mapaEmbaixo.value = paisagem.embaixo.texture;
			v.mapaDistancia.value = paisagem.embaixo.depthTexture;
			v.mapaReflexo.value = paisagem.reflexo.texture;
			v.matrizReflexo.value.copy(paisagem.matriz);
			v.projecaoInversa.value.copy(camera.projectionMatrixInverse);
			v.mundoDaCamera.value.copy(camera.matrixWorld);
		}
		material.uniformsNeedUpdate = true;
	};

	let chave = '';
	const matriz = new THREE.Matrix4(), ponto = new THREE.Vector3(), local = new THREE.Vector3(), posicao = new THREE.Vector3(), alvo = new THREE.Vector3();

	/** Refaz o mapa de profundidade quando a água ou algum terreno muda. */
	function medirFundo(cena) {
		const terrenos = terrenosDa(cena);
		for (const t of terrenos) t.updateWorldMatrix(true, false);
		const nova = matriz.elements.join() + terrenos.map((t) => t.geometry.uuid + t.geometry.attributes.position.version + t.matrixWorld.elements.join()).join();
		if (nova === chave) return;
		chave = nova;
		for (const t of terrenos) t.userData.inversa = t.matrixWorld.clone().invert();
		for (let j = 0; j < LADO_DO_FUNDO; j++) {
			for (let i = 0; i < LADO_DO_FUNDO; i++) {
				// a linha 0 da textura é uv.y = 0, que no plano deitado é o lado +z
				local.set((i / (LADO_DO_FUNDO - 1) - 0.5) * dados.largura, 0, (0.5 - j / (LADO_DO_FUNDO - 1)) * dados.profundidade).applyMatrix4(matriz);
				let chao = null;
				for (const t of terrenos) { const h = alturaDoTerreno(t, local.x, local.z, ponto); if (h !== null && (chao === null || h > chao)) chao = h; }
				valores[j * LADO_DO_FUNDO + i] = THREE.DataUtils.toHalfFloat(chao === null ? 20 : THREE.MathUtils.clamp(local.y - chao, -20, 20));
			}
		}
		for (const t of terrenos) delete t.userData.inversa;
		mapa.needsUpdate = true;
	}

	return {
		malha,
		dados,
		/** O pincel mudou a água pintada: troca a máscara sem recriar nada. */
		repintar(salva) {
			abrir(salva);
			material.uniforms.mascara.value = mascara;
			material.uniforms.meio.value.set(dados.largura / 2, dados.profundidade / 2);
			if (!comVento) { geometria.dispose(); geometria = malha.geometry = plana(); }
			limitar();
			chave = '';
		},
		atualizar(cena, doObjeto, tempo) {
			cenaDaFase = cena;
			matriz.copy(doObjeto);
			medirFundo(cena);
			const v = material.uniforms;
			v.tempo.value = tempo % 3600;
			const { sol, ambiente } = luzesDaCena(cena);
			if (sol) {
				sol.getWorldPosition(posicao);
				sol.target.getWorldPosition(alvo);
				v.solDirecao.value.copy(posicao.sub(alvo)).normalize();
				v.solLuz.value.copy(sol.color).multiplyScalar(sol.intensity);
			}
			if (ambiente) v.ceuLuz.value.copy(ambiente.color).lerp(ambiente.groundColor, 0.25).multiplyScalar(ambiente.intensity);
			const fundo = cena.background;
			const panorama = !!fundo?.isTexture && fundo.mapping === THREE.EquirectangularReflectionMapping;
			v.temCeu.value = panorama ? 1 : 0;
			v.ceu.value = panorama ? fundo : vazio;
			v.ceuForca.value = panorama ? cena.backgroundIntensity ?? 1 : 1;
			v.ceuGiro.value = cena.backgroundRotation?.y ?? 0;
			if (fundo?.isColor) v.ceuLiso.value.copy(fundo);
			const neblina = cena.fog;
			v.nevoaDe.value = neblina?.isFog ? neblina.near : 1e8;
			v.nevoaAte.value = neblina?.isFog ? neblina.far : 2e8;
			if (neblina) v.nevoaCor.value.copy(neblina.color);
		},
		descartar() { aguas.delete(malha); deBaixo?.descartar(); paisagem?.descartar(); vento?.descartar(); geometria.dispose(); material.dispose(); mapa.dispose(); vazio.dispose(); mascara?.dispose(); malha.removeFromParent(); },
	};
}

export const ehOceano = (objeto) => objeto.geometry?.type === 'PlanetaGeometry';

/** A água de um objeto: casca em volta, se for planeta; em pé, nas fases 2D; superfície deitada nos demais. */
export const criarAguaDe = (objeto) => (ehOceano(objeto) ? criarOceano(objeto.geometry, objeto.userData.agua)
	: objeto.userData.agua.emPe ? criarAguaDeLado(objeto.userData.agua) : criarSuperficie(objeto.userData.agua));

/** Sistema do jogo. */
export function criarAgua(cena, camera, renderer) {
	const itens = [];
	cena.traverse((o) => { if (o.userData.agua) itens.push({ objeto: o }); });
	if (!itens.length || (renderer && !renderer.isWebGLRenderer)) return null;
	for (const item of itens) {
		item.superficie = criarAguaDe(item.objeto);
		item.objeto.add(item.superficie.malha);
	}
	let tempo = 0;
	const desenhar = () => {
		for (const { objeto, superficie } of itens) {
			objeto.updateWorldMatrix(true, false);
			superficie.atualizar(cena, objeto.matrixWorld, tempo);
		}
	};
	desenhar();
	return {
		atualizar(dt) { tempo += dt; desenhar(); },
		parar() { for (const { superficie } of itens) superficie.descartar(); },
	};
}
