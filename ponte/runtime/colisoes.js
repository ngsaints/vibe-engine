// Transferimos cópias. Os atributos originais continuam disponíveis para a GPU.
export function dadosDaMalha(objeto) {
	const { geometry, scale, position, quaternion } = objeto;
	return {
		planeta: geometry.type === 'PlanetaGeometry' && geometry.dados?.nivel === 6,
		vertices: geometry.attributes.position.array.slice(),
		indices: new Uint32Array(geometry.index.array),
		escala: scale.toArray(), posicao: position.toArray(), rotacao: quaternion.toArray(),
		atrito: objeto.userData.fisica.atrito ?? 0.8,
	};
}

// A icosfera subdivide cada face em quatro, sempre na mesma ordem (planeta.js).
// Tire o ponto médio apenas se ficar a até 1 cm da aresta no mundo.
// As faces vizinhas usam a mesma decisão, inclusive na emenda UV.
export function simplificarPlaneta(v, indices) {
	if (indices.length !== 60 * 4 ** 6) return indices;
	const saida = new Uint32Array(indices.length);
	let n = 0;
	function face(a, b, c) {
		saida[n++] = a;
		saida[n++] = b;
		saida[n++] = c;
	}
	function manter(a, b, m) {
		let d = 0;
		for (let k = 0; k < 3; k++) {
			const delta = v[3 * m + k] - (v[3 * a + k] + v[3 * b + k]) * 0.5;
			d += delta * delta;
		}
		return d > 0.01 ** 2;
	}
	for (let i = 0; i < indices.length; i += 12) {
		const a = indices[i], b = indices[i + 3], c = indices[i + 6];
		const ab = indices[i + 1], bc = indices[i + 4], ca = indices[i + 7];
		const x = manter(a, b, ab), y = manter(b, c, bc), z = manter(c, a, ca);
		if (!x && !y && !z) face(a, b, c);
		else if (x && !y && !z) { face(a, ab, c); face(ab, b, c); }
		else if (!x && y && !z) { face(b, bc, a); face(bc, c, a); }
		else if (!x && !y && z) { face(c, ca, b); face(ca, a, b); }
		else if (!z) { face(b, bc, ab); face(a, ab, bc); face(a, bc, c); }
		else if (!x) { face(c, ca, bc); face(b, bc, ca); face(b, ca, a); }
		else if (!y) { face(a, ab, ca); face(c, ca, ab); face(c, ab, b); }
		else { saida.set(indices.subarray(i, i + 12), n); n += 12; }
	}
	return saida.subarray(0, n);
}

export function montarMalhas(R, gravidade, malhas) {
	const mundo = new R.World(gravidade);
	try {
		for (const { planeta, vertices, indices, escala, posicao, rotacao, atrito } of malhas) {
			for (let i = 0; i < vertices.length; i++) vertices[i] *= escala[i % 3];
			const [x, y, z, w] = rotacao;
			const base = mundo.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(...posicao).setRotation({ x, y, z, w }));
			const faces = planeta ? simplificarPlaneta(vertices, indices) : indices;
			mundo.createCollider(R.ColliderDesc.trimesh(vertices, faces).setFriction(atrito), base);
		}
		return mundo;
	} catch (erro) {
		mundo.free();
		throw erro;
	}
}

// Apenas dados estáticos. Nunca reutilize o estado de personagens ou corpos móveis.
const porRenderer = new WeakMap();
async function assinatura(gravidade, malhas) {
	const hash = async (valores) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', valores)));
	return JSON.stringify([gravidade, await Promise.all(malhas.map(async ({ vertices, indices, ...resto }) =>
		[resto, await hash(vertices), await hash(indices)]))]);
}

// Workers não herdam o import map da página. Resolva o endereço antes de enviá-lo.
export async function prepararMundo(R, gravidade, objetos, renderer, limite) {
	const local = () => montarMalhas(R, gravidade, objetos.map(dadosDaMalha));
	if (!objetos.some(o => o.geometry.index.count >= 30000) || typeof Worker === 'undefined' || !import.meta.resolve) return local();
	let worker, prazo;
	try {
		const malhas = objetos.map(dadosDaMalha);
		const cache = renderer && limite && globalThis.crypto?.subtle ? (porRenderer.get(renderer) ?? new Map()) : null;
		const chave = cache ? await assinatura(gravidade, malhas) : null;
		if (cache?.has(chave)) {
			const copia = cache.get(chave);
			cache.delete(chave);
			const restaurado = R.World.restoreSnapshot(copia);
			if (restaurado) {
				cache.set(chave, copia);
				return restaurado;
			}
		}
		worker = new Worker(new URL('./fisica-worker.js', import.meta.url), { type: 'module' });
		const bytes = await new Promise((resolve, reject) => {
			prazo = setTimeout(() => reject(new Error('Tempo excedido na montagem das colisões')), 15000);
			worker.onmessage = ({ data }) => data.erro ? reject(new Error(data.erro)) : resolve(data);
			worker.onerror = (e) => { e.preventDefault(); reject(new Error(e.message)); };
			worker.postMessage({ rapier: import.meta.resolve('/libs/rapier/rapier.mjs'), gravidade, malhas },
				malhas.flatMap(m => [m.vertices.buffer, m.indices.buffer]));
		});
		const mundo = R.World.restoreSnapshot(bytes);
		if (!mundo) throw new Error('Estado de física inválido');
		if (cache && bytes.byteLength <= limite) {
			let total = bytes.byteLength;
			for (const item of cache.values()) total += item.byteLength;
			while (cache.size >= 2 || total > limite) {
				const antiga = cache.keys().next().value;
				total -= cache.get(antiga).byteLength;
				cache.delete(antiga);
			}
			cache.set(chave, bytes);
			porRenderer.set(renderer, cache);
		}
		return mundo;
	} catch (erro) {
		console.warn('Montando colisões na linha principal.', erro);
		return local();
	} finally {
		clearTimeout(prazo);
		worker?.terminate();
	}
}
