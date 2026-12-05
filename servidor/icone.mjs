// Ícone do editor (cubo em perspectiva sobre o degradê do tema), desenhado aqui para não depender de programa de imagem.
import { deflateSync, crc32 } from 'node:zlib';

const FACES = [ // pontos numa grade de 256 e opacidade do branco
	[[[128, 54], [192, 91], [128, 128], [64, 91]], 1],
	[[[64, 91], [128, 128], [128, 202], [64, 165]], 0.78],
	[[[128, 128], [192, 91], [192, 165], [128, 202]], 0.56],
].map(([pontos, forca]) => {
	// Encolhe cada face em direção ao próprio meio: a fresta entre elas desenha as arestas.
	const meio = [0, 1].map((e) => pontos.reduce((s, p) => s + p[e], 0) / pontos.length);
	return [pontos.map((p) => p.map((v, e) => meio[e] + (v - meio[e]) * 0.93)), forca];
});

function dentro(pontos, x, y) {
	let sim = false;
	for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
		const [ax, ay] = pontos[i], [bx, by] = pontos[j];
		if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) sim = !sim;
	}
	return sim;
}

/** Cor e cobertura de um ponto: quadrado de cantos redondos, com o cubo por cima. */
function ponto(x, y) {
	const raio = 58, dx = Math.max(raio - x, x - (256 - raio), 0), dy = Math.max(raio - y, y - (256 - raio), 0);
	if (Math.hypot(dx, dy) > raio) return null;
	const t = (x + y) / 512;
	let cor = [76 + 47 * t, 99 - 7 * t, 240];
	const face = FACES.find(([pontos]) => dentro(pontos, x, y));
	if (face) cor = cor.map((v) => v + (255 - v) * face[1]);
	return cor;
}

function png(lado) {
	const linhas = Buffer.alloc((lado * 4 + 1) * lado);
	for (let j = 0; j < lado; j++) {
		for (let i = 0; i < lado; i++) {
			const soma = [0, 0, 0];
			let cheios = 0;
			for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
				const cor = ponto(((i + (a + 0.5) / 4) * 256) / lado, ((j + (b + 0.5) / 4) * 256) / lado);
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
