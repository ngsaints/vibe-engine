// Ícone da engine (o V em três dimensões, mesmo desenho de docs/marca/icone.svg), pintado aqui
// para não depender de programa de imagem. Serve o instalador, os atalhos e a aba do navegador.
import { deflateSync, crc32 } from 'node:zlib';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// Faces do V, de trás para a frente, numa área de 120 x 120. degrade: direção dentro da caixa da face.
const FACES = [
	{ partes: [[[38, 27], [52, 15], [74, 64], [60, 76]]], cores: ['#23247a'] },
	{ partes: [[[110, 27], [124, 15], [74, 96], [60, 108]]], cores: ['#46309f'] },
	{ partes: [[[10, 27], [24, 15], [52, 15], [38, 27]], [[82, 27], [96, 15], [124, 15], [110, 27]]], cores: ['#8fe6ff', '#5b7cf7'], degrade: [1, 0] },
	{ partes: [[[10, 27], [38, 27], [60, 76], [60, 108]]], cores: ['#5a6ff5', '#2c2f9e'], degrade: [1, 1] },
	{ partes: [[[110, 27], [82, 27], [60, 76], [60, 108]]], cores: ['#b79bff', '#6b4ce6'], degrade: [0, 1] },
].map(({ partes, cores, degrade }) => {
	const eixo = (e) => partes.flat().map((p) => p[e]);
	const x = Math.min(...eixo(0)), y = Math.min(...eixo(1));
	return { partes, cores: cores.map(rgb), degrade, caixa: [x, y, Math.max(...eixo(0)) - x, Math.max(...eixo(1)) - y] };
});

const FUNDO = [rgb('#1c2148'), rgb('#0c0e22')];
const misturar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function dentro(pontos, x, y) {
	let sim = false;
	for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
		const [ax, ay] = pontos[i], [bx, by] = pontos[j];
		if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) sim = !sim;
	}
	return sim;
}

/** Cor de um ponto numa grade de 160: quadrado escuro de cantos redondos, com o V por cima. */
function ponto(x, y) {
	const raio = 36, dx = Math.max(raio - x, x - (160 - raio), 0), dy = Math.max(raio - y, y - (160 - raio), 0);
	const fora = Math.hypot(dx, dy) - raio;
	if (fora > 0) return null;
	// posição dentro do desenho do V
	const px = x - 13, py = y - 20;
	for (let i = FACES.length - 1; i >= 0; i--) {
		const { partes, cores, degrade, caixa } = FACES[i];
		if (!partes.some((p) => dentro(p, px, py))) continue;
		if (!degrade) return cores[0];
		const t = (degrade[0] * ((px - caixa[0]) / caixa[2]) + degrade[1] * ((py - caixa[1]) / caixa[3])) / (degrade[0] + degrade[1]);
		return misturar(cores[0], cores[1], t);
	}
	const cor = misturar(FUNDO[0], FUNDO[1], (x + y) / 320);
	const naBorda = fora > -1.5 || Math.min(x, y, 160 - x, 160 - y) < 1.5; // filete claro na beirada
	return naBorda ? misturar(cor, [255, 255, 255], 0.12) : cor;
}

function png(lado) {
	const linhas = Buffer.alloc((lado * 4 + 1) * lado);
	for (let j = 0; j < lado; j++) {
		for (let i = 0; i < lado; i++) {
			const soma = [0, 0, 0];
			let cheios = 0;
			for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
				const cor = ponto(((i + (a + 0.5) / 4) * 160) / lado, ((j + (b + 0.5) / 4) * 160) / lado);
				if (!cor) continue;
				cheios++;
				cor.forEach((v, k) => (soma[k] += v));
			}
			linhas.set(cheios ? [...soma.map((v) => Math.round(v / cheios)), Math.round((cheios / 16) * 255)] : [0, 0, 0, 0], j * (lado * 4 + 1) + 1 + i * 4);
		}
	}
	const bloco = (tipo, dados) => {
		const corpo = Buffer.concat([Buffer.from(tipo), dados]);
		const antes = Buffer.alloc(4), depois = Buffer.alloc(4);
		antes.writeUInt32BE(dados.length);
		depois.writeUInt32BE(crc32(corpo));
		return Buffer.concat([antes, corpo, depois]);
	};
	const cabecalho = Buffer.alloc(13);
	cabecalho.writeUInt32BE(lado, 0);
	cabecalho.writeUInt32BE(lado, 4);
	cabecalho[8] = 8;
	cabecalho[9] = 6; // RGBA
	return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', cabecalho), bloco('IDAT', deflateSync(linhas)), bloco('IEND', Buffer.alloc(0))]);
}

/** O ícone como imagem PNG, no tamanho pedido. */
export const pngDoIcone = (lado) => png(lado);

/** Arquivo .ico do Windows com vários tamanhos. */
export function iconeDoEditor() {
	const tamanhos = [256, 64, 48, 32, 16];
	const imagens = tamanhos.map(png);
	const indice = Buffer.alloc(6 + 16 * tamanhos.length);
	indice.writeUInt16LE(1, 2);
	indice.writeUInt16LE(tamanhos.length, 4);
	let posicao = indice.length;
	tamanhos.forEach((lado, i) => {
		const e = 6 + 16 * i;
		indice[e] = indice[e + 1] = lado % 256; // 0 quer dizer 256
		indice.writeUInt16LE(1, e + 4);
		indice.writeUInt16LE(32, e + 6);
		indice.writeUInt32LE(imagens[i].length, e + 8);
		indice.writeUInt32LE(posicao, e + 12);
		posicao += imagens[i].length;
	});
	return Buffer.concat([indice, ...imagens]);
}
