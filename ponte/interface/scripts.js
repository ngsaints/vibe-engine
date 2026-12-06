// Painel "Scripts": todos os scripts da fase, por objeto, com criação a partir de modelos.
import { AddScriptCommand } from '../../editor/js/commands/AddScriptCommand.js';
import { RemoveScriptCommand } from '../../editor/js/commands/RemoveScriptCommand.js';
import { SetScriptValueCommand } from '../../editor/js/commands/SetScriptValueCommand.js';
import { estado, avisar, elemento, botao, botaoFechar, painelLateral, aoMudarFases } from '../comum.js';
import { icone } from './tema.js';
import { MODELOS_DE_SCRIPT } from '../runtime/modelos-script.js';
import { abrirMenu } from './menu.js';
import { alternarJogo } from './barra.js';
import { alternarGuia } from './guia-script.js';
import { registro } from '../plugins.js';

let painel, formulario = null, aberto = null; // aberto: o script que está no editor de código

const codigoVisivel = () => document.getElementById('script')?.style.display !== 'none';

/** O título do código pisca a cada troca: com scripts iguais, é o que mostra que mudou. */
function destacarTitulo() {
	const titulo = document.querySelector('#script span');
	if (!titulo) return;
	titulo.classList.remove('me-trocou');
	void titulo.offsetWidth; // reinicia a animação
	titulo.classList.add('me-titulo-script', 'me-trocou');
}

const objetos = () => {
	const lista = [];
	estado.editor.scene.traverse((o) => { if (o !== estado.editor.scene) lista.push(o); });
	return lista;
};
const donos = () => objetos().filter((o) => estado.editor.scripts[o.uuid]?.length);

function editar(objeto, script) {
	const { editor } = estado;
	if (estado.jogando) alternarJogo(); // com o jogo rodando, o código abriria escondido atrás dele
	editor.select(objeto);
	if (!painel.hidden) alternarScripts();
	editor.signals.editScript.dispatch(objeto, script);
}

function campo(rotulo, controle) {
	const l = elemento('label', 'me-linha');
	l.append(elemento('span', '', rotulo), controle);
	return l;
}

/** Formulário de script novo, já com o objeto escolhido quando vem do menu. */
export function novoScript(objeto) {
	if (painel.hidden) alternarScripts();
	const { editor } = estado;
	const candidatos = editor.scene.children.filter((o) => !o.isCamera);
	const escolhido = objeto ?? editor.selected;
	if (escolhido && escolhido !== editor.scene && !candidatos.includes(escolhido) && !escolhido.isCamera) candidatos.unshift(escolhido);
	if (!candidatos.length) return avisar('Adicione um objeto à fase primeiro.', true);
	const quem = elemento('select', 'me-campo'), modelo = elemento('select', 'me-campo'), nome = elemento('input', 'me-campo');
	for (const o of candidatos) quem.add(new Option(o.name || o.type, o.uuid, false, o === escolhido));
	const modelos = { ...MODELOS_DE_SCRIPT, ...registro.modelos };
	for (const [id, m] of Object.entries(modelos)) modelo.add(new Option(m.plugin ? `${m.nome} (plugin)` : m.nome, id));
	const sugerir = () => (nome.value = modelo.value === 'vazio' ? 'comportamento' : modelo.value);
	modelo.addEventListener('change', sugerir);
	sugerir();
	formulario = elemento('form');
	const rodape = elemento('div', 'me-rodape');
	const criar = botao('Criar e editar', () => {}, { classe: 'me-destaque' });
	criar.type = 'submit';
	rodape.append(botao('Cancelar', () => { formulario = null; desenhar(); }), criar);
	formulario.append(elemento('div', 'me-subtitulo', 'Novo script'), campo('Objeto', quem), campo('Começar com', modelo), campo('Nome', nome), rodape);
	formulario.addEventListener('submit', (e) => {
		e.preventDefault();
		const alvo = editor.scene.getObjectByProperty('uuid', quem.value);
		const script = { name: nome.value.trim() || 'script', source: modelos[modelo.value].codigo };
		editor.execute(new AddScriptCommand(editor, alvo, script));
		formulario = null;
		editar(alvo, script);
	});
	desenhar();
}

function renomear(objeto, script) {
	const nome = elemento('input', 'me-campo');
	nome.value = script.name;
	formulario = elemento('form');
	const rodape = elemento('div', 'me-rodape');
	const ok = botao('Salvar', () => {}, { classe: 'me-destaque' });
	ok.type = 'submit';
	rodape.append(botao('Cancelar', () => { formulario = null; desenhar(); }), ok);
	formulario.append(elemento('div', 'me-subtitulo', 'Renomear script'), campo('Nome', nome), rodape);
	formulario.addEventListener('submit', (e) => {
		e.preventDefault();
		formulario = null;
		if (nome.value.trim()) estado.editor.execute(new SetScriptValueCommand(estado.editor, objeto, script, 'name', nome.value.trim()));
		desenhar();
	});
	desenhar();
}

function opcoes(x, y, objeto, script) {
	const { editor } = estado;
	abrirMenu(x, y, script.name, [
		{ icone: 'codigo', texto: 'Editar', acao: () => editar(objeto, script) },
		{ icone: 'editar', texto: 'Renomear', acao: () => renomear(objeto, script) },
		{ icone: 'duplicar', texto: 'Duplicar', acao: () => editor.execute(new AddScriptCommand(editor, objeto, { name: `${script.name} (cópia)`, source: script.source })) },
		{ icone: 'olho', texto: 'Mostrar o objeto', acao: () => { editor.select(objeto); editor.focus(objeto); } },
		'-',
		{ icone: 'lixeira', texto: 'Excluir', perigo: true, acao: () => editor.execute(new RemoveScriptCommand(editor, objeto, script)) },
	]);
}

function desenhar() {
	if (painel.hidden) return;
	const { editor } = estado;
	const lista = donos();
	const codigos = lista.flatMap((o) => editor.scripts[o.uuid].map((s) => s.source));
	const topo = elemento('div', 'me-cabecalho');
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone('codigo'), elemento('span', '', 'Scripts'), elemento('span', 'me-contagem', String(lista.reduce((n, o) => n + editor.scripts[o.uuid].length, 0))));
	const botoes = elemento('span', 'me-topo-botoes');
	botoes.append(botao('Guia', alternarGuia, { icone: 'ajuda', titulo: 'Funções, o que usar e receitas' }), botao('Novo script', () => novoScript(), { classe: 'me-destaque', icone: 'mais' }), botaoFechar(alternarScripts));
	topo.append(titulo, botoes);
	const itens = [topo];
	if (formulario) itens.push(formulario);
	else if (!lista.length) itens.push(elemento('div', 'me-texto', 'Nenhum script nesta fase. Um script dá comportamento a um objeto.'));
	else {
		for (const objeto of lista) {
			const grupo = elemento('div', 'me-subtitulo me-com-icone');
			grupo.append(icone('objeto'), elemento('span', '', objeto.name || objeto.type));
			itens.push(grupo);
			for (const script of editor.scripts[objeto.uuid]) {
				const emEdicao = script === aberto && codigoVisivel();
				const iguais = codigos.filter((c) => c === script.source).length;
				const detalhe = emEdicao ? 'aberto agora' : iguais > 1 ? `igual em ${iguais} objetos` : `${script.source.split('\n').length} linhas`;
				const linha = elemento('div', 'me-fase' + (emEdicao ? ' me-atual' : ''));
				const mais = botao('', () => {}, { classe: 'me-quadrado me-mais', icone: 'opcoes', titulo: 'Opções' });
				mais.addEventListener('click', (e) => { e.stopPropagation(); opcoes(e.clientX, e.clientY, objeto, script); });
				linha.addEventListener('click', () => editar(objeto, script));
				linha.addEventListener('contextmenu', (e) => { e.preventDefault(); opcoes(e.clientX, e.clientY, objeto, script); });
				linha.append(icone('codigo', 'me-fase-icone'), elemento('span', 'me-fase-nome', script.name), elemento('span', 'me-detalhe', detalhe), mais);
				itens.push(linha);
			}
		}
		itens.push(elemento('div', 'me-texto', 'Clique para editar o código. Botão direito para mais opções.'));
	}
	painel.replaceChildren(...itens);
}

export function alternarScripts() {
	painel.hidden = !painel.hidden;
	formulario = null;
	document.body.classList.toggle('me-scripts-aberto', !painel.hidden);
	desenhar();
}

export function montarScripts() {
	painel = elemento('div', 'me-vidro me-painel me-painel-scripts');
	painel.hidden = true;
	document.body.appendChild(painel);
	painelLateral(painel, alternarScripts);
	const { signals } = estado.editor;
	for (const s of [signals.scriptAdded, signals.scriptChanged, signals.scriptRemoved, signals.historyChanged]) s.add(() => { if (!formulario) desenhar(); });
	aoMudarFases.ouvir(() => { formulario = null; aberto = null; desenhar(); });
	signals.editScript.add((_objeto, script) => { aberto = script; destacarTitulo(); desenhar(); });
	signals.startPlayer.add(() => { if (!painel.hidden) alternarScripts(); });
}
