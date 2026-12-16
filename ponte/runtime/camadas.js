// Camadas de textura do terreno e do planeta (como as "layers" da Unity e da Unreal): cada vértice tem um peso por
// camada e o sombreador mistura fotos escaneadas (PBR: cor, relevo e rugosidade; ver ponte/texturas/LICENCA.txt).
// objeto.userData.terreno ajusta: { escala: 4 (metros por repetição), imagens: { grama: 'arquivo.png' }, lisas: false }
import * as THREE from 'three';
import { urlDoAsset } from './caminhos.js';
import { anisotropia, ehCelular } from './qualidade.js';
import { componente } from '../../compartilhado/componentes.mjs';
import { padroes } from '../../compartilhado/sdk.mjs';

export const CAMADAS = Object.keys(componente('terreno').campos.imagens.campos);
const ladoTextura = () => ehCelular() ? 512 : 1024;

// vezes: repetições a cada "escala" metros; tom: correção de cor; relevo: força do mapa normal;
// cor: tom para onde a foto padrão é puxada (e o que se vê enquanto ela carrega); quanto: de 0 (foto crua) a 1
const AJUSTES = {
	grama: { vezes: 1.7, tom: [1, 1, 1], relevo: 1.1, cor: [84, 112, 44], quanto: 0.6 },
	terra: { vezes: 1.4, tom: [1, 1, 1], relevo: 1.1, cor: [108, 88, 66], quanto: 0.86 },
	pedra: { vezes: 0.75, tom: [1.04, 1.03, 1.02], relevo: 1.35, cor: [122, 112, 100], quanto: 0.15 },
	areia: { vezes: 1.3, tom: [1.1, 1.06, 0.98], relevo: 0.9, cor: [182, 156, 116], quanto: 0.3 },
	neve: { vezes: 1.0, tom: [1.08, 1.1, 1.14], relevo: 0.7, cor: [216, 222, 232], quanto: 0.2 },
};

const endereco = (nome, mapa) => new URL(`../texturas/${nome}_${mapa}.jpg`, import.meta.url).href;
/** Imagem da camada para os botões do painel. */
export const miniaturaDaCamada = (nome) => endereco(nome, 'cor');

const carregarImagem = (url) => new Promise((ok, erro) => {
	const imagem = new Image();
	imagem.onload = () => ok(imagem);
	imagem.onerror = () => erro(new Error('Não consegui abrir a textura ' + url));
	imagem.src = url;
});

const tela = typeof document === 'undefined' ? null : document.createElement('canvas');
function pixels(imagem) {
	const LADO = ladoTextura();
	tela.width = tela.height = LADO;
	const g = tela.getContext('2d', { willReadFrequently: true });
	g.setTransform(1, 0, 0, -1, 0, LADO); // a linha de baixo vem primeiro, como o mapa normal (OpenGL) espera
	g.drawImage(imagem, 0, 0, LADO, LADO);
	return g.getImageData(0, 0, LADO, LADO).data;
}

export function liberarCamadas() {
	// O editor compartilha materiais com a cena aberta.
	if (!globalThis.MEU_JOGO) return;
	// Reutilize somente o conjunto padrão entre fases. Imagens do usuário saem com a fase.
	for (const [chave, item] of conjuntos) {
		if (chave === padrao) continue;
		item.cor.dispose();
		item.relevo.dispose();
		conjuntos.delete(chave);
	}
	if (tela) tela.width = tela.height = 0;
}

const conjuntos = new Map(); // imagens próprias -> { cor, relevo, pronto }
const padrao = JSON.stringify(CAMADAS.map(() => ''));

/** As cinco camadas empilhadas em duas texturas: cor + altura, e relevo (xy) + rugosidade. */
function conjunto(imagens = {}) {
	const chave = JSON.stringify(CAMADAS.map((c) => imagens[c] ?? ''));
	if (conjuntos.has(chave)) return conjuntos.get(chave);
	const LADO = ladoTextura();
	const tamanho = LADO * LADO * 4;
	const cor = new Uint8Array(tamanho * CAMADAS.length), relevo = new Uint8Array(tamanho * CAMADAS.length);
	CAMADAS.forEach((nome, i) => {
		const [r, g, b] = AJUSTES[nome].cor;
		for (let n = i * tamanho; n < (i + 1) * tamanho; n += 4) {
			cor[n] = r; cor[n + 1] = g; cor[n + 2] = b; cor[n + 3] = 128;
			relevo[n] = relevo[n + 1] = 128; relevo[n + 2] = 230; relevo[n + 3] = 255;
		}
	});
	const empilhar = (dados, espaco) => {
		const t = new THREE.DataArrayTexture(dados, LADO, LADO, CAMADAS.length);
		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		t.magFilter = THREE.LinearFilter;
		t.minFilter = THREE.LinearMipmapLinearFilter;
		t.generateMipmaps = true;
		t.anisotropy = anisotropia(8);
		t.colorSpace = espaco;
		t.needsUpdate = true;
		return t;
	};
	const item = { cor: empilhar(cor, THREE.SRGBColorSpace), relevo: empilhar(relevo, THREE.NoColorSpace) };

	async function preencher(nome, i) {
		const proprio = imagens[nome];
		const [foto, normal, rugosidade] = await Promise.all(proprio
			? [carregarImagem(urlDoAsset(proprio))]
			: [carregarImagem(endereco(nome, 'cor')), carregarImagem(endereco(nome, 'normal')), carregarImagem(endereco(nome, 'rugosidade'))]);
		const inicio = i * tamanho;
		const c = pixels(foto);
		// altura aproximada pelo claro e escuro da foto: é ela que faz uma camada entrar nas frestas da outra
		let soma = 0, quadrados = 0;
		for (let n = 0; n < tamanho; n += 4) { const l = c[n] * 0.3 + c[n + 1] * 0.6 + c[n + 2] * 0.1; soma += l; quadrados += l * l; }
		const media = soma / (LADO * LADO), desvio = Math.sqrt(Math.max(quadrados / (LADO * LADO) - media * media, 1));
		const { cor: alvo, quanto } = AJUSTES[nome], k = proprio ? 0 : quanto;
		for (let n = 0; n < tamanho; n += 4) {
			const l = c[n] * 0.3 + c[n + 1] * 0.6 + c[n + 2] * 0.1;
			// puxa o matiz sem apagar o claro e escuro da foto
			for (let canal = 0; canal < 3; canal++) cor[inicio + n + canal] = Math.min(c[n + canal] * (1 - k) + alvo[canal] * (l / media) * k, 255);
			cor[inicio + n + 3] = Math.min(Math.max(128 + ((l - media) / desvio) * 64, 0), 255);
		}
		if (normal) {
			const v = pixels(normal);
			for (let n = 0; n < tamanho; n += 4) { relevo[inicio + n] = v[n]; relevo[inicio + n + 1] = v[n + 1]; }
		}
		if (rugosidade) {
			const v = pixels(rugosidade);
			for (let n = 0; n < tamanho; n += 4) relevo[inicio + n + 2] = v[n];
		}
	}
	item.pronto = Promise.all(CAMADAS.map((nome, i) => preencher(nome, i).catch((e) => console.warn(e.message)))).then(() => {
		item.cor.needsUpdate = item.relevo.needsUpdate = true;
		window.dispatchEvent(new Event('me-textura'));
	});
	conjuntos.set(chave, item);
	return item;
}

/** Resolve quando todas as texturas pedidas até agora chegaram (o jogo publicado espera por isto). */
export const texturasProntas = () => Promise.all([...conjuntos.values()].map((c) => c.pronto));

const VERTICE = `attribute vec4 pesos;
attribute float pesoNeve;
varying vec4 vPesos;
varying float vNeve;
varying vec3 vPonto;
varying vec3 vLado;`;

const COMUM = `precision highp sampler2DArray;
uniform sampler2DArray uCor;
uniform sampler2DArray uRelevo;
uniform float uEscala;
uniform float uVezes[5];
uniform float uForca[5];
uniform vec3 uTom[5];
uniform mat3 normalMatrix;
varying vec4 vPesos;
varying float vNeve;
varying vec3 vPonto;
varying vec3 vLado;
vec3 nDoChao;
float rugDoChao;

float acasoDoChao(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float manchas(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(acasoDoChao(i), acasoDoChao(i + vec3(1, 0, 0)), f.x), mix(acasoDoChao(i + vec3(0, 1, 0)), acasoDoChao(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(acasoDoChao(i + vec3(0, 0, 1)), acasoDoChao(i + vec3(1, 0, 1)), f.x), mix(acasoDoChao(i + vec3(0, 1, 1)), acasoDoChao(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

// Uma camada num plano. De perto vale a repetição normal; de longe, uma maior, para o padrão não aparecer.
void plano(float camada, vec2 uv, vec2 dx, vec2 dy, float longe, out vec4 cor, out vec3 relevo) {
	cor = vec4(0.0);
	relevo = vec3(0.0);
	if (longe < 0.999) {
		cor += textureGrad(uCor, vec3(uv, camada), dx, dy) * (1.0 - longe);
		relevo += textureGrad(uRelevo, vec3(uv, camada), dx, dy).rgb * (1.0 - longe);
	}
	if (longe > 0.001) {
		const mat2 GIRO = mat2(0.80, 0.60, -0.60, 0.80);
		vec2 maior = GIRO * uv * 0.27 + 0.37;
		cor += textureGrad(uCor, vec3(maior, camada), GIRO * dx * 0.27, GIRO * dy * 0.27) * longe;
		vec3 r = textureGrad(uRelevo, vec3(maior, camada), GIRO * dx * 0.27, GIRO * dy * 0.27).rgb;
		r.xy = transpose(GIRO) * (r.xy - 0.5) + 0.5;
		relevo += r * longe;
	}
}

// Projetada pelos três eixos: nada estica em barranco, parede ou do outro lado do planeta.
void amostrar(int i, vec3 p, vec3 dx, vec3 dy, vec3 n, vec3 eixos, float longe, out vec4 cor, out vec3 desvio, out float rug) {
	float camada = float(i), vezes = uVezes[i] / uEscala;
	p *= vezes; dx *= vezes; dy *= vezes;
	cor = vec4(0.0); desvio = vec3(0.0); rug = 0.0;
	vec4 c; vec3 r;
	if (eixos.y > 0.001) {
		plano(camada, vec2(p.x, -p.z), vec2(dx.x, -dx.z), vec2(dy.x, -dy.z), longe, c, r);
		vec2 t = r.xy * 2.0 - 1.0;
		cor += c * eixos.y; rug += r.z * eixos.y; desvio += vec3(t.x, 0.0, -t.y) * eixos.y;
	}
	if (eixos.x > 0.001) {
		float s = n.x < 0.0 ? -1.0 : 1.0;
		plano(camada, vec2(-p.z * s, p.y), vec2(-dx.z * s, dx.y), vec2(-dy.z * s, dy.y), longe, c, r);
		vec2 t = r.xy * 2.0 - 1.0;
		cor += c * eixos.x; rug += r.z * eixos.x; desvio += vec3(0.0, t.y, -t.x * s) * eixos.x;
	}
	if (eixos.z > 0.001) {
		float s = n.z < 0.0 ? -1.0 : 1.0;
		plano(camada, vec2(p.x * s, p.y), vec2(dx.x * s, dx.y), vec2(dy.x * s, dy.y), longe, c, r);
		vec2 t = r.xy * 2.0 - 1.0;
		cor += c * eixos.z; rug += r.z * eixos.z; desvio += vec3(t.x * s, t.y, 0.0) * eixos.z;
	}
}`;

const MISTURA = `{
	vec3 n = normalize(vLado);
	vec3 eixos = pow(abs(n), vec3(6.0));
	eixos /= eixos.x + eixos.y + eixos.z;
	eixos = max(eixos - 0.02, 0.0);
	eixos /= eixos.x + eixos.y + eixos.z;
	vec3 dx = dFdx(vPonto), dy = dFdy(vPonto);
	float distancia = length(vViewPosition);
	float longe = smoothstep(9.0, 42.0, distancia + (manchas(vPonto * 0.21) - 0.5) * 14.0) * 0.85;

	float peso[5] = float[5](vPesos.x, vPesos.y, vPesos.z, vPesos.w, vNeve);
	// falhas de terra no meio do gramado, para ele não ficar um tapete
	float falha = smoothstep(0.61, 0.8, manchas(vPonto * 0.23) * 0.75 + manchas(vPonto * 0.9) * 0.25) * 0.5;
	peso[1] += peso[0] * falha;
	peso[0] *= 1.0 - falha;

	vec4 cores[5];
	vec3 desvios[5];
	float rugs[5], alto[5];
	float maior = 0.0;
	for (int i = 0; i < 5; i++) {
		alto[i] = 0.0;
		if (peso[i] < 0.004) continue;
		amostrar(i, vPonto, dx, dy, n, eixos, longe, cores[i], desvios[i], rugs[i]);
		alto[i] = peso[i] + cores[i].a * 0.55 * min(peso[i] * 8.0, 1.0);
		maior = max(maior, alto[i]);
	}
	vec3 mistura = vec3(0.0), desvio = vec3(0.0);
	float rug = 0.0, total = 0.0;
	for (int i = 0; i < 5; i++) {
		float quanto = max(alto[i] - (maior - 0.22), 0.0);
		if (quanto <= 0.0 || peso[i] < 0.004) continue;
		mistura += cores[i].rgb * uTom[i] * quanto;
		desvio += desvios[i] * uForca[i] * quanto;
		rug += rugs[i] * quanto;
		total += quanto;
	}
	total = max(total, 0.0001);
	mistura /= total;
	// variação larga de claridade e de tom
	float largo = manchas(vPonto * 0.085 + 11.0), medio = manchas(vPonto * 0.31 + 3.0);
	mistura *= 0.8 + largo * 0.28 + medio * 0.14;
	mistura *= mix(vec3(1.0), vec3(1.13, 1.04, 0.84), smoothstep(0.45, 0.8, manchas(vPonto * 0.057 + 29.0)) * peso[0]);
	nDoChao = normalize(n + desvio / total * (1.0 - longe * 0.45));
	rugDoChao = clamp(rug / total, 0.3, 1.0);
	diffuseColor.rgb *= mistura;
}`;

const preparados = new WeakMap(); // material -> chave aplicada

/** Liga as camadas no material do terreno. Com textura própria em "Cor" ou cores lisas, não faz nada. */
export function vestirTerreno(malha) {
	if (malha.geometry?.type !== 'TerrenoGeometry' && malha.geometry?.type !== 'PlanetaGeometry') return false;
	const material = malha.material;
	const dados = { ...padroes('terreno'), ...malha.userData.terreno };
	const usar = !dados.lisas && !material.map;
	const chave = usar ? JSON.stringify([dados.escala, dados.imagens ?? {}]) : '';
	if ((preparados.get(material) ?? '') === chave) return false;
	preparados.set(material, chave);
	if (!usar) {
		material.onBeforeCompile = () => {};
		material.customProgramCacheKey = () => '';
	} else {
		const fotos = conjunto(dados.imagens);
		const uniformes = {
			uCor: { value: fotos.cor },
			uRelevo: { value: fotos.relevo },
			uEscala: { value: dados.escala },
			uVezes: { value: CAMADAS.map((c) => AJUSTES[c].vezes) },
			uForca: { value: CAMADAS.map((c) => AJUSTES[c].relevo) },
			uTom: { value: CAMADAS.map((c) => new THREE.Vector3(...(dados.imagens?.[c] ? [1, 1, 1] : AJUSTES[c].tom))) },
		};
		material.onBeforeCompile = (programa) => {
			Object.assign(programa.uniforms, uniformes);
			programa.vertexShader = programa.vertexShader
				.replace('#include <common>', `#include <common>\n${VERTICE}`)
				.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPesos = pesos;\nvNeve = pesoNeve;\nvPonto = position;\nvLado = normal;');
			programa.fragmentShader = programa.fragmentShader
				.replace('#include <common>', `#include <common>\n${COMUM}`)
				.replace('#include <color_fragment>', MISTURA)
				.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rugDoChao;')
				.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normalMatrix * nDoChao);');
		};
		material.customProgramCacheKey = () => 'camadas-foto';
	}
	material.dispose(); // descarta o programa antigo; sem isto as imagens novas não entram
	material.needsUpdate = true;
	return true;
}
