// Camadas de textura do terreno (como as "layers" da Unity e da Unreal): cada vértice tem um peso por camada
// e o sombreador mistura as imagens. As texturas padrão são desenhadas aqui; objeto.userData.terreno troca por arquivos:
//   { escala: 4 (metros por repetição), imagens: { grama: 'arquivo.png' }, lisas: false }
import * as THREE from 'three';
import { urlDoAsset } from './caminhos.js';

export const CAMADAS = ['grama', 'terra', 'pedra', 'areia', 'neve'];
const LADO = 256;

// Ruído que se repete sem emenda: "celulas" divide o lado inteiro.
function ruido(x, y, celulas, semente) {
	const valor = (i, j) => { const s = Math.sin(((i + celulas) % celulas) * 127.1 + ((j + celulas) % celulas) * 311.7 + semente * 74.7) * 43758.5453; return s - Math.floor(s); };
	const u = (x / LADO) * celulas, v = (y / LADO) * celulas, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
	const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
	return THREE.MathUtils.lerp(THREE.MathUtils.lerp(valor(i, j), valor(i + 1, j), sx), THREE.MathUtils.lerp(valor(i, j + 1), valor(i + 1, j + 1), sx), sy);
}

const RECEITAS = {
	grama: { escuro: [62, 105, 40], claro: [138, 178, 76], fios: 2600, fio: ['rgba(176,214,104,0.55)', 'rgba(52,92,34,0.5)'] },
	terra: { escuro: [92, 66, 45], claro: [156, 119, 82], pedrinhas: 220, tom: ['rgba(186,160,128,0.7)', 'rgba(70,50,36,0.6)'] },
	pedra: { escuro: [92, 94, 100], claro: [172, 173, 178], pedrinhas: 90, tom: ['rgba(196,197,202,0.4)', 'rgba(60,62,70,0.45)'], rachas: 26 },
	areia: { escuro: [200, 172, 118], claro: [236, 216, 164], pedrinhas: 700, tom: ['rgba(255,240,200,0.55)', 'rgba(170,140,92,0.4)'], miudo: true },
	neve: { escuro: [214, 224, 240], claro: [250, 252, 255], pedrinhas: 260, tom: ['rgba(255,255,255,0.9)', 'rgba(188,204,232,0.5)'], miudo: true },
};

const desenhos = new Map();

export function desenhoDaCamada(nome) {
	if (desenhos.has(nome)) return desenhos.get(nome);
	const r = RECEITAS[nome], semente = CAMADAS.indexOf(nome) + 1;
	const tela = document.createElement('canvas');
	tela.width = tela.height = LADO;
	const g = tela.getContext('2d');
	const imagem = g.createImageData(LADO, LADO);
	for (let y = 0; y < LADO; y++) {
		for (let x = 0; x < LADO; x++) {
			const t = ruido(x, y, 6, semente) * 0.5 + ruido(x, y, 19, semente + 3) * 0.3 + ruido(x, y, 64, semente + 7) * 0.2;
			const k = THREE.MathUtils.clamp((t - 0.2) * 1.6, 0, 1);
			const n = (y * LADO + x) * 4;
			for (let c = 0; c < 3; c++) imagem.data[n + c] = r.escuro[c] + (r.claro[c] - r.escuro[c]) * k;
			imagem.data[n + 3] = 255;
		}
	}
	g.putImageData(imagem, 0, 0);
	let s = semente * 7919;
	const sorte = () => (s = (s * 16807) % 2147483647) / 2147483647;
	// Cada detalhe é repetido nas bordas para a imagem emendar.
	const repetir = (x, y, desenhar) => { for (const dx of [-LADO, 0, LADO]) for (const dy of [-LADO, 0, LADO]) desenhar(x + dx, y + dy); };
	for (let i = 0; i < (r.fios ?? 0); i++) {
		const x = sorte() * LADO, y = sorte() * LADO, dx = (sorte() - 0.5) * 5, dy = -(3 + sorte() * 7);
		g.strokeStyle = r.fio[i % 2];
		g.lineWidth = 1 + sorte();
		repetir(x, y, (a, b) => { g.beginPath(); g.moveTo(a, b); g.lineTo(a + dx, b + dy); g.stroke(); });
	}
	for (let i = 0; i < (r.pedrinhas ?? 0); i++) {
		const x = sorte() * LADO, y = sorte() * LADO, raio = r.miudo ? 0.5 + sorte() : 1 + sorte() * sorte() * 6, giro = sorte() * 3;
		g.fillStyle = r.tom[i % 2];
		repetir(x, y, (a, b) => { g.beginPath(); g.ellipse(a, b, raio, raio * 0.7, giro, 0, Math.PI * 2); g.fill(); });
	}
	for (let i = 0; i < (r.rachas ?? 0); i++) {
		const x = sorte() * LADO, y = sorte() * LADO, passos = [...Array(4)].map(() => [(sorte() - 0.5) * 30, (sorte() - 0.5) * 30]);
		g.strokeStyle = 'rgba(48,50,58,0.5)';
		g.lineWidth = 1.2;
		repetir(x, y, (a, b) => { g.beginPath(); g.moveTo(a, b); let px = a, py = b; for (const [dx, dy] of passos) g.lineTo((px += dx), (py += dy)); g.stroke(); });
	}
	desenhos.set(nome, tela);
	return tela;
}

const texturas = new Map();
function textura(nome, arquivo) {
	const chave = arquivo ?? nome;
	if (!texturas.has(chave)) {
		const t = arquivo ? new THREE.TextureLoader().load(urlDoAsset(arquivo), () => window.dispatchEvent(new Event('me-textura'))) : new THREE.CanvasTexture(desenhoDaCamada(nome));
		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		t.colorSpace = THREE.SRGBColorSpace;
		t.anisotropy = 8;
		texturas.set(chave, t);
	}
	return texturas.get(chave);
}

const preparados = new WeakMap(); // material -> chave aplicada

/** Liga as camadas no material do terreno. Com textura própria em "Cor" ou cores lisas, não faz nada. */
export function vestirTerreno(malha) {
	const redondo = malha.geometry?.type === 'PlanetaGeometry';
	if (!redondo && malha.geometry?.type !== 'TerrenoGeometry') return false;
	const material = malha.material;
	const dados = malha.userData.terreno ?? {};
	const usar = !dados.lisas && !material.map;
	const chave = usar ? JSON.stringify([dados.escala ?? 4, dados.imagens ?? {}]) : '';
	if ((preparados.get(material) ?? '') === chave) return false;
	preparados.set(material, chave);
	if (!usar) {
		material.onBeforeCompile = () => {};
		material.customProgramCacheKey = () => '';
	} else {
		const uniformes = { uEscala: { value: dados.escala ?? 4 } };
		CAMADAS.forEach((nome, i) => (uniformes['camada' + i] = { value: textura(nome, dados.imagens?.[nome]) }));
		// No terreno a imagem é projetada de cima. No planeta, pelos três eixos, para não esticar em lado nenhum.
		const amostra = redondo
			? `uniform float uEscala;
varying vec3 vPonto;
varying vec3 vLado;
vec3 amostra(sampler2D imagem, float vezes) {
	vec3 lado = pow(abs(normalize(vLado)), vec3(4.0));
	vec3 p = vPonto / uEscala * vezes;
	return (texture2D(imagem, p.zy).rgb * lado.x + texture2D(imagem, p.xz).rgb * lado.y + texture2D(imagem, p.xy).rgb * lado.z) / (lado.x + lado.y + lado.z);
}`
			: `uniform float uEscala;
varying vec2 vPlano;
vec3 amostra(sampler2D imagem, float vezes) {
	return texture2D(imagem, vPlano / uEscala * vezes).rgb;
}`;
		const passar = redondo ? 'vPonto = position;\nvLado = normal;' : 'vPlano = position.xz;';
		const variaveis = redondo ? 'varying vec3 vPonto;\nvarying vec3 vLado;' : 'varying vec2 vPlano;';
		material.onBeforeCompile = (programa) => {
			Object.assign(programa.uniforms, uniformes);
			programa.vertexShader = programa.vertexShader
				.replace('#include <common>', `#include <common>\nattribute vec4 pesos;\nattribute float pesoNeve;\nvarying vec4 vPesos;\nvarying float vNeve;\n${variaveis}`)
				.replace('#include <begin_vertex>', `#include <begin_vertex>\nvPesos = pesos;\nvNeve = pesoNeve;\n${passar}`);
			programa.fragmentShader = programa.fragmentShader
				.replace('#include <common>', `#include <common>\nvarying vec4 vPesos;\nvarying float vNeve;\nuniform sampler2D camada0;\nuniform sampler2D camada1;\nuniform sampler2D camada2;\nuniform sampler2D camada3;\nuniform sampler2D camada4;\n${amostra}`)
				.replace('#include <color_fragment>', `vec3 mistura = amostra(camada0, 1.0) * vPesos.x + amostra(camada1, 1.0) * vPesos.y
	+ amostra(camada2, 1.0) * vPesos.z + amostra(camada3, 1.0) * vPesos.w + amostra(camada4, 1.0) * vNeve;
mistura /= max(dot(vPesos, vec4(1.0)) + vNeve, 0.001);
// variação larga para disfarçar a repetição
mistura *= 0.86 + 0.8 * amostra(camada1, 0.093).r;
diffuseColor.rgb *= mistura;`);
		};
		material.customProgramCacheKey = () => (redondo ? 'planeta-camadas' : 'terreno-camadas');
	}
	material.dispose(); // descarta o programa antigo; sem isto as imagens novas não entram
	material.needsUpdate = true;
	return true;
}
