// Objeto global "jogo", disponível nos scripts: troca de fase e dados que sobrevivem entre fases.
//   jogo.irPara('fase-2' ou 'Nome da fase')   jogo.proxima()   jogo.reiniciar()
//   jogo.fase (id)   jogo.nomeFase   jogo.dados.pontos = 10
//   jogo.inicio()   volta à fase inicial, com os dados zerados
//   Interface (runtime/hud.js): jogo.abrir('pausa')   jogo.fechar('pausa')   jogo.pausar()   jogo.pausado
//   jogo.aoClicar('nome do botão ou objeto', function () { ... })
//   jogo.configurar... não existe: fases são organizadas no editor ou pelo MCP.

import { calcularRota } from '../../compartilhado/navegacao.mjs';

async function pedir(caminho) {
	if (globalThis.MEU_JOGO) return globalThis.MEU_JOGO.pedir(caminho); // jogo publicado: não há servidor
	const dados = await (await fetch(caminho)).json();
	if (!dados.ok) throw new Error(dados.erro);
	return dados;
}

/** faseAtual: devolve { id, nome } da fase com que o jogo está sendo aberto. */
export function ligarJogo(APP, faseAtual) {
	let partida, pedido = null, ocupado = false;

	APP.novaPartida = (json) => {
		const fase = faseAtual();
		// Guarda a fase inicial como está no editor, inclusive o que ainda não foi salvo.
		partida = { fase, origem: { id: fase?.id, json }, dados: {}, reiniciando: false };
		pedido = null;
		ocupado = false;
		const solicitar = (novo) => { if (!ocupado) pedido = novo; };
		window.jogo = {
			dados: partida.dados,
			desempenho: {},
			navegacao: { calcularRota: (grade) => calcularRota(grade) },
			get fase() { return partida.fase?.id; },
			get nomeFase() { return partida.fase?.nome; },
			irPara: (ref) => solicitar({ ref }),
			proxima: () => solicitar({ passo: 1 }),
			reiniciar: () => solicitar({ passo: 0 }),
			inicio: () => solicitar({ doInicio: true }),
			get reiniciando() { return partida.reiniciando; },
		};
	};

	async function resolver({ ref, passo, doInicio }) {
		const lista = await pedir('/api/fases');
		let alvo;
		if (doInicio) {
			alvo = lista.fases.find((f) => f.id === lista.inicial);
		} else if (ref !== undefined) {
			alvo = lista.fases.find((f) => f.id === ref) ?? lista.fases.find((f) => f.nome.toLowerCase() === String(ref).toLowerCase());
		} else {
			const atual = lista.fases.findIndex((f) => f.id === partida.fase?.id);
			// Depois da última, volta para a fase inicial.
			alvo = lista.fases[atual + passo] ?? lista.fases.find((f) => f.id === lista.inicial);
		}
		if (!alvo) throw new Error(`Fase "${ref}" não existe.`);
		const json = alvo.id === partida.origem.id ? partida.origem.json : (await pedir('/api/fase?id=' + encodeURIComponent(alvo.id))).projeto;
		if (!json) throw new Error(`A fase "${alvo.nome}" está vazia.`);
		partida.fase = alvo;
		partida.reiniciando = passo === 0;
		if (doInicio) for (const chave of Object.keys(partida.dados)) delete partida.dados[chave];
		return json;
	}

	APP.pedidoDeFase = () => {
		if (!pedido) return null;
		const atual = pedido;
		pedido = null;
		ocupado = true;
		return resolver(atual);
	};
	APP.trocaConcluida = () => { ocupado = false; pedido = null; };
}
