// Plugins do editor: carrega os que o usuário ligou e entrega a cada um o objeto "vibe" (API versão 1).
// O que um plugin registra (botões, painéis, receitas, modelos de script) é guardado por plugin e sai junto quando ele é desligado.
// Painel para ligar e desligar: interface/plugins.js. Guia para quem escreve plugins: docs/PLUGINS.md.
import { estado, avisar, chamar, elemento, botao, botaoFechar } from './comum.js';
import { icone } from './interface/tema.js';

export const VERSAO_DA_API = 1;

/** Tudo que os plugins registraram. Outras partes da interface leem daqui. */
export const registro = {
	receitas: [], // { plugin, titulo, codigo }
	modelos: {}, // id -> { plugin, nome, codigo }
	botoes: [], // { plugin, texto, aoClicar, opcoes }
	ouvintes: new Set(),
};
const avisarMudanca = () => registro.ouvintes.forEach((fn) => fn());
export const aoMudarPlugins = (fn) => registro.ouvintes.add(fn);

const carregados = new Map(); // id -> { limpezas: [fn], erro? }

/** O objeto que o plugin recebe. Tudo o que ele cria fica anotado em "limpezas". */
function criarApi(id, limpezas) {
	const guardar = (chave) => `vibe-plugin:${id}:${chave}`;
	const ligar = (lista, item) => { lista.push(item); limpezas.push(() => { lista.splice(lista.indexOf(item), 1); }); avisarMudanca(); return item; };
	return Object.freeze({
		versao: VERSAO_DA_API,
		editor: estado.editor, // o editor do three.js inteiro, para quem precisa de mais
		THREE: window.THREE,
		avisar,
		/** Para montar telas iguais às do editor (cores e vidro vêm do tema, nos dois modos). */
		ui: Object.freeze({ elemento, botao, icone }),
		/** Botão na lista do painel Plugins, abaixo do nome do plugin. */
		botao(texto, aoClicar, opcoes = {}) {
			ligar(registro.botoes, { plugin: id, texto: String(texto), aoClicar, opcoes });
		},
		/** Painel flutuante. Devolve { corpo, abrir(), fechar(), alternar() }; "montar(corpo)" é chamada a cada abertura. */
		painel({ titulo, montar }) {
			const caixa = elemento('div', 'me-vidro me-painel me-painel-plugin');
			caixa.hidden = true;
			document.body.appendChild(caixa);
			limpezas.push(() => caixa.remove());
			const corpo = elemento('div', 'me-corpo-plugin');
			const desenhar = () => {
				const topo = elemento('div', 'me-cabecalho');
				topo.append(elemento('div', 'me-titulo', String(titulo ?? id)), botaoFechar(() => (caixa.hidden = true)));
				corpo.replaceChildren();
				caixa.replaceChildren(topo, corpo);
				try { montar?.(corpo); } catch (e) { corpo.append(elemento('div', 'me-texto', 'Erro neste painel: ' + e.message)); console.error(`[plugin ${id}]`, e); }
			};
			const painel = { corpo, abrir() { desenhar(); caixa.hidden = false; }, fechar() { caixa.hidden = true; }, alternar() { caixa.hidden ? painel.abrir() : painel.fechar(); } };
			return painel;
		},
		/** Receita no botão Guia do editor de código: o usuário insere no script com um clique. */
		receita(titulo, codigo) {
			ligar(registro.receitas, { plugin: id, titulo: String(titulo), codigo: String(codigo) });
		},
		/** Modelo na lista "Começar com" de um script novo. */
		modeloDeScript(nome, codigo) {
			const chave = `${id}:${String(nome).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
			registro.modelos[chave] = { plugin: id, nome: String(nome), codigo: String(codigo) };
			limpezas.push(() => { delete registro.modelos[chave]; avisarMudanca(); });
			avisarMudanca();
		},
		/** Guarda e lê um valor deste plugin (fica no navegador, por plugin). */
		dados: Object.freeze({
			ler: (chave, padrao) => { try { return JSON.parse(localStorage.getItem(guardar(chave))) ?? padrao; } catch { return padrao; } },
			gravar: (chave, valor) => localStorage.setItem(guardar(chave), JSON.stringify(valor)),
		}),
	});
}

/** Liga um plugin: importa o arquivo e chama o que ele exporta como padrão. Erros ficam no plugin, nunca derrubam o editor. */
export async function ligarPlugin(info) {
	if (carregados.has(info.id)) return carregados.get(info.id);
	const limpezas = [];
	const situacao = { limpezas, erro: null };
	carregados.set(info.id, situacao);
	try {
		const modulo = await import(`/plugins/${info.id}/${info.principal}?v=${Date.now()}`);
		if (typeof modulo.default !== 'function') throw new Error('O arquivo principal precisa de "export default function ( vibe ) { ... }".');
		const saida = await modulo.default(criarApi(info.id, limpezas));
		if (typeof saida === 'function') limpezas.push(saida);
	} catch (e) {
		situacao.erro = e.message;
		console.error(`[plugin ${info.id}]`, e);
		await desligarPlugin(info.id, false); // fica na lista, com o erro
	}
	return situacao;
}

/** Desfaz tudo o que o plugin registrou. O código já carregado continua na memória até o editor recarregar. */
export async function desligarPlugin(id, esquecer = true) {
	const situacao = carregados.get(id);
	if (!situacao) return;
	for (const limpar of situacao.limpezas.splice(0).reverse()) { try { await limpar(); } catch (e) { console.error(`[plugin ${id}]`, e); } }
	if (esquecer) carregados.delete(id);
	avisarMudanca();
}

export const erroDoPlugin = (id) => carregados.get(id)?.erro ?? null;

export async function listarPlugins() {
	const { plugins, pasta } = await chamar('/api/plugins');
	return { plugins, pasta };
}

/** Carrega os plugins ligados ao abrir o editor. */
export async function iniciarPlugins() {
	const { plugins } = await listarPlugins().catch(() => ({ plugins: [] }));
	for (const p of plugins.filter((x) => x.ativo)) await ligarPlugin(p);
}
