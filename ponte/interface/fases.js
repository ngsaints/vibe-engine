// Painel de fases: pastas, ordem, fase inicial, criar, duplicar, renomear, excluir e ajustes.
import { estado, avisar, elemento, botao, botaoFechar, painelLateral, definirBotao, aoMudarFases } from '../comum.js';
import { icone } from './tema.js';
import * as fases from '../acoes/fases.js';
import { mostrarProjetos, exportarProjeto } from './projeto.js';
import { EXTENSAO_DE_PACOTE } from '../../compartilhado/marca.mjs';

const TIPO_ARRASTE = 'application/x-meu-fase';
let painel, botaoTopo;
let jogo = null, menuAberto = null, formulario = null, assinatura = '';

async function tentar(fn) {
	try { await fn(); } catch (e) { avisar(e.message, true); }
	atualizar(true);
}

async function atualizar(forcar = false) {
	definirBotao(botaoTopo, estado.fase?.nome ?? 'Fases', 'fases');
	if (painel.hidden || formulario) return;
	jogo = await fases.listar().catch(() => null);
	if (formulario) return; // um formulário foi aberto enquanto a lista chegava
	const nova = JSON.stringify([jogo, estado.fase?.id, menuAberto, estado.editor.scene.userData]);
	if (!forcar && nova === assinatura) return;
	assinatura = nova;
	desenhar();
}

/** Formulário dentro do próprio painel (sem as caixas de diálogo do navegador). */
function perguntar(titulo, campos, confirmar, { texto, perigo = false } = {}) {
	menuAberto = null;
	const entradas = campos.map(({ rotulo, valor = '', opcoes }) => {
		const e = elemento(opcoes ? 'select' : 'input', 'me-campo');
		if (opcoes) for (const [v, t] of opcoes) e.add(new Option(t, v));
		e.value = valor || (opcoes ? opcoes[0][0] : '');
		const linha = elemento('label', 'me-linha');
		linha.append(elemento('span', '', rotulo), e);
		return { e, linha };
	});
	const fechar = () => { formulario = null; atualizar(true); };
	formulario = elemento('form');
	const botoes = elemento('div', 'me-rodape');
	const ok = botao(confirmar.rotulo, () => {}, { classe: perigo ? 'me-perigo' : 'me-destaque' });
	ok.type = 'submit'; // Enter nos campos também confirma
	botoes.append(botao('Cancelar', fechar), ok);
	formulario.append(elemento('div', 'me-titulo', titulo), ...(texto ? [elemento('div', 'me-texto', texto)] : []), ...entradas.map((x) => x.linha), botoes);
	formulario.addEventListener('submit', async (evento) => {
		evento.preventDefault();
		const valores = entradas.map((x) => x.e.value.trim());
		formulario = null;
		await tentar(() => confirmar.fazer(valores));
	});
	painel.replaceChildren(formulario);
	entradas[0]?.e.focus();
}

const nova = () => perguntar('Nova fase', [
	{ rotulo: 'Nome', valor: `Fase ${jogo.fases.length + 1}` },
	{ rotulo: 'Pasta (opcional)' },
	{ rotulo: 'Começar com', opcoes: [['basica', '3D: chão e luzes'], ['2d', '2D: plataforma pronta'], ['planeta', 'Planeta: andar em volta'], ['vazia', 'Cena vazia']] },
], { rotulo: 'Criar', fazer: ([nome, pasta, base]) => fases.criar({ nome, pasta, base }) });

const ajustes = () => perguntar('Ajustes da fase', [
	{ rotulo: 'Modo', opcoes: [['3d', '3D'], ['2d', '2D']], valor: estado.editor.scene.userData.modo ?? '3d' },
	{ rotulo: 'Gravidade', valor: String(estado.editor.scene.userData.gravidade ?? 9.81) },
], { rotulo: 'Aplicar', fazer: ([modo, g]) => {
	const gravidade = Number(g.replace(',', '.'));
	if (!(gravidade >= 0 && gravidade <= 100)) throw new Error('Gravidade entre 0 e 100 (a da Terra é 9.81).');
	fases.configurar({ modo, gravidade }, false);
} });

/** Linha clicável com ícone, usada nos menus do painel. */
function item(nomeIcone, texto, aoClicar, { classe = '', detalhe } = {}) {
	const b = elemento('button', ('me-item ' + classe).trim());
	b.type = 'button';
	b.append(icone(nomeIcone), elemento('span', 'me-item-texto', texto));
	if (detalhe) b.append(elemento('span', 'me-detalhe', detalhe));
	b.addEventListener('click', aoClicar);
	return b;
}

function acoesDaFase(fase) {
	const caixa = elemento('div', 'me-submenu');
	caixa.append(
		item('editar', 'Renomear', () => perguntar('Renomear fase', [{ rotulo: 'Nome', valor: fase.nome }], { rotulo: 'Salvar', fazer: ([nome]) => fases.organizar({ fase: fase.id, nome }) })),
		item('conteudo', 'Mover para pasta', () => perguntar('Mover para pasta', [{ rotulo: 'Pasta', valor: fase.pasta }], { rotulo: 'Mover', fazer: ([pasta]) => fases.organizar({ fase: fase.id, pasta }) }, { texto: 'Deixe em branco para tirar da pasta.' })),
		item('duplicar', 'Duplicar', () => perguntar('Duplicar fase', [{ rotulo: 'Nome', valor: `${fase.nome} (cópia)` }], { rotulo: 'Duplicar', fazer: ([nome]) => fases.criar({ nome, copiarDe: fase.id }) })),
		item('bandeira', 'Começar o jogo por aqui', () => tentar(() => fases.organizar({ fase: fase.id, inicial: true }))),
		item('lixeira', 'Excluir', () => perguntar(`Excluir "${fase.nome}"?`, [], { rotulo: 'Excluir', fazer: () => fases.remover(fase.id) }, { texto: 'A fase sai do jogo. Uma cópia fica em projeto/backups/fases-removidas.', perigo: true }), { classe: 'me-item-perigo' }),
	);
	return caixa;
}

function receberArraste(alvo, aoSoltar) {
	alvo.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes(TIPO_ARRASTE)) { e.preventDefault(); e.stopPropagation(); alvo.classList.add('me-alvo'); } });
	alvo.addEventListener('dragleave', () => alvo.classList.remove('me-alvo'));
	alvo.addEventListener('drop', (e) => {
		const id = e.dataTransfer.getData(TIPO_ARRASTE);
		if (!id) return;
		e.preventDefault();
		e.stopPropagation();
		tentar(() => aoSoltar(id));
	});
}

function linhaDaFase(fase) {
	const linha = elemento('div', 'me-fase' + (fase.id === estado.fase?.id ? ' me-atual' : '') + (menuAberto === fase.id ? ' me-com-menu' : ''));
	linha.draggable = true;
	linha.title = `Abrir (id: ${fase.id})`;
	linha.append(icone('mapa', 'me-fase-icone'), elemento('span', 'me-fase-nome', fase.nome));
	if (fase.id === jogo.inicial) {
		const selo = elemento('span', 'me-selo');
		selo.append(icone('bandeira'), elemento('span', '', 'Início'));
		linha.append(selo);
	}
	const mais = botao('', () => {}, { classe: 'me-quadrado me-mais', icone: 'opcoes', titulo: 'Opções' });
	const alternar = (e) => { e.preventDefault(); e.stopPropagation(); menuAberto = menuAberto === fase.id ? null : fase.id; atualizar(true); };
	mais.addEventListener('click', alternar);
	linha.addEventListener('contextmenu', alternar);
	linha.addEventListener('click', () => { if (fase.id !== estado.fase?.id) tentar(() => fases.abrir(fase.id)); });
	linha.addEventListener('dragstart', (e) => e.dataTransfer.setData(TIPO_ARRASTE, fase.id));
	receberArraste(linha, (id) => id !== fase.id && fases.organizar({ fase: id, antesDe: fase.id, pasta: fase.pasta }));
	linha.append(mais);
	return linha;
}

function cabecalho() {
	const topo = elemento('div', 'me-cabecalho');
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone('fases'), elemento('span', '', 'Fases'), elemento('span', 'me-contagem', String(jogo.fases.length)));
	const botoes = elemento('span', 'me-topo-botoes');
	botoes.append(botao('Nova fase', nova, { classe: 'me-destaque', icone: 'mais' }), botaoFechar(alternarFases));
	topo.append(titulo, botoes);
	return [topo, elemento('div', 'me-texto', `Níveis do projeto "${estado.jogo?.nome ?? ''}"`)];
}

function desenhar() {
	if (!jogo) return painel.replaceChildren(elemento('div', 'me-texto', 'Servidor local desligado.'));
	const grupos = new Map([['', []]]);
	for (const fase of jogo.fases) {
		if (!grupos.has(fase.pasta)) grupos.set(fase.pasta, []);
		grupos.get(fase.pasta).push(fase);
	}
	const itens = cabecalho();
	for (const [pasta, lista] of grupos) {
		if (pasta) {
			const titulo = elemento('div', 'me-subtitulo me-pasta me-com-icone');
			titulo.append(icone('conteudo'), elemento('span', '', pasta));
			receberArraste(titulo, (id) => fases.organizar({ fase: id, pasta }));
			itens.push(titulo);
		}
		for (const fase of lista) {
			itens.push(linhaDaFase(fase));
			if (menuAberto === fase.id) itens.push(acoesDaFase(fase));
		}
	}
	if (grupos.size > 1) {
		const raiz = elemento('div', 'me-soltar', 'Solte aqui para tirar da pasta');
		receberArraste(raiz, (id) => fases.organizar({ fase: id, pasta: '' }));
		itens.push(raiz);
	}
	const dados = estado.editor.scene.userData;
	const rodape = elemento('div', 'me-divisao');
	rodape.append(
		item('ajustes', 'Ajustes da fase', ajustes, { detalhe: `${(dados.modo ?? '3d').toUpperCase()} · gravidade ${String(dados.gravidade ?? 9.81).replace('.', ',')}` }),
		item('projeto', 'Projetos', mostrarProjetos),
		item('pacote', 'Exportar o jogo', exportarProjeto, { detalhe: EXTENSAO_DE_PACOTE }));
	itens.push(rodape);
	painel.replaceChildren(...itens);
}

export function alternarFases() {
	painel.hidden = !painel.hidden;
	formulario = null;
	menuAberto = null;
	document.body.classList.toggle('me-fases-aberto', !painel.hidden);
	atualizar(true);
}

export async function novaFase() {
	if (painel.hidden) alternarFases();
	try {
		jogo = await fases.listar();
		nova();
	} catch (e) {
		avisar(e.message, true);
	}
}

export function montarFases() {
	botaoTopo = botao('Fases', alternarFases, { classe: 'me-botao-fase', icone: 'fases', titulo: 'Fases do jogo' });
	botaoTopo.removeAttribute('title');
	document.querySelector('.me-barra').prepend(botaoTopo);
	painel = elemento('div', 'me-vidro me-painel me-painel-fases');
	painel.hidden = true;
	document.body.appendChild(painel);
	painelLateral(painel, alternarFases);
	aoMudarFases.ouvir(() => atualizar(true));
	estado.editor.signals.startPlayer.add(() => { if (!painel.hidden) alternarFases(); });
	setInterval(() => atualizar(), 3000);
}
