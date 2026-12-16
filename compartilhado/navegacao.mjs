const url = new URL('./navegacao.wasm', import.meta.url);
let instancia;

async function carregar() {
	const resposta = await fetch(url);
	if (!resposta.ok) throw new Error('Módulo de navegação ausente na publicação.');
	return resposta.arrayBuffer();
}

export async function calcularRota(grade, ler = carregar) {
	const w = grade?.[0]?.length;
	if (!Array.isArray(grade) || !w || w > 128 || grade.length > 128 ||
		!grade.every((linha) => typeof linha === 'string' && linha.length === w && /^[SG.#]+$/.test(linha))) {
		throw new Error('Use uma grade retangular até 128 × 128 com S, G, . e #.');
	}
	const mapa = grade.join('');
	const inicio = mapa.indexOf('S'), fim = mapa.indexOf('G');
	if (inicio < 0 || fim < 0 || inicio !== mapa.lastIndexOf('S') || fim !== mapa.lastIndexOf('G')) {
		throw new Error('Marque exatamente um início (S) e um destino (G).');
	}
	const pedido = instancia ??= Promise.resolve().then(() => ler(url)).then((bytes) => WebAssembly.instantiate(bytes));
	let wasm;
	try {
		wasm = (await pedido).instance.exports;
	} catch (erro) {
		if (instancia === pedido) instancia = undefined;
		throw erro;
	}
	// A partir daqui não há await. Chamadas simultâneas reutilizam os mesmos buffers em série.
	const entrada = new Uint8Array(wasm.memory.buffer, wasm.grade(), mapa.length);
	for (let i = 0; i < mapa.length; i++) entrada[i] = mapa.charCodeAt(i);
	const n = wasm.buscar(w, grade.length, inicio, fim);
	const indices = new Uint16Array(wasm.memory.buffer, wasm.rota(), n);
	const caminho = [];
	for (let i = n - 1; i >= 0; i--) caminho.push({ x: indices[i] % w, y: Math.floor(indices[i] / w) });
	return caminho;
}
