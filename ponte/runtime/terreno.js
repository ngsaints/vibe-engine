// Terreno: geometria própria (salva só as alturas, para o arquivo ficar pequeno) e as operações de escultura.
import * as THREE from 'three';

export const MATERIAIS = ['automatico', 'grama', 'terra', 'pedra', 'areia', 'neve'];
export const LADO_MAXIMO = 241; // vértices por lado ao criar e ampliar
const LADO_DETALHADO = 321; // limite do "mais detalhe"
const FURO = 6; // valor em "pintura": buraco no terreno (para encaixar cavernas e túneis)

const COR = {
	grama: new THREE.Color('#6fa653'), terra: new THREE.Color('#8a6a47'), pedra: new THREE.Color('#8b8d92'),
	areia: new THREE.Color('#d9c58b'), neve: new THREE.Color('#f2f5fb'),
};

const paraTexto = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const deTexto = (texto) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));

export class TerrenoGeometry extends THREE.BufferGeometry {
	/** dados: { largura, profundidade, nx, nz, alturas: Float32Array, pintura: Uint8Array } */
	constructor(dados) {
		super();
		this.type = 'TerrenoGeometry';
		this.dados = dados;
		const { nx, nz } = dados;
		const indices = [], uv = [];
		for (let j = 0; j < nz; j++) {
			for (let i = 0; i < nx; i++) {
				uv.push(i / (nx - 1), 1 - j / (nz - 1));
				if (i < nx - 1 && j < nz - 1) {
					const a = j * nx + i;
					indices.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
				}
			}
		}
		this.indicesCompletos = indices;
		this.furos = '';
		this.setIndex(indices);
		this.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nx * nz * 3), 3));
		this.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nx * nz * 3), 3));
		this.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
		this.setAttribute('pesos', new THREE.BufferAttribute(new Float32Array(nx * nz * 4), 4)); // grama, terra, pedra, areia
		this.setAttribute('pesoNeve', new THREE.BufferAttribute(new Float32Array(nx * nz), 1));
		this.atualizar();
	}

	atualizar() {
		const { largura, profundidade, nx, nz, alturas, pintura } = this.dados;
		const posicao = this.attributes.position, cor = this.attributes.color;
		for (let j = 0; j < nz; j++) {
			for (let i = 0; i < nx; i++) {
				const n = j * nx + i;
				posicao.setXYZ(n, (i / (nx - 1) - 0.5) * largura, alturas[n], (j / (nz - 1) - 0.5) * profundidade);
			}
		}
		posicao.needsUpdate = true;
		// Furos: tira os triângulos cujos três cantos foram furados (vale também para a colisão).
		const furados = [];
		for (let n = 0; n < pintura.length; n++) if (pintura[n] === FURO) furados.push(n);
		if (furados.join() !== this.furos) {
			this.furos = furados.join();
			const todos = this.indicesCompletos, ficam = [];
			for (let i = 0; i < todos.length; i += 3) {
				if (pintura[todos[i]] !== FURO || pintura[todos[i + 1]] !== FURO || pintura[todos[i + 2]] !== FURO) ficam.push(todos[i], todos[i + 1], todos[i + 2]);
			}
			this.setIndex(ficam);
		}
		this.computeVertexNormals();
		const normal = this.attributes.normal;
		const c = new THREE.Color();
		for (let n = 0; n < nx * nz; n++) {
			const peso = [0, 0, 0, 0, 0]; // grama, terra, pedra, areia, neve
			if (pintura[n] && pintura[n] !== FURO) peso[pintura[n] - 1] = 1;
			else {
				// Automático: areia nas baixadas, pedra nas encostas, neve no alto.
				const h = alturas[n];
				peso[0] = 1;
				const juntar = (indice, quanto) => { for (let k = 0; k < 5; k++) peso[k] *= 1 - quanto; peso[indice] += quanto; };
				if (h < -0.15) juntar(3, Math.min((-0.15 - h) * 2, 1));
				juntar(2, THREE.MathUtils.smoothstep(1 - normal.getY(n), 0.18, 0.38));
				juntar(4, THREE.MathUtils.smoothstep(h, 7, 9.5));
			}
			this.attributes.pesos.setXYZW(n, peso[0], peso[1], peso[2], peso[3]);
			this.attributes.pesoNeve.setX(n, peso[4]);
			c.setRGB(0, 0, 0);
			for (let k = 0; k < 5; k++) { const m = COR[MATERIAIS[k + 1]]; c.r += m.r * peso[k]; c.g += m.g * peso[k]; c.b += m.b * peso[k]; }
			cor.setXYZ(n, c.r, c.g, c.b);
		}
		cor.needsUpdate = true;
		this.attributes.pesos.needsUpdate = true;
		this.attributes.pesoNeve.needsUpdate = true;
		this.computeBoundingBox();
		this.computeBoundingSphere();
	}

	clone() {
		return new TerrenoGeometry(copiar(this.dados));
	}

	toJSON() {
		const { largura, profundidade, nx, nz, alturas, pintura } = this.dados;
		const centimetros = Int16Array.from(alturas, (h) => THREE.MathUtils.clamp(Math.round(h * 100), -32768, 32767));
		return { uuid: this.uuid, type: 'TerrenoGeometry', name: this.name, largura, profundidade, nx, nz, alturas: paraTexto(new Uint8Array(centimetros.buffer)), pintura: paraTexto(pintura) };
	}

	static fromJSON(d) {
		const centimetros = new Int16Array(deTexto(d.alturas).buffer);
		return new TerrenoGeometry({ largura: d.largura, profundidade: d.profundidade, nx: d.nx, nz: d.nz, alturas: Float32Array.from(centimetros, (v) => v / 100), pintura: deTexto(d.pintura) });
	}
}

THREE.ObjectLoader.registerGeometry('TerrenoGeometry', TerrenoGeometry);

export const copiar = (d) => ({ ...d, alturas: d.alturas.slice(), pintura: d.pintura.slice() });
export const ehTerreno = (o) => o?.geometry?.type === 'TerrenoGeometry';

export function novosDados(largura, profundidade) {
	// Células de 25 cm em terrenos de até 60 m; maiores ficam no limite de vértices.
	const lado = (metros) => Math.min(LADO_MAXIMO, Math.max(9, Math.round(metros / 0.25) + 1));
	const nx = lado(largura), nz = lado(profundidade);
	return { largura, profundidade, nx, nz, alturas: new Float32Array(nx * nz), pintura: new Uint8Array(nx * nz) };
}

// ---------- relevo automático ----------

function ruido(x, z, semente) {
	const valor = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + semente * 74.7) * 43758.5453; return s - Math.floor(s); };
	const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
	const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
	return THREE.MathUtils.lerp(THREE.MathUtils.lerp(valor(i, j), valor(i + 1, j), sx), THREE.MathUtils.lerp(valor(i, j + 1), valor(i + 1, j + 1), sx), sz);
}

export const RELEVOS = ['plano', 'colinas', 'montanhas', 'ilha'];

/** centroPlano: raio sem relevo no meio, para o personagem começar. */
export function gerarRelevo(dados, tipo, { semente = 1, altura, centroPlano = 4 } = {}) {
	const { nx, nz, largura, profundidade, alturas } = dados;
	const amplitude = altura ?? { plano: 0, colinas: 3, montanhas: 10, ilha: 4 }[tipo];
	for (let j = 0; j < nz; j++) {
		for (let i = 0; i < nx; i++) {
			const x = (i / (nx - 1) - 0.5) * largura, z = (j / (nz - 1) - 0.5) * profundidade;
			let h = 0, peso = 1, total = 0;
			for (let o = 0, f = 1 / 14; o < 4; o++, f *= 2.1, peso *= 0.5) { h += ruido(x * f, z * f, semente + o) * peso; total += peso; }
			h /= total;
			if (tipo === 'montanhas') h = Math.pow(h, 2.2) * 1.6;
			else if (tipo === 'ilha') h = h * 0.8 + 0.2 - Math.pow(Math.hypot(x / (largura / 2), z / (profundidade / 2)), 3) * 0.9;
			else h -= 0.35;
			const meio = centroPlano > 0 ? THREE.MathUtils.smoothstep(Math.hypot(x, z), centroPlano, centroPlano * 2.2) : 1;
			alturas[j * nx + i] = h * amplitude * meio;
		}
	}
}

// ---------- escultura ----------

export const ACOES_DE_PINCEL = ['subir', 'descer', 'suavizar', 'aplanar', 'pintar', 'furar', 'tapar'];

/** Dobra o detalhe (células pela metade), mantendo o relevo. */
export function refinar(dados) {
	const { nx, nz, alturas, pintura } = dados;
	const novoNx = nx * 2 - 1, novoNz = nz * 2 - 1;
	if (novoNx > LADO_DETALHADO || novoNz > LADO_DETALHADO) throw new Error('Este terreno já está no detalhe máximo para o tamanho dele.');
	const novo = { ...dados, nx: novoNx, nz: novoNz, alturas: new Float32Array(novoNx * novoNz), pintura: new Uint8Array(novoNx * novoNz) };
	for (let j = 0; j < novoNz; j++) {
		for (let i = 0; i < novoNx; i++) {
			const a = i >> 1, b = j >> 1, c = (i + 1) >> 1, d = (j + 1) >> 1;
			novo.alturas[j * novoNx + i] = (alturas[b * nx + a] + alturas[b * nx + c] + alturas[d * nx + a] + alturas[d * nx + c]) / 4;
			novo.pintura[j * novoNx + i] = pintura[b * nx + a];
		}
	}
	return novo;
}

/** x e z no espaço do terreno (centro = 0, 0). */
export function pincelar(dados, { acao, x, z, raio = 3, intensidade = 1, altura = 0, material = 'grama' }) {
	const { nx, nz, largura, profundidade, alturas, pintura } = dados;
	const cx = largura / (nx - 1), cz = profundidade / (nz - 1);
	const original = acao === 'suavizar' ? alturas.slice() : null;
	const i0 = Math.max(0, Math.floor((x - raio + largura / 2) / cx)), i1 = Math.min(nx - 1, Math.ceil((x + raio + largura / 2) / cx));
	const j0 = Math.max(0, Math.floor((z - raio + profundidade / 2) / cz)), j1 = Math.min(nz - 1, Math.ceil((z + raio + profundidade / 2) / cz));
	for (let j = j0; j <= j1; j++) {
		for (let i = i0; i <= i1; i++) {
			const d = Math.hypot(i * cx - largura / 2 - x, j * cz - profundidade / 2 - z) / raio;
			if (d >= 1) continue;
			const peso = (1 - d * d) ** 2;
			const n = j * nx + i;
			if (acao === 'subir') alturas[n] += intensidade * peso;
			else if (acao === 'descer') alturas[n] -= intensidade * peso;
			else if (acao === 'aplanar') alturas[n] += (altura - alturas[n]) * Math.min(1, intensidade * peso * 2);
			else if (acao === 'suavizar') {
				let soma = 0, quantos = 0;
				for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
					const a = i + di, b = j + dj;
					if (a >= 0 && a < nx && b >= 0 && b < nz) { soma += original[b * nx + a]; quantos++; }
				}
				alturas[n] += (soma / quantos - original[n]) * Math.min(1, intensidade * peso);
			} else if (acao === 'pintar' && peso > 0.12) pintura[n] = MATERIAIS.indexOf(material);
			else if (acao === 'furar') pintura[n] = FURO;
			else if (acao === 'tapar' && pintura[n] === FURO) pintura[n] = 0;
		}
	}
}

export const LADOS = ['norte', 'sul', 'leste', 'oeste'];

/** Aumenta um lado. Devolve os dados novos e quanto o centro andou. */
export function ampliar(dados, lado, metros) {
	const { nx, nz, largura, profundidade, alturas, pintura } = dados;
	const emX = lado === 'leste' || lado === 'oeste';
	const celula = emX ? largura / (nx - 1) : profundidade / (nz - 1);
	const extras = Math.min(Math.max(1, Math.round(metros / celula)), LADO_MAXIMO - (emX ? nx : nz));
	if (extras <= 0) throw new Error('O terreno já está no tamanho máximo nesse sentido.');
	const novoNx = nx + (emX ? extras : 0), novoNz = nz + (emX ? 0 : extras);
	const novo = { largura: emX ? largura + extras * celula : largura, profundidade: emX ? profundidade : profundidade + extras * celula, nx: novoNx, nz: novoNz, alturas: new Float32Array(novoNx * novoNz), pintura: new Uint8Array(novoNx * novoNz) };
	const desvioX = lado === 'oeste' ? extras : 0, desvioZ = lado === 'norte' ? extras : 0;
	for (let j = 0; j < novoNz; j++) {
		for (let i = 0; i < novoNx; i++) {
			const a = THREE.MathUtils.clamp(i - desvioX, 0, nx - 1), b = THREE.MathUtils.clamp(j - desvioZ, 0, nz - 1);
			novo.alturas[j * novoNx + i] = alturas[b * nx + a];
			novo.pintura[j * novoNx + i] = pintura[b * nx + a];
		}
	}
	const sinal = lado === 'oeste' || lado === 'norte' ? -1 : 1;
	return { dados: novo, deslocar: { x: emX ? (sinal * extras * celula) / 2 : 0, z: emX ? 0 : (sinal * extras * celula) / 2 } };
}
