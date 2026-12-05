// Água pintada com pincel: uma máscara (grade de quadradinhos) diz onde há água. Vale no plano do chão (3D),
// em pé (fases 2D) e, no planeta, como lista de pinceladas. A forma salva fica em userData.agua.
import * as THREE from 'three';

export const CELULA = 0.4; // metros
const AREIA = 4; // índice em MATERIAIS (runtime/terreno.js)
const LADO_MAXIMO = 640; // células

const paraTexto = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const deTexto = (texto) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));

/** Máscara em células inteiras do mundo: x0, y0 = primeira célula; u e v são (x, z) no chão ou (x, y) no 2D. */
export const abrirMascara = (salva) => (salva
	? { x0: salva.x0, y0: salva.y0, nx: salva.nx, ny: salva.ny, bytes: deTexto(salva.dados) }
	: { x0: 0, y0: 0, nx: 0, ny: 0, bytes: new Uint8Array(0) });

export const fecharMascara = (m) => ({ x0: m.x0, y0: m.y0, nx: m.nx, ny: m.ny, dados: paraTexto(m.bytes) });

export const medidas = (m) => ({ largura: m.nx * CELULA, altura: m.ny * CELULA, u: (m.x0 + m.nx / 2) * CELULA, v: (m.y0 + m.ny / 2) * CELULA });

function crescer(m, u0, v0, u1, v1) {
	const margem = 4;
	let x0 = Math.floor(u0 / CELULA) - margem, y0 = Math.floor(v0 / CELULA) - margem;
	let x1 = Math.ceil(u1 / CELULA) + margem, y1 = Math.ceil(v1 / CELULA) + margem;
	if (m.nx) {
		if (x0 + margem - 1 >= m.x0 && y0 + margem - 1 >= m.y0 && x1 - margem + 1 <= m.x0 + m.nx && y1 - margem + 1 <= m.y0 + m.ny) return;
		x0 = Math.min(x0, m.x0); y0 = Math.min(y0, m.y0); x1 = Math.max(x1, m.x0 + m.nx); y1 = Math.max(y1, m.y0 + m.ny);
	}
	const nx = x1 - x0, ny = y1 - y0;
	if (nx > LADO_MAXIMO || ny > LADO_MAXIMO) throw new Error(`Cada água pintada vai até ${Math.round(LADO_MAXIMO * CELULA)} m. Comece outra mais adiante.`);
	const bytes = new Uint8Array(nx * ny);
	for (let j = 0; j < m.ny; j++) bytes.set(m.bytes.subarray(j * m.nx, (j + 1) * m.nx), (j + m.y0 - y0) * nx + (m.x0 - x0));
	Object.assign(m, { x0, y0, nx, ny, bytes });
}

/** Pinta (ou apaga) um círculo de água. */
export function pintarMascara(m, u, v, raio, apagar = false) {
	if (!apagar) crescer(m, u - raio, v - raio, u + raio, v + raio);
	const i0 = Math.max(0, Math.floor((u - raio) / CELULA) - m.x0 - 1), i1 = Math.min(m.nx - 1, Math.ceil((u + raio) / CELULA) - m.x0 + 1);
	const j0 = Math.max(0, Math.floor((v - raio) / CELULA) - m.y0 - 1), j1 = Math.min(m.ny - 1, Math.ceil((v + raio) / CELULA) - m.y0 + 1);
	for (let j = j0; j <= j1; j++) {
		for (let i = i0; i <= i1; i++) {
			const d = Math.hypot((m.x0 + i + 0.5) * CELULA - u, (m.y0 + j + 0.5) * CELULA - v);
			const quanto = Math.round(THREE.MathUtils.clamp((raio - d) / CELULA + 0.5, 0, 1) * 255);
			const n = j * m.nx + i;
			m.bytes[n] = apagar ? Math.min(m.bytes[n], 255 - quanto) : Math.max(m.bytes[n], quanto);
		}
	}
}

export function temAgua(m, u, v) {
	const i = Math.floor(u / CELULA) - m.x0, j = Math.floor(v / CELULA) - m.y0;
	return i >= 0 && j >= 0 && i < m.nx && j < m.ny && m.bytes[j * m.nx + i] > 110;
}

export const vazia = (m) => !m.bytes.some((b) => b > 110);

/** Textura da máscara; a linha 0 é a de menor v. */
export function texturaDaMascara(m) {
	const t = new THREE.DataTexture(m.bytes.slice(), m.nx, m.ny, THREE.RedFormat, THREE.UnsignedByteType);
	t.magFilter = t.minFilter = THREE.LinearFilter;
	t.unpackAlignment = 1;
	t.needsUpdate = true;
	return t;
}

/** Cava o leito no terreno: x, z no espaço dele; nivel e fundura também. */
export function cavarTerreno(dados, x, z, raio, nivel, fundura) {
	const { nx, nz, largura, profundidade, alturas } = dados;
	const cx = largura / (nx - 1), cz = profundidade / (nz - 1);
	const alcance = raio * 1.15;
	let mudou = false;
	for (let j = Math.max(0, Math.floor((z - alcance + profundidade / 2) / cz)); j <= Math.min(nz - 1, Math.ceil((z + alcance + profundidade / 2) / cz)); j++) {
		for (let i = Math.max(0, Math.floor((x - alcance + largura / 2) / cx)); i <= Math.min(nx - 1, Math.ceil((x + alcance + largura / 2) / cx)); i++) {
			const d = Math.hypot(i * cx - largura / 2 - x, j * cz - profundidade / 2 - z) / alcance;
			if (d >= 1) continue;
			// margem suave: fundo no meio, subindo até um pouco acima da água na borda
			const alvo = nivel - fundura * (1 - THREE.MathUtils.smoothstep(d, 0.35, 0.95)) + 0.22 * THREE.MathUtils.smoothstep(d, 0.82, 1);
			const n = j * nx + i;
			if (alturas[n] > alvo) { alturas[n] = alvo; mudou = true; }
			if (d < 0.8 && alturas[n] < nivel && !dados.pintura[n]) dados.pintura[n] = AREIA; // leito de areia
		}
	}
	return mudou;
}
