// Otimizações do jogo publicado, todas sem perda: o que o jogo mostra e calcula não muda.

/** Menor texto decimal que volta a ser exatamente o mesmo número de 32 bits (a precisão que a placa de vídeo usa). */
export function numeroCurto(n) {
	if (Number.isInteger(n)) return n;
	const alvo = Math.fround(n);
	for (let casas = 1; casas <= 9; casas++) {
		const curto = Number(alvo.toPrecision(casas));
		if (Math.fround(curto) === alvo) return curto;
	}
	return n;
}

const encurtar = (lista) => {
	for (let i = 0; i < lista.length; i++) if (typeof lista[i] === 'number') lista[i] = numeroCurto(lista[i]);
};

/** Fase: malhas e animações são guardadas em 32 bits; os dígitos a mais no arquivo não servem para nada. */
export function enxugarFase(projeto) {
	const atributo = (a) => { if (a?.type === 'Float32Array' && Array.isArray(a.array)) encurtar(a.array); };
	for (const geometria of projeto.scene?.geometries ?? []) {
		Object.values(geometria.data?.attributes ?? {}).forEach(atributo);
		Object.values(geometria.data?.morphAttributes ?? {}).flat().forEach(atributo);
	}
	for (const animacao of projeto.scene?.animations ?? []) {
		for (const trilha of animacao.tracks ?? []) {
			if (Array.isArray(trilha.times)) encurtar(trilha.times);
			if (Array.isArray(trilha.values)) encurtar(trilha.values);
		}
	}
	return projeto;
}

/** Código do motor sem os blocos de documentação. Avisos de licença e de autoria ficam. */
export const enxugarCodigo = (texto) => texto.replace(/^[ \t]*\/\*\*[\s\S]*?\*\/[ \t]*\r?\n/gm, (bloco) => (/@license|copyright|spdx/i.test(bloco) ? bloco : ''));

const WASM_EMBUTIDO = /[\w$]+\.toByteArray\("(AGFzbQ[A-Za-z0-9+/=]+)"\)\.buffer/;

/**
 * A biblioteca de física traz o WebAssembly escrito como texto dentro do JavaScript.
 * Aqui ele volta a ser um arquivo .wasm: menor e mais rápido de abrir.
 * Se uma versão nova da biblioteca mudar o formato, tudo fica como veio.
 */
export function separarFisica(arquivos, caminho = 'motor/libs/rapier/rapier.mjs') {
	if (!arquivos[caminho]) return;
	const texto = Buffer.from(arquivos[caminho]).toString('utf8');
	const achado = texto.match(WASM_EMBUTIDO);
	if (!achado) return;
	arquivos[caminho.replace(/\.mjs$/, '.wasm')] = Buffer.from(achado[1], 'base64');
	arquivos[caminho] = Buffer.from(texto.replace(achado[0], () => 'new URL("./rapier.wasm",import.meta.url)'));
}

/**
 * Quais arquivos do Conteúdo o jogo precisa: os citados em alguma fase (modelos importados já vão dentro dela).
 * Se algum script monta caminhos para a pasta assets por conta própria, não dá para saber: vão todos.
 */
export function assetsUsados(nomes, fases) {
	const textos = fases.map((f) => JSON.stringify(f));
	const porConta = fases.some((f) => Object.values(f.scripts ?? {}).flat().some((s) => /assets|urlDoAsset|MEU_JOGO/.test(s.source)));
	if (porConta) return nomes;
	return nomes.filter((nome) => textos.some((t) => t.includes(nome) || t.includes(encodeURIComponent(nome))));
}
