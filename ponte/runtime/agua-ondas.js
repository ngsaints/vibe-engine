// Ondas de vento calculadas na placa de vídeo (método de Tessendorf, o dos oceanos de cinema e dos jogos AA):
// um espectro estatístico do mar (JONSWAP) vira altura, deslocamento, inclinação e espuma por transformada de
// Fourier inversa. São três "cascatas" de tamanhos diferentes somadas, para o padrão não se repetir à vista.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { anisotropia } from './qualidade.js';

export const LADOS = [67, 17.3, 4.7]; // metros cobertos por cascata
const CORTES = [0, (2 * Math.PI * 6) / LADOS[1], (2 * Math.PI * 6) / LADOS[2], 1e9]; // cada uma fica com uma faixa de comprimentos
const G = 9.81;

function sorteio(semente) {
	let s = semente % 2147483647 || 1;
	const proximo = () => (s = (s * 16807) % 2147483647) / 2147483647;
	return () => Math.sqrt(-2 * Math.log(proximo() || 1e-9)) * Math.cos(2 * Math.PI * proximo()); // normal(0, 1)
}

/** Energia do mar para um vetor de onda: JONSWAP com as ondas espalhadas em volta da direção do vento. */
function energia(kx, kz, vento, rumo, alcance) {
	const k = Math.hypot(kx, kz);
	if (k < 1e-4) return 0;
	const w = Math.sqrt(G * k); // alcance: metros de água aberta soprados pelo vento (num lago, ondas curtas)
	const pico = 22 * Math.cbrt((G * G) / (vento * alcance));
	const alfa = 0.076 * Math.pow((vento * vento) / (alcance * G), 0.22);
	const sigma = w <= pico ? 0.07 : 0.09;
	const realce = Math.pow(3.3, Math.exp(-((w - pico) ** 2) / (2 * sigma * sigma * pico * pico)));
	const s = ((alfa * G * G) / w ** 5) * Math.exp(-1.25 * (pico / w) ** 4) * realce;
	const desvio = Math.atan2(kz, kx) - rumo;
	const meio = Math.abs(Math.cos(desvio / 2));
	const direcao = 0.58 * Math.pow(meio, 8) + 0.012; // um pouco de onda cruzada
	const curtas = Math.exp(-((k * 0.012) ** 2));
	return (s * direcao * (G / (2 * w)) * curtas) / k;
}

/** Amplitudes iniciais das três cascatas, lado a lado numa textura só. */
function espectroInicial(N, vento, rumo, alcance, semente) {
	const dados = new Float32Array(N * 3 * N * 4);
	LADOS.forEach((lado, c) => {
		const normal = sorteio(semente * 31 + c * 977 + 5);
		const dk = (2 * Math.PI) / lado;
		const h = new Float32Array(N * N * 2);
		for (let n = 0; n < N; n++) {
			for (let m = 0; m < N; m++) {
				const a = normal(), b = normal();
				if (m === N / 2 || n === N / 2) continue;
				const kx = (m < N / 2 ? m : m - N) * dk, kz = (n < N / 2 ? n : n - N) * dk, k = Math.hypot(kx, kz);
				if (k < CORTES[c] || k >= CORTES[c + 1]) continue;
				const raiz = Math.sqrt((energia(kx, kz, vento, rumo, alcance) * dk * dk) / 4);
				h[(n * N + m) * 2] = a * raiz;
				h[(n * N + m) * 2 + 1] = b * raiz;
			}
		}
		for (let n = 0; n < N; n++) {
			for (let m = 0; m < N; m++) {
				const i = (n * N + m) * 2, o = (((N - n) % N) * N + ((N - m) % N)) * 2;
				dados.set([h[i], h[i + 1], h[o], h[o + 1]], (n * N * 3 + c * N + m) * 4);
			}
		}
	});
	const t = new THREE.DataTexture(dados, N * 3, N, THREE.RGBAFormat, THREE.FloatType);
	t.needsUpdate = true;
	return t;
}

const VERTICE = `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Amplitudes no instante t, já com as derivadas. Cada par de campos reais divide um número complexo.
const ESPECTRO = (N) => `
precision highp float;
uniform sampler2D inicial;
uniform float tempo;
uniform vec3 lados;
layout(location = 0) out vec4 saidaA;
layout(location = 1) out vec4 saidaB;
vec2 vezes(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 porI(vec2 a) { return vec2(-a.y, a.x); }
void main() {
	ivec2 p = ivec2(gl_FragCoord.xy);
	int cascata = p.x / ${N};
	vec2 indice = vec2(p.x - cascata * ${N}, p.y);
	indice -= step(vec2(${N / 2}.0), indice) * ${N}.0;
	vec2 k = indice * 6.28318530718 / lados[cascata];
	float modulo = max(length(k), 0.0001);
	vec4 h0 = texelFetch(inicial, p, 0);
	float fase = sqrt(${G} * modulo) * tempo;
	vec2 gira = vec2(cos(fase), -sin(fase));
	vec2 h = vezes(h0.xy, gira) + vezes(vec2(h0.z, -h0.w), vec2(gira.x, -gira.y));
	vec2 dx = porI(h) * k.x / modulo, dz = porI(h) * k.y / modulo;
	vec2 inclinaX = porI(h) * k.x, inclinaZ = porI(h) * k.y;
	vec2 dxx = -h * k.x * k.x / modulo, dzz = -h * k.y * k.y / modulo, dxz = -h * k.x * k.y / modulo;
	saidaA = vec4(h + porI(dxz), dx + porI(dz));
	saidaB = vec4(inclinaX + porI(inclinaZ), dxx + porI(dzz));
}`;

// Um estágio da transformada (Stockham), na horizontal ou na vertical, nas três cascatas de uma vez.
const BORBOLETA = (N) => `
precision highp float;
uniform sampler2D entradaA;
uniform sampler2D entradaB;
uniform int passo;
uniform bool deitado;
layout(location = 0) out vec4 saidaA;
layout(location = 1) out vec4 saidaB;
vec4 girar(vec4 v, vec2 w) { return vec4(v.x * w.x - v.y * w.y, v.x * w.y + v.y * w.x, v.z * w.x - v.w * w.y, v.z * w.y + v.w * w.x); }
void main() {
	ivec2 p = ivec2(gl_FragCoord.xy);
	int inicio = deitado ? (p.x / ${N}) * ${N} : 0;
	int j = deitado ? p.x - inicio : p.y;
	int base = (j / (passo * 2)) * passo + j % passo;
	ivec2 a = deitado ? ivec2(inicio + base, p.y) : ivec2(p.x, base);
	ivec2 b = deitado ? ivec2(inicio + base + ${N / 2}, p.y) : ivec2(p.x, base + ${N / 2});
	float angulo = 6.28318530718 * float(j % (passo * 2)) / float(passo * 2);
	vec2 w = vec2(cos(angulo), sin(angulo));
	saidaA = texelFetch(entradaA, a, 0) + girar(texelFetch(entradaA, b, 0), w);
	saidaB = texelFetch(entradaB, a, 0) + girar(texelFetch(entradaB, b, 0), w);
}`;

// Separa uma cascata em: deslocamento (xyz) + espuma acumulada, e inclinações.
const MONTAGEM = (N) => `
precision highp float;
uniform sampler2D entradaA;
uniform sampler2D entradaB;
uniform sampler2D antes;
uniform int cascata;
uniform float ponta, some, limite;
layout(location = 0) out vec4 deslocamento;
layout(location = 1) out vec4 derivadas;
void main() {
	ivec2 p = ivec2(gl_FragCoord.xy);
	vec4 a = texelFetch(entradaA, p + ivec2(cascata * ${N}, 0), 0);
	vec4 b = texelFetch(entradaB, p + ivec2(cascata * ${N}, 0), 0);
	float dxx = b.z * ponta, dzz = b.w * ponta, dxz = a.y * ponta;
	// onde a superfície se dobra sobre si mesma, a onda quebra: nasce espuma, que depois vai sumindo
	float dobra = (1.0 + dxx) * (1.0 + dzz) - dxz * dxz;
	float nova = clamp((limite - dobra) * 2.2, 0.0, 1.0);
	float espuma = max(texelFetch(antes, p, 0).a * some, nova);
	deslocamento = vec4(a.z * ponta, a.x, a.w * ponta, espuma);
	derivadas = vec4(b.x, b.y, dxx, dzz);
}`;

const partilhadas = new WeakMap(); // renderizador -> Map(chave -> { ondas, usos })

/** O mesmo mar serve a todas as águas iguais: uma poça a mais não custa mais memória nem mais cálculo. */
export function ondasDe(renderer, opcoes, velocidade) {
	if (!partilhadas.has(renderer)) partilhadas.set(renderer, new Map());
	const mapa = partilhadas.get(renderer), chave = JSON.stringify([opcoes, velocidade]);
	if (!mapa.has(chave)) mapa.set(chave, { ondas: criarOndas(opcoes), usos: 0 });
	const item = mapa.get(chave);
	item.usos++;
	const { ondas } = item;
	return {
		lados: ondas.lados, deslocamento: ondas.deslocamento, derivadas: ondas.derivadas,
		calcular: (r, tempo) => ondas.calcular(r, tempo),
		descartar() {
			if (--item.usos > 0) return;
			ondas.descartar();
			mapa.delete(chave);
		},
	};
}

/** pontos por lado (128 ou 256); vento em m/s; rumo em radianos; alcance em metros; ponta = quanto as cristas afinam. */
export function criarOndas({ pontos: N = 128, vento = 7, rumo = 0.6, alcance = 8000, ponta = 0.95, semente = 7 } = {}) {
	const ESTAGIOS = Math.log2(N);
	const inicial = espectroInicial(N, vento, rumo, alcance, semente);
	const alvo = (largura, opcoes) => new THREE.WebGLRenderTarget(largura, N, { count: 2, depthBuffer: false, ...opcoes }); // N linhas
	const exato = { type: THREE.FloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter };
	const mapa = { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: anisotropia(8) };
	let ida = alvo(N * 3, exato), volta = alvo(N * 3, exato);
	const cascatas = LADOS.map(() => [alvo(N, mapa), alvo(N, mapa)]); // [atual, anterior]
	const material = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTICE, fragmentShader, uniforms, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
	const espectro = material(ESPECTRO(N), { inicial: { value: inicial }, tempo: { value: 0 }, lados: { value: new THREE.Vector3(...LADOS) } });
	const borboleta = material(BORBOLETA(N), { entradaA: { value: null }, entradaB: { value: null }, passo: { value: 1 }, deitado: { value: true } });
	const montagem = material(MONTAGEM(N), { entradaA: { value: null }, entradaB: { value: null }, antes: { value: null }, cascata: { value: 0 }, ponta: { value: ponta }, some: { value: 0.98 }, limite: { value: 0.62 } });
	const quadro = new FullScreenQuad(espectro);
	let feito = null;

	return {
		lados: LADOS,
		deslocamento: cascatas.map((c) => c[0].textures[0]),
		derivadas: cascatas.map((c) => c[0].textures[1]),
		/** Calcula o mar no instante pedido (uma vez por instante, mesmo com várias câmeras). */
		calcular(renderer, tempo) {
			if (tempo === feito) return;
			const passou = feito === null ? 0 : Math.min(Math.max(tempo - feito, 0), 0.1);
			feito = tempo;
			const antes = { alvo: renderer.getRenderTarget(), limpar: renderer.autoClear, sombras: renderer.shadowMap.autoUpdate };
			renderer.autoClear = false;
			renderer.shadowMap.autoUpdate = false;
			const desenhar = (m, destino) => { quadro.material = m; renderer.setRenderTarget(destino); quadro.render(renderer); };
			espectro.uniforms.tempo.value = tempo;
			desenhar(espectro, ida);
			for (const deitado of [true, false]) {
				for (let e = 0; e < ESTAGIOS; e++) {
					borboleta.uniforms.entradaA.value = ida.textures[0];
					borboleta.uniforms.entradaB.value = ida.textures[1];
					borboleta.uniforms.passo.value = 1 << e;
					borboleta.uniforms.deitado.value = deitado;
					desenhar(borboleta, volta);
					[ida, volta] = [volta, ida];
				}
			}
			montagem.uniforms.entradaA.value = ida.textures[0];
			montagem.uniforms.entradaB.value = ida.textures[1];
			montagem.uniforms.some.value = Math.exp(-passou * 0.55);
			cascatas.forEach((par, c) => {
				par.reverse();
				montagem.uniforms.cascata.value = c;
				montagem.uniforms.antes.value = par[1].textures[0];
				montagem.uniformsNeedUpdate = true;
				desenhar(montagem, par[0]);
				this.deslocamento[c] = par[0].textures[0];
				this.derivadas[c] = par[0].textures[1];
			});
			renderer.setRenderTarget(antes.alvo);
			renderer.autoClear = antes.limpar;
			renderer.shadowMap.autoUpdate = antes.sombras;
		},
		descartar() {
			for (const r of [ida, volta, ...cascatas.flat()]) r.dispose();
			for (const m of [espectro, borboleta, montagem]) m.dispose();
			inicial.dispose();
			quadro.dispose();
		},
	};
}
