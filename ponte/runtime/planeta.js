// Planeta: uma bola com relevo em que se anda em volta (como em Super Mario Galaxy).
// Se a cena tem um planeta, a gravidade, o controle pronto e a câmera passam a valer em volta dele.
// Com mais de um, vale o de superfície mais próxima.
import * as THREE from 'three';
import { MATERIAIS } from './terreno.js';

export const RELEVOS_DE_PLANETA = ['liso', 'colinas', 'montanhas', 'crateras'];
const NIVEL = 6; // subdivisões da bola: 40.962 pontos
const CIMA = new THREE.Vector3(0, 1, 0);

const COR = ['#6fa653', '#8a6a47', '#8b8d92', '#d9c58b', '#f2f5fb'].map((c) => new THREE.Color(c)); // grama, terra, pedra, areia, neve

const paraTexto = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const deTexto = (texto) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));

// ---------- a bola (icosfera) ----------

const bolas = new Map();

/** Pontos distribuídos por igual, vizinhos de cada um e a versão para desenhar (com a emenda da textura). */
function bola(nivel) {
	if (bolas.has(nivel)) return bolas.get(nivel);
	const t = (1 + Math.sqrt(5)) / 2;
	const pontos = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
		.map((p) => new THREE.Vector3(...p).normalize());
	let faces = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
	for (let n = 0; n < nivel; n++) {
		const meios = new Map(), novas = [];
		const meio = (a, b) => {
			const chave = a < b ? a * 1e6 + b : b * 1e6 + a;
			if (!meios.has(chave)) meios.set(chave, pontos.push(pontos[a].clone().add(pontos[b]).normalize()) - 1);
			return meios.get(chave);
		};
		for (let i = 0; i < faces.length; i += 3) {
			const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]];
			const ab = meio(a, b), bc = meio(b, c), ca = meio(c, a);
			novas.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
		}
		faces = novas;
	}
	const vizinhos = pontos.map(() => new Set());
	for (let i = 0; i < faces.length; i += 3) for (let k = 0; k < 3; k++) { vizinhos[faces[i + k]].add(faces[i + ((k + 1) % 3)]); vizinhos[faces[i + k]].add(faces[i + ((k + 2) % 3)]); }

	// Mapa equiretangular (o mesmo das texturas de planeta). Onde a imagem emenda, o ponto é repetido.
	const origem = pontos.map((_, i) => i);
	const uv = pontos.map((p) => [Math.atan2(p.x, p.z) / (Math.PI * 2) + 0.5, Math.asin(THREE.MathUtils.clamp(p.y, -1, 1)) / Math.PI + 0.5]);
	const repetidos = new Map(), desenho = faces.slice();
	for (let i = 0; i < desenho.length; i += 3) {
		const us = [0, 1, 2].map((k) => uv[faces[i + k]][0]);
		if (Math.max(...us) - Math.min(...us) <= 0.5) continue;
		for (let k = 0; k < 3; k++) {
			const n = faces[i + k];
			if (us[k] >= 0.5) continue;
			if (!repetidos.has(n)) { repetidos.set(n, origem.push(n) - 1); uv.push([uv[n][0] + 1, uv[n][1]]); }
			desenho[i + k] = repetidos.get(n);
		}
	}
	const resultado = { pontos, faces, vizinhos: vizinhos.map((v) => [...v]), origem, uv: uv.flat(), desenho };
	bolas.set(nivel, resultado);
	return resultado;
}

// ---------- geometria ----------

export class PlanetaGeometry extends THREE.BufferGeometry {
	/** dados: { raio, nivel, alturas: Float32Array, pintura: Uint8Array } */
	constructor(dados) {
		super();
		this.type = 'PlanetaGeometry';
		this.dados = dados;
		const b = bola(dados.nivel), n = b.origem.length;
		this.setIndex(b.desenho);
		this.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
		this.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
		this.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
		this.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
		this.setAttribute('pesos', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
		this.setAttribute('pesoNeve', new THREE.BufferAttribute(new Float32Array(n), 1));
		this.atualizar();
	}

	atualizar() {
		const { raio, alturas, pintura } = this.dados;
		const { pontos, faces, origem } = bola(this.dados.nivel);
		const lugares = pontos.map((p, i) => p.clone().multiplyScalar(raio + alturas[i]));
		const normais = pontos.map(() => new THREE.Vector3());
		const u = new THREE.Vector3(), v = new THREE.Vector3();
		for (let i = 0; i < faces.length; i += 3) {
			const a = lugares[faces[i]];
			u.subVectors(lugares[faces[i + 1]], a);
			v.subVectors(lugares[faces[i + 2]], a);
			u.cross(v);
			for (let k = 0; k < 3; k++) normais[faces[i + k]].add(u);
		}
		const neve = Math.max(2.2, raio * 0.16);
		const pesos = pontos.map((p, i) => {
			normais[i].normalize();
			const peso = [0, 0, 0, 0, 0];
			if (pintura[i]) { peso[pintura[i] - 1] = 1; return peso; }
			// Automático: areia nas baixadas, pedra nas encostas, neve no alto.
			const h = alturas[i];
			peso[0] = 1;
			const juntar = (indice, quanto) => { for (let k = 0; k < 5; k++) peso[k] *= 1 - quanto; peso[indice] += quanto; };
			if (h < -0.2) juntar(3, Math.min((-0.2 - h) * 2.5, 1));
			juntar(2, THREE.MathUtils.smoothstep(1 - normais[i].dot(p), 0.12, 0.3));
			juntar(4, THREE.MathUtils.smoothstep(h, neve, neve + 1.2));
			return peso;
		});
		const { position, normal, color, pesos: atributo, pesoNeve } = this.attributes;
		const c = new THREE.Color();
		origem.forEach((i, n) => {
			position.setXYZ(n, lugares[i].x, lugares[i].y, lugares[i].z);
			normal.setXYZ(n, normais[i].x, normais[i].y, normais[i].z);
			const peso = pesos[i];
			atributo.setXYZW(n, peso[0], peso[1], peso[2], peso[3]);
			pesoNeve.setX(n, peso[4]);
			c.setRGB(0, 0, 0);
			for (let k = 0; k < 5; k++) { c.r += COR[k].r * peso[k]; c.g += COR[k].g * peso[k]; c.b += COR[k].b * peso[k]; }
			color.setXYZ(n, c.r, c.g, c.b);
		});
		for (const a of [position, normal, color, atributo, pesoNeve]) a.needsUpdate = true;
		this.computeBoundingBox();
		this.computeBoundingSphere();
	}

	clone() {
		return new PlanetaGeometry({ ...this.dados, alturas: this.dados.alturas.slice(), pintura: this.dados.pintura.slice() });
	}

	toJSON() {
		const { raio, nivel, alturas, pintura } = this.dados;
		const centimetros = Int16Array.from(alturas, (h) => THREE.MathUtils.clamp(Math.round(h * 100), -32768, 32767));
		return { uuid: this.uuid, type: 'PlanetaGeometry', name: this.name, raio, nivel, alturas: paraTexto(new Uint8Array(centimetros.buffer)), pintura: paraTexto(pintura) };
	}

	static fromJSON(d) {
		const centimetros = new Int16Array(deTexto(d.alturas).buffer);
		return new PlanetaGeometry({ raio: d.raio, nivel: d.nivel, alturas: Float32Array.from(centimetros, (v) => v / 100), pintura: deTexto(d.pintura) });
	}
}

THREE.ObjectLoader.registerGeometry('PlanetaGeometry', PlanetaGeometry);

export const ehPlaneta = (o) => o?.geometry?.type === 'PlanetaGeometry';

export function novoPlaneta(raio) {
	const n = bola(NIVEL).pontos.length;
	return { raio, nivel: NIVEL, alturas: new Float32Array(n), pintura: new Uint8Array(n) };
}

// ---------- relevo e pincel ----------

function ruido(x, y, z, semente) {
	const valor = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 191.3 + semente * 74.7) * 43758.5453; return s - Math.floor(s); };
	const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
	const [sx, sy, sz] = [x - i, y - j, z - k].map((f) => f * f * (3 - 2 * f));
	const L = THREE.MathUtils.lerp;
	const plano = (q) => L(L(valor(i, j, q), valor(i + 1, j, q), sx), L(valor(i, j + 1, q), valor(i + 1, j + 1, q), sx), sy);
	return L(plano(k), plano(k + 1), sz);
}

/** topoPlano: metros sem relevo em volta do alto do planeta, onde o personagem começa. */
export function gerarPlaneta(dados, tipo, { semente = 1, altura, topoPlano = 3 } = {}) {
	const { raio, alturas, pintura, nivel } = dados;
	const { pontos } = bola(nivel);
	const amplitude = altura ?? { liso: 0, colinas: Math.min(1.8, raio * 0.14), montanhas: Math.min(5, raio * 0.35), crateras: Math.min(1, raio * 0.08) }[tipo];
	let s = semente * 7919 + 13;
	const sorte = () => (s = (s * 16807) % 2147483647) / 2147483647;
	const crateras = tipo !== 'crateras' ? [] : Array.from({ length: Math.round(THREE.MathUtils.clamp(raio * 2.5, 12, 90)) }, () => {
		const y = sorte() * 2 - 1, a = sorte() * Math.PI * 2, r = Math.sqrt(1 - y * y);
		return { centro: new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)), raio: 0.6 + sorte() * sorte() * raio * 0.22 };
	});
	pintura.fill(tipo === 'crateras' ? MATERIAIS.indexOf('pedra') : 0);
	pontos.forEach((p, n) => {
		let h = 0, peso = 1, total = 0;
		for (let o = 0, f = raio / 7; o < 4; o++, f *= 2.1, peso *= 0.5) { h += ruido(p.x * f, p.y * f, p.z * f, semente + o) * peso; total += peso; }
		h /= total;
		h = tipo === 'montanhas' ? Math.pow(h, 2.4) * 2.4 - 0.2 : (h - 0.5) * 2;
		h *= amplitude;
		for (const c of crateras) {
			const d = (Math.acos(THREE.MathUtils.clamp(p.dot(c.centro), -1, 1)) * raio) / c.raio;
			if (d > 1.5) continue;
			if (d < 1) h -= (1 - d * d) * c.raio * 0.28;
			h += Math.exp(-(((d - 1) / 0.18) ** 2)) * c.raio * 0.09;
		}
		const distancia = Math.acos(THREE.MathUtils.clamp(p.y, -1, 1)) * raio;
		alturas[n] = tipo === 'liso' ? 0 : h * (topoPlano > 0 ? THREE.MathUtils.smoothstep(distancia, topoPlano, topoPlano * 2.2) : 1);
	});
}

export const PINCEIS_DE_PLANETA = ['subir', 'descer', 'suavizar', 'aplanar', 'pintar'];

/** ponto: Vector3 no espaço do planeta (centro = 0, 0, 0). */
export function pincelarPlaneta(dados, { acao, ponto, raio = 3, intensidade = 1, altura = 0, material = 'grama' }) {
	if (!PINCEIS_DE_PLANETA.includes(acao)) throw new Error(`No planeta o pincel faz: ${PINCEIS_DE_PLANETA.join(', ')}.`);
	const { alturas, pintura, nivel } = dados;
	const { pontos, vizinhos } = bola(nivel);
	const original = acao === 'suavizar' ? alturas.slice() : null;
	const p = new THREE.Vector3();
	for (let n = 0; n < pontos.length; n++) {
		const d = p.copy(pontos[n]).multiplyScalar(dados.raio + alturas[n]).distanceTo(ponto) / raio;
		if (d >= 1) continue;
		const peso = (1 - d * d) ** 2;
		if (acao === 'subir') alturas[n] += intensidade * peso;
		else if (acao === 'descer') alturas[n] = Math.max(alturas[n] - intensidade * peso, -dados.raio * 0.6);
		else if (acao === 'aplanar') alturas[n] += (altura - alturas[n]) * Math.min(1, intensidade * peso * 2);
		else if (acao === 'suavizar') {
			let soma = original[n];
			for (const v of vizinhos[n]) soma += original[v];
			alturas[n] += (soma / (vizinhos[n].length + 1) - original[n]) * Math.min(1, intensidade * peso);
		} else if (peso > 0.12) pintura[n] = MATERIAIS.indexOf(material);
	}
}

/** Cava o leito de uma poça pintada: dir = direção unitária; nivel, raio e fundura em metros. */
export function cavarPlaneta(dados, dir, raio, nivel, fundura) {
	const { alturas, pintura } = dados;
	const { pontos } = bola(dados.nivel);
	const alcance = raio * 1.15;
	for (let n = 0; n < pontos.length; n++) {
		const d = (Math.acos(THREE.MathUtils.clamp(pontos[n].dot(dir), -1, 1)) * dados.raio) / alcance;
		if (d >= 1) continue;
		const alvo = nivel - fundura * (1 - THREE.MathUtils.smoothstep(d, 0.35, 0.95)) + 0.2 * THREE.MathUtils.smoothstep(d, 0.82, 1);
		if (alturas[n] > alvo) alturas[n] = Math.max(alvo, -dados.raio * 0.6);
		if (d < 0.8 && alturas[n] < nivel && !pintura[n]) pintura[n] = MATERIAIS.indexOf('areia');
	}
}

// ---------- estar em volta de um planeta ----------

export const temPlaneta = (cena) => cena.children.some(ehPlaneta);

const centro = new THREE.Vector3();

/** O planeta que puxa quem está em "posicao": o de superfície mais próxima. */
export function planetaDe(cena, posicao) {
	let melhor = null, menor = Infinity;
	for (const o of cena.children) {
		if (!ehPlaneta(o)) continue;
		const d = o.getWorldPosition(centro).distanceTo(posicao) - o.geometry.dados.raio * o.scale.x;
		if (d < menor) { menor = d; melhor = o; }
	}
	return melhor;
}

/** Para onde é "para cima" naquele lugar. */
export function cimaEm(planeta, posicao, destino = new THREE.Vector3()) {
	planeta.getWorldPosition(centro);
	destino.subVectors(posicao, centro);
	return destino.lengthSq() < 1e-8 ? destino.copy(CIMA) : destino.normalize();
}

/** Direção horizontal naquele lugar, a mais próxima de "desejada" (padrão: para o fundo da cena). */
export function tangente(cima, desejada = new THREE.Vector3(0, 0, -1)) {
	const t = desejada.clone().addScaledVector(cima, -desejada.dot(cima));
	if (t.lengthSq() < 1e-6) t.set(1, 0, 0).addScaledVector(cima, -cima.x);
	return t.normalize();
}

const raio = new THREE.Raycaster();

// A superfície é uma estrela em volta do centro: cada ponto da bola fica na própria direção. Em vez de testar os
// milhares de triângulos (a câmera pergunta isto a cada quadro), acha o ponto mais próximo da direção, andando de
// vizinho em vizinho a partir do último achado, e testa só os triângulos dele.
const facesDe = new WeakMap(); // bola -> para cada ponto, o começo de cada face que o usa
const ultimoPonto = new WeakMap(); // geometria -> ponto onde a última busca terminou
const a_ = new THREE.Vector3(), b_ = new THREE.Vector3(), c_ = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), h_ = new THREE.Vector3(), q_ = new THREE.Vector3();

/** Distância do centro até a superfície, na direção (unitária, no espaço do planeta); null se não achar. */
function raioNaDirecao(geometria, direcao) {
	const { raio: base, alturas, nivel } = geometria.dados;
	const { pontos, faces, vizinhos } = bola(nivel);
	if (!facesDe.has(pontos)) {
		const lista = pontos.map(() => []);
		for (let i = 0; i < faces.length; i += 3) for (let k = 0; k < 3; k++) lista[faces[i + k]].push(i);
		facesDe.set(pontos, lista);
	}
	let ponto = ultimoPonto.get(geometria) ?? 0, melhor = pontos[ponto].dot(direcao);
	for (let passos = 0; passos < 400; passos++) {
		let proximo = -1;
		for (const v of vizinhos[ponto]) { const d = pontos[v].dot(direcao); if (d > melhor) { melhor = d; proximo = v; } }
		if (proximo < 0) break;
		ponto = proximo;
	}
	ultimoPonto.set(geometria, ponto);
	const lugar = (i, destino) => destino.copy(pontos[i]).multiplyScalar(base + alturas[i]);
	for (const i of facesDe.get(pontos)[ponto]) {
		lugar(faces[i], a_); lugar(faces[i + 1], b_); lugar(faces[i + 2], c_);
		e1.subVectors(b_, a_); e2.subVectors(c_, a_);
		h_.crossVectors(direcao, e2);
		const det = e1.dot(h_);
		if (Math.abs(det) < 1e-12) continue;
		const f = 1 / det;
		const u = -f * a_.dot(h_);
		if (u < -1e-6 || u > 1 + 1e-6) continue;
		q_.crossVectors(a_.clone().negate(), e1);
		const v = f * direcao.dot(q_);
		if (v < -1e-6 || u + v > 1 + 1e-6) continue;
		const t = f * e2.dot(q_);
		if (t > 0) return t;
	}
	return null;
}

/** Ponto da superfície na direção "cima", a partir do centro do planeta. */
export function superficie(planeta, cima) {
	planeta.updateWorldMatrix(true, false);
	const meio = planeta.getWorldPosition(new THREE.Vector3());
	const escala = planeta.scale.x;
	cima = cima.clone().normalize();
	const local = cima.clone().transformDirection(planeta.matrixWorld.clone().invert());
	const t = raioNaDirecao(planeta.geometry, local);
	if (t !== null) return meio.addScaledVector(cima, t * escala);
	const alcance = planeta.geometry.dados.raio * escala * 3 + 50;
	raio.set(meio.clone().addScaledVector(cima, alcance), cima.clone().negate());
	return raio.intersectObject(planeta, false)[0]?.point ?? meio.addScaledVector(cima, planeta.geometry.dados.raio * escala);
}

/** latitude 90 = alto do planeta; longitude 0 = lado +Z. */
export function direcaoDe(latitude = 90, longitude = 0) {
	const a = THREE.MathUtils.degToRad(latitude), o = THREE.MathUtils.degToRad(longitude);
	return new THREE.Vector3(Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o));
}

/** Posição e rotação para o objeto ficar em pé no planeta, com a base no chão. Não altera o objeto. */
export function emPeNoPlaneta(objeto, planeta, cima, folga = 0) {
	const antes = objeto.quaternion.clone();
	const eixo = CIMA.clone().applyQuaternion(antes);
	const rotacao = new THREE.Quaternion().setFromUnitVectors(eixo, cima).multiply(antes);
	// Quanto a base fica abaixo da origem do objeto, medido com ele em pé.
	objeto.quaternion.identity();
	objeto.updateMatrixWorld(true);
	objeto.traverse((o) => { if (o.isSkinnedMesh) o.computeBoundingBox(); });
	const caixa = new THREE.Box3().setFromObject(objeto);
	const origem = objeto.getWorldPosition(new THREE.Vector3());
	const base = caixa.isEmpty() ? 0 : objeto.isSprite ? -objeto.scale.y / 2 : caixa.min.y - origem.y;
	objeto.quaternion.copy(antes);
	objeto.updateMatrixWorld(true);
	return { posicao: superficie(planeta, cima).addScaledVector(cima, folga - base), rotacao };
}
