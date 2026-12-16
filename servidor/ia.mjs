// Ligação com a IA: chave liga/desliga, pedidos ao editor aberto e histórico.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { ACOES } from '../compartilhado/acoes.mjs';
import { PROJETO, HISTORICO, URL_EDITOR } from './config.mjs';
import { lerSeExiste, gravar, carimbo, emFila } from './projeto.mjs';
import { exportarProjeto, nomeDeArquivo, EXTENSAO } from './pacote.mjs';
import { lerEditor, gravarEditor, listarProjetos, abrirProjeto, importarProjeto } from './projetos.mjs';
import { EXTENSOES_ANTIGAS_DE_PACOTE } from '../compartilhado/marca.mjs';
import { publicar } from './publicar.mjs';
import { listarAssets } from './assets.mjs';
import { lerJogo } from './fases.mjs';

let editor = null; // { id, res } da aba ativa
const pendentes = new Map();
let proximoPedido = 0;

// A chave vale para o editor todo: trocar de projeto não a religa.
export const iaLigada = async () => (await lerEditor()).ia !== false;
export const ligarIa = (ligado) => emFila(() => gravarEditor({ ia: !!ligado }));

export async function lerHistorico(quantos = 30) {
	const linhas = ((await lerSeExiste(HISTORICO)) ?? '').trim().split('\n').filter(Boolean);
	return linhas.slice(-quantos).map((l) => JSON.parse(l));
}

export const editorAtivo = () => editor;

export function enviar(mensagem) {
	editor?.res.write(`data: ${JSON.stringify(mensagem)}\n\n`);
	return !!editor;
}

export const avisarScriptExterno = (args) => enviar({ acao: 'script_externo', args });

export function conectarEditor(id, req, res) {
	res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
	res.write(': ok\n\n');
	if (editor && editor.id !== id) { enviar({ acao: 'substituido' }); editor.res.end(); }
	editor = { id, res };
	const pulso = setInterval(() => res.write(': pulso\n\n'), 15_000);
	req.on('close', () => { clearInterval(pulso); if (editor?.res === res) editor = null; });
}

let trocandoAte = 0; // depois de trocar de projeto, o editor leva um instante para voltar

async function pedirAoEditor(acao, args) {
	while (!editor && Date.now() < trocandoAte) await new Promise((ok) => setTimeout(ok, 200));
	if (!editor) return Promise.reject(new Error(`Nenhum editor aberto. Abra ${URL_EDITOR} no navegador.`));
	const id = ++proximoPedido;
	return new Promise((ok, falha) => {
		const prazo = setTimeout(() => { pendentes.delete(id); falha(new Error('O editor não respondeu a tempo.')); }, 60_000);
		pendentes.set(id, { ok, falha, prazo });
		enviar({ id, acao, args });
	});
}

export function receberResposta({ id, ok, resultado, erro }) {
	const pedido = pendentes.get(id);
	if (!pedido) return;
	clearTimeout(pedido.prazo);
	pendentes.delete(id);
	ok ? pedido.ok(resultado) : pedido.falha(new Error(erro));
}

/** Troca o projeto aberto e manda o editor recarregar. */
export async function trocarProjeto(troca) {
	const resultado = await emFila(troca);
	if (enviar({ acao: 'projeto_trocado' })) {
		editor = null; // a aba vai recarregar; o próximo pedido espera por ela
		trocandoAte = Date.now() + 20_000;
	}
	return resultado;
}

/** Antes de a IA trocar de projeto, o editor grava o que ainda estiver só na tela. */
const salvarNoEditor = () => (editor ? pedirAoEditor('salvar_antes', {}) : null);

// Ações de onde: 'servidor' no registro.
import { calcularRota } from '../compartilhado/navegacao.mjs';

export const ACOES_DO_SERVIDOR = {
	calcular_rota: ({ grade }) => calcularRota(grade, readFile),
	historico: () => lerHistorico(),
	listar_assets: () => listarAssets(),
	async listar_fases() {
		const { formato, versao, ...jogo } = await lerJogo(); // marcas do arquivo: não interessam à IA
		return jogo;
	},
	async publicar({ plataforma, qualidade }) {
		await salvarNoEditor();
		return emFila(() => publicar(plataforma, qualidade));
	},
	listar_projetos: async () => (await listarProjetos()).map(({ arquivo, ...p }) => p),
	async abrir_projeto({ projeto }) {
		await salvarNoEditor();
		return trocarProjeto(() => abrirProjeto(projeto));
	},
	async exportar_projeto({ nome }) {
		const { bytes, ...resumo } = await emFila(() => exportarProjeto(nome));
		const pasta = join(PROJETO, 'exportados');
		await mkdir(pasta, { recursive: true });
		const arquivo = join(pasta, `${nomeDeArquivo(resumo.nome)}-${carimbo().slice(0, 19)}${EXTENSAO}`);
		await writeFile(arquivo, bytes);
		return { arquivo, kb: Math.round(bytes.length / 1024), fases: resumo.fases, scripts: resumo.scripts, assets: resumo.assets };
	},
	async importar_projeto({ arquivo }) {
		const caminho = resolve(PROJETO, arquivo);
		if (![EXTENSAO, ...EXTENSOES_ANTIGAS_DE_PACOTE].some((e) => caminho.toLowerCase().endsWith(e))) throw new Error(`Informe um arquivo ${EXTENSAO}.`);
		const bytes = await readFile(caminho);
		await salvarNoEditor();
		return trocarProjeto(() => importarProjeto(bytes));
	},
};

export async function executarAcao(nome, args = {}) {
	const acao = ACOES.find((a) => a.nome === nome);
	if (!acao || acao.onde === 'cliente') throw new Error('Ação desconhecida: ' + nome);
	if (!(await iaLigada())) throw new Error('A ligação com a IA está desligada. Ligue no botão MCP do editor.');
	const resultado = acao.onde === 'servidor' ? await ACOES_DO_SERVIDOR[nome](args) : await pedirAoEditor(nome, args);
	if (!acao.leitura) {
		const resumo = JSON.parse(JSON.stringify(args, (k, v) => (k === 'codigo' ? `(${v.length} caracteres)` : v)));
		await mkdir(PROJETO, { recursive: true });
		await appendFile(HISTORICO, JSON.stringify({ quando: new Date().toISOString(), acao: nome, args: resumo }) + '\n');
	}
	return resultado;
}
