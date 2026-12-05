// Imagens das partículas, desenhadas na hora (nada para baixar). Brancas: a cor vem de cada partícula.
import * as THREE from 'three';

const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Ruído em camadas (nuvens), sempre igual para a mesma semente. */
function ruido(semente) {
	let s = semente;
	const grade = Float32Array.from({ length: 64 * 64 }, () => (s = (s * 16807) % 2147483647) / 2147483647);
	const em = (x, y) => grade[((y & 63) << 6) | (x & 63)];
	const liso = (x, y) => {
		const i = Math.floor(x), j = Math.floor(y), u = suave(0, 1, x - i), v = suave(0, 1, y - j);
		return (em(i, j) * (1 - u) + em(i + 1, j) * u) * (1 - v) + (em(i, j + 1) * (1 - u) + em(i + 1, j + 1) * u) * v;
	};
	return (x, y) => liso(x * 4, y * 4) * 0.55 + liso(x * 9 + 17, y * 9 + 5) * 0.3 + liso(x * 21 + 3, y * 21 + 29) * 0.15;
}

/** desenho(x, y, quadro) recebe posições de -1 a 1 e devolve [opacidade, claridade]. */
function pintar(lado, colunas, linhas, desenho) {
	const tela = document.createElement('canvas');
	tela.width = lado * colunas;
	tela.height = lado * linhas;
	const g = tela.getContext('2d');
	for (let q = 0; q < colunas * linhas; q++) {
		const imagem = g.createImageData(lado, lado);
		for (let j = 0; j < lado; j++) {
			for (let i = 0; i < lado; i++) {
				const [alfa, luz = 1] = desenho(((i + 0.5) / lado) * 2 - 1, 1 - ((j + 0.5) / lado) * 2, q);
				imagem.data.set([luz * 255, luz * 255, luz * 255, Math.min(1, Math.max(0, alfa)) * 255], (j * lado + i) * 4);
			}
		}
		g.putImageData(imagem, (q % colunas) * lado, Math.floor(q / colunas) * lado);
	}
	const textura = new THREE.CanvasTexture(tela);
	textura.userData = { colunas, linhas };
	return textura;
}

const nuvens = [ruido(11), ruido(4021), ruido(977), ruido(50321)];

const RECEITAS = {
	suave: () => pintar(64, 1, 1, (x, y) => { const r = Math.hypot(x, y); return [Math.exp(-r * r * 4.5) * (1 - suave(0.75, 1, r))]; }),
	floco: () => pintar(64, 1, 1, (x, y) => [1 - suave(0.35, 0.95, Math.hypot(x, y))]),
	chama: () => pintar(128, 2, 2, (x, y, q) => {
		const n = nuvens[q](x * 0.55 + 1, y * 0.55 + 1), r = Math.hypot(x * 1.08, y) + (0.5 - n) * 0.95;
		return [(1 - suave(0.18, 0.92, r)) * (0.55 + n * 0.75), 0.75 + n * 0.35 > 1 ? 1 : 0.75 + n * 0.35];
	}),
	fumaca: () => pintar(128, 2, 2, (x, y, q) => {
		const n = nuvens[q](x * 0.7 + 1, y * 0.7 + 1), r = Math.hypot(x, y) + (0.5 - n) * 0.8;
		return [(1 - suave(0.25, 0.9, r)) * suave(0.15, 0.75, n) * 1.25, Math.min(1, 0.7 + n * 0.35 + y * 0.12)];
	}),
	// risco: o lado comprido (x) acompanha o movimento
	gota: () => pintar(64, 1, 1, (x, y) => [Math.exp(-y * y * 11) * (1 - suave(0.45, 1, Math.abs(x)))]),
	estrela: () => pintar(96, 1, 1, (x, y) => {
		const r = Math.hypot(x, y), raios = Math.exp(-Math.abs(x) * 22) * (1 - suave(0.1, 1, Math.abs(y))) + Math.exp(-Math.abs(y) * 22) * (1 - suave(0.1, 1, Math.abs(x)));
		return [raios + Math.exp(-r * r * 30)];
	}),
	anel: () => pintar(128, 1, 1, (x, y) => { const d = Math.hypot(x, y) - 0.8; return [Math.exp(-d * d * (d < 0 ? 55 : 400))]; }),
	papel: () => pintar(32, 1, 1, (x, y) => [1 - suave(0.7, 0.82, Math.max(Math.abs(x), Math.abs(y) * 1.5)), y > 0 ? 1 : 0.82]),
};

const prontas = new Map();
export function texturaDeParticula(nome) {
	if (!prontas.has(nome)) prontas.set(nome, (RECEITAS[nome] ?? RECEITAS.suave)());
	return prontas.get(nome);
}
