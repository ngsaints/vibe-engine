// Céu de estrelas para "Espaço" e "Noite": Via Láctea com faixas de poeira, nebulosas discretas e milhares de
// estrelas de brilhos e cores diferentes, numa imagem 360° de 4096 x 2048 sem emendas.
// Só a conta: sem three.js e sem a página, porque também roda num Worker (ceu-worker.js), que não tem o import map.

const limitar = (v, menor, maior) => Math.max(menor, Math.min(maior, v));
const misturar = (a, b, t) => (1 - t) * a + t * b;
function suave(v, menor, maior) {
	if (v <= menor) return 0;
	if (v >= maior) return 1;
	v = (v - menor) / (maior - menor);
	return v * v * (3 - 2 * v);
}
/** O pouco de THREE.Vector3 que o céu usa, com as mesmas contas. */
class Vetor {
	constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
	set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
	copy(v) { return this.set(v.x, v.y, v.z); }
	dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
	multiplyScalar(s) { return this.set(this.x * s, this.y * s, this.z * s); }
	addScaledVector(v, s) { return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s); }
	normalize() { return this.multiplyScalar(1 / (Math.sqrt(this.dot(this)) || 1)); }
	projectOnPlane(n) { return this.addScaledVector(n, -n.dot(this) / n.dot(n)); }
	crossVectors(a, b) { return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
}

const LARGURA = 4096, ALTURA = 2048, MENOR_X = 1024, MENOR_Y = 512;

const acaso = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
// Pontos vizinhos caem quase sempre na mesma célula do ruído: guardar os oito cantos dela corta o tempo pela metade.
const CASAS = 1 << 15;
const chaves = new Int32Array(CASAS * 3).fill(0x7fffffff), cantos = new Float64Array(CASAS * 8);
function ruido(x, y, z) {
	const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
	let u = x - i, v = y - j, w = z - k;
	u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
	const casa = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & (CASAS - 1);
	const c = casa * 8, q = casa * 3;
	if (chaves[q] !== i || chaves[q + 1] !== j || chaves[q + 2] !== k) {
		chaves[q] = i; chaves[q + 1] = j; chaves[q + 2] = k;
		for (let n = 0; n < 8; n++) cantos[c + n] = acaso(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2));
	}
	const m = misturar;
	return m(
		m(m(cantos[c], cantos[c + 1], u), m(cantos[c + 2], cantos[c + 3], u), v),
		m(m(cantos[c + 4], cantos[c + 5], u), m(cantos[c + 6], cantos[c + 7], u), v), w);
}
function nuvem(x, y, z, camadas = 5) {
	let soma = 0, peso = 0.5;
	for (let o = 0; o < camadas; o++) {
		soma += ruido(x, y, z) * peso;
		x = x * 2.07 + 11.3; y = y * 2.07 + 5.1; z = z * 2.07 + 8.7;
		peso *= 0.52;
	}
	return soma;
}

const galaxia = new Vetor(0.38, 0.78, -0.5).normalize(); // eixo da Via Láctea
const miolo = new Vetor(0.82, -0.1, 0.46).projectOnPlane(galaxia).normalize(); // lado mais brilhante
const NEBULOSAS = [
	{ onde: new Vetor(-0.35, 0.35, -0.87).normalize(), cor: [104, 48, 76], aberta: 0.5 },
	{ onde: new Vetor(-0.85, 0.1, 0.5).normalize(), cor: [30, 82, 118], aberta: 0.42 },
	{ onde: new Vetor(0.25, 0.72, 0.65).normalize(), cor: [70, 52, 124], aberta: 0.34 },
];

/** Brilho difuso (galáxia e nebulosas) numa direção; soma em "cor". */
function difuso(d, cor, forca, comNebulosas) {
	const fora = Math.asin(limitar(d.dot(galaxia), -1, 1));
	const faixa = Math.exp(-((fora / 0.23) ** 2));
	if (faixa > 0.01) {
		const centro = Math.exp(-((Math.acos(limitar(d.dot(miolo), -1, 1)) / 0.85) ** 2));
		const massa = nuvem(d.x * 6 + 2, d.y * 6, d.z * 6);
		const poeira = suave(nuvem(d.x * 11 + 9, d.y * 11 + 4, d.z * 11), 0.46, 0.66) * Math.exp(-(((fora + (massa - 0.5) * 0.16) / 0.085) ** 2));
		const luz = faixa * (0.1 + massa * massa * 1.9) * (0.42 + centro * 0.9) * (1 - poeira * 0.88) * forca;
		cor[0] += (58 + centro * 66) * luz; cor[1] += (66 + centro * 40) * luz; cor[2] += (94 + centro * 6) * luz;
	}
	for (const n of comNebulosas ? NEBULOSAS : []) {
		const perto = Math.exp(-((Math.acos(limitar(d.dot(n.onde), -1, 1)) / n.aberta) ** 2));
		if (perto < 0.02) continue;
		const torce = nuvem(d.x * 3 + n.cor[0], d.y * 3, d.z * 3, 3) * 2.4;
		const fios = Math.pow(nuvem(d.x * 7 + torce, d.y * 7 - torce, d.z * 7 + n.cor[2]), 3.2) * perto * 2.6 * forca;
		for (let c = 0; c < 3; c++) cor[c] += n.cor[c] * fios;
	}
}

const CORES = [[168, 192, 255], [210, 224, 255], [255, 255, 255], [255, 255, 255], [255, 238, 210], [255, 206, 160]];

/**
 * vazio = o espaço (estrelas em volta toda); senão, uma noite com horizonte e chão.
 * novaTela(largura, altura) devolve um canvas da página ou um OffscreenCanvas.
 */
export function pintarCeu({ vazio, alto, horizonte, chao }, novaTela) {
	const pequena = novaTela(MENOR_X + 2, MENOR_Y); // uma coluna repetida de cada lado, para ampliar sem emenda
	const gp = pequena.getContext('2d');
	const imagem = gp.createImageData(pequena.width, MENOR_Y);
	const tom = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
	const deCima = tom(alto), doMeio = tom(horizonte), deBaixo = tom(chao);
	const d = new Vetor(), cor = [0, 0, 0];
	for (let y = 0; y < MENOR_Y; y++) {
		const elevacao = (0.5 - (y + 0.5) / MENOR_Y) * Math.PI;
		for (let x = 0; x < MENOR_X; x++) {
			const volta = ((x + 0.5) / MENOR_X - 0.5) * 2 * Math.PI;
			d.set(Math.cos(elevacao) * Math.cos(volta), Math.sin(elevacao), Math.cos(elevacao) * Math.sin(volta));
			if (vazio) { cor[0] = 2; cor[1] = 3; cor[2] = 8; }
			else {
				const sobe = Math.max(d.y, 0), desce = suave(-d.y, 0, 0.24);
				for (let c = 0; c < 3; c++) cor[c] = misturar(misturar(doMeio[c], deCima[c], Math.pow(sobe, 0.55)), deBaixo[c], desce);
			}
			// da Terra, à noite, se vê a Via Láctea; nebulosas coloridas só no espaço
			if (vazio || d.y > 0.02) difuso(d, cor, vazio ? 1 : 0.55 * suave(d.y, 0.02, 0.4), vazio);
			const grao = acaso(x, y, 3) - 0.5; // quebra os degraus de cor no escuro
			const n = (y * pequena.width + x + 1) * 4;
			imagem.data.set([cor[0] + grao, cor[1] + grao, cor[2] + grao, 255], n);
		}
		const linha = y * pequena.width * 4;
		imagem.data.copyWithin(linha, linha + MENOR_X * 4, linha + MENOR_X * 4 + 4);
		imagem.data.copyWithin(linha + (MENOR_X + 1) * 4, linha + 4, linha + 8);
	}
	gp.putImageData(imagem, 0, 0);

	const tela = novaTela(LARGURA, ALTURA);
	const g = tela.getContext('2d', { willReadFrequently: true });
	const vezes = LARGURA / MENOR_X;
	g.drawImage(pequena, -vezes, 0, pequena.width * vezes, ALTURA);
	const grande = g.getImageData(0, 0, LARGURA, ALTURA), p = grande.data;

	let s = 90001;
	const sorte = () => (s = (s * 16807) % 2147483647) / 2147483647;
	/** Um ponto de luz em (x, y); alargado perto dos polos, para continuar redondo no céu. */
	function ponto(x, y, brilho, raio, tinta, largura) {
		const rx = Math.ceil(raio * 2 * largura), ry = Math.ceil(raio * 2);
		for (let j = -ry; j <= ry; j++) {
			const py = Math.round(y) + j;
			if (py < 0 || py >= ALTURA) continue;
			for (let i = -rx; i <= rx; i++) {
				const px = Math.round(x) + i;
				const quanto = Math.exp(-(((px - x) / (raio * largura)) ** 2 + ((py - y) / raio) ** 2)) * brilho;
				if (quanto < 0.012) continue;
				const n = (py * LARGURA + ((px % LARGURA) + LARGURA) % LARGURA) * 4;
				for (let c = 0; c < 3; c++) p[n + c] = Math.min(p[n + c] + tinta[c] * quanto, 255);
			}
		}
	}
	function estrela(direcao, forca, raio) {
		const elevacao = Math.asin(limitar(direcao.y, -1, 1));
		const some = vazio ? 1 : suave(direcao.y, 0.03, 0.3);
		if (some <= 0) return;
		const x = (Math.atan2(direcao.z, direcao.x) / (2 * Math.PI) + 0.5) * LARGURA, y = (0.5 - elevacao / Math.PI) * ALTURA;
		ponto(x, y, forca * some, raio, CORES[Math.floor(sorte() * CORES.length)], Math.min(1 / Math.max(Math.cos(elevacao), 0.12), 8));
	}
	const qualquer = () => { const y = sorte() * 2 - 1, a = sorte() * Math.PI * 2, r = Math.sqrt(1 - y * y); return d.set(r * Math.cos(a), y, r * Math.sin(a)); };
	for (let i = 0; i < (vazio ? 26000 : 6000); i++) { const r = sorte(); estrela(qualquer(), 0.1 + Math.pow(r, 5) * 0.95, 0.62 + Math.pow(r, 14) * 0.75); }
	// a galáxia é feita de incontáveis estrelas fracas
	const lado = new Vetor().crossVectors(galaxia, miolo);
	for (let i = 0; i < (vazio ? 30000 : 4000); i++) {
		const a = sorte() * Math.PI * 2, fora = (sorte() + sorte() + sorte() - 1.5) * 0.24;
		d.copy(miolo).multiplyScalar(Math.cos(a)).addScaledVector(lado, Math.sin(a)).multiplyScalar(Math.cos(fora)).addScaledVector(galaxia, Math.sin(fora));
		estrela(d, 0.07 + Math.pow(sorte(), 4) * 0.4, 0.55);
	}
	// poucas estrelas grandes, com um halo
	for (let i = 0; i < (vazio ? 60 : 24); i++) {
		qualquer();
		const semente = s;
		estrela(d, 1, 1.25 + sorte() * 0.6);
		s = semente;
		estrela(d, 0.11, 5);
	}
	g.putImageData(grande, 0, 0);
	return tela;
}
