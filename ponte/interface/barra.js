// Barra no topo: Jogar/Parar, Conteúdo, Atalhos e o botão da ligação com a IA (MCP).
import { estado, comandosDaIA, avisar, chamar, elemento, botao, botaoFechar, definirBotao } from '../comum.js';
import { alternarNavegador } from './navegador-assets.js';
import { alternarAjuda } from './atalhos.js';
import { alternarPlugins } from './plugins.js';
import { alternarTerreno } from './terreno.js';
import { alternarCamera } from './camera.js';
import { alternarScripts } from './scripts.js';
import { alternarLuz } from './luz.js';
import { alternarEfeitos } from './efeitos.js';
import { alternarHud } from './hud.js';
import { alternarAnimacao } from './animacao.js';
import { montarVista, alternarModo } from './vista2d.js';
import { aplicarTema } from './tema.js';

let botaoJogar, botaoIa, painel, menuJogar, ultimaIa = '';

function mostrarJogar(jogando) {
	estado.jogando = jogando;
	definirBotao(botaoJogar, jogando ? 'Parar' : 'Jogar', jogando ? 'parar' : 'jogar');
	botaoJogar.className = 'me-botao ' + (jogando ? 'me-parar' : 'me-jogar');
	botaoJogar.dataset.dica = jogando ? 'Parar (Esc)' : 'Jogar (Alt+P)';
}

export function alternarJogo() {
	const jogar = !estado.jogando;
	mostrarJogar(jogar);
	menuJogar.hidden = true;
	if (jogar) estado.editor.deselect(); // teclas do jogo (Delete etc.) não atingem a seleção
	estado.editor.signals[jogar ? 'startPlayer' : 'stopPlayer'].dispatch();
}

function jogarFora(emJanela) {
	menuJogar.hidden = true;
	const aberta = window.open('/ponte/jogar.html', emJanela ? 'meu-editor-jogo' : '_blank', emJanela ? 'popup,width=1000,height=660' : '');
	if (!aberta) avisar('O navegador bloqueou a janela. Libere pop-ups para este endereço.', true);
}

async function atualizarIa() {
	const info = await chamar('/api/ia').catch(() => null);
	const resumo = JSON.stringify(info);
	const mudou = resumo !== ultimaIa;
	ultimaIa = resumo;
	if (mudou) {
		definirBotao(botaoIa, !info ? 'MCP sem servidor' : info.ligado ? 'MCP ligado' : 'MCP desligado', 'ia');
		botaoIa.className = 'me-botao me-botao-ia' + (info?.ligado ? ' me-destaque' : '');
	}
	// Redesenha só quando algo muda, para não atrapalhar quem está selecionando texto.
	if (painel.hidden || !(mudou || !painel.childElementCount)) return;
	if (info) desenharPainel(info);
	else painel.replaceChildren(
		topoDaIa('Servidor local desligado'),
		elemento('div', 'me-texto', 'Nada está sendo salvo e a IA não consegue se conectar. Abra o "Abrir Editor.bat" e deixe a janela aberta.'));
}

function topoDaIa(texto) {
	const topo = elemento('div', 'me-cabecalho');
	topo.append(elemento('div', 'me-titulo', texto), botaoFechar(() => (painel.hidden = true)));
	return topo;
}

function desenharPainel(info) {
	const { editor } = estado;
	const config = JSON.stringify(info.mcp, null, 2);
	const copiar = (texto) => navigator.clipboard.writeText(texto).then(() => avisar('Copiado'), () => avisar('Não consegui copiar: selecione o texto.', true));
	const linhas = info.historico.slice().reverse().map((h) => elemento('div', 'me-registro', `${new Date(h.quando).toLocaleTimeString('pt-BR')}  ${h.acao}  ${h.args.objeto ?? h.args.nome ?? h.args.arquivo ?? ''}`));
	painel.replaceChildren(
		topoDaIa('Ligação com a IA (MCP)'),
		botao(info.ligado ? 'Desligar' : 'Ligar', async () => {
			await chamar('/api/ia', { ligado: !info.ligado }).catch((e) => avisar(e.message, true));
			atualizarIa();
		}, { classe: info.ligado ? 'me-perigo' : 'me-sim' }),
		elemento('div', 'me-texto', info.ligado ? 'A IA e a linha de comando podem ler e alterar este projeto.' : 'Pedidos da IA e da linha de comando são recusados. Você continua editando e salvando normalmente.'),
		elemento('div', 'me-texto', 'Claude Code: abra uma sessão na pasta ' + info.pasta),
		elemento('div', 'me-texto', 'Outros programas com MCP: use esta configuração.'),
		elemento('pre', 'me-codigo', config),
		botao('Copiar configuração', () => copiar(config), { icone: 'duplicar' }),
		elemento('div', 'me-subtitulo', 'Últimas mudanças da IA'),
		...(linhas.length ? linhas : [elemento('div', 'me-texto', 'Nenhuma ainda.')]),
		elemento('div', 'me-texto'),
		botao('Desfazer a última, se foi da IA', () => {
			const ultimo = editor.history.undos.at(-1);
			if (ultimo && comandosDaIA.has(ultimo)) editor.undo();
			else avisar('A última mudança não é da IA. Use Ctrl+Z para as suas.', true);
		}, { icone: 'desfazer' }),
	);
}

/** Cada passo aperta mais um pouco; o primeiro em que a barra não cobre os menus é o que fica. */
const APERTOS = [[], ['me-barra-media'], ['me-barra-media', 'me-barra-justa'], ['me-duas-linhas']];

/** Janela estreita: a barra encurta os rótulos e, se ainda não couber ao lado dos menus, desce para uma linha própria. */
function ajustarLargura(barra) {
	const corpo = document.body;
	const antes = corpo.style.getPropertyValue('--me-faixa');
	const fimDosMenus = Math.max(0, ...[...document.querySelectorAll('#menubar > .menu:not(.right)')].map((m) => m.getBoundingClientRect().right));
	for (const classes of APERTOS) {
		corpo.classList.remove(...APERTOS.flat());
		corpo.classList.add(...classes);
		if (barra.getBoundingClientRect().left >= fimDosMenus + 8) break;
	}
	const faixa = corpo.classList.contains('me-duas-linhas') ? barra.offsetHeight + 'px' : '';
	corpo.style.setProperty('--me-faixa', faixa);
	if (faixa !== antes) estado.editor.signals.windowResize.dispatch(); // a vista 3D mudou de altura
}

/** Botão claro / escuro. A dica diz para onde ele leva. */
function botaoDeTema() {
	const escuro = () => document.documentElement.dataset.tema === 'escuro';
	const dica = () => (escuro() ? 'Usar o modo claro' : 'Usar o modo escuro');
	const nomear = (b) => { b.dataset.dica = dica(); b.setAttribute('aria-label', dica()); };
	const b = botao('', () => { aplicarTema(escuro() ? 'claro' : 'escuro', true); nomear(b); }, { classe: 'me-quadrado', icone: 'tema', titulo: 'Tema' });
	nomear(b);
	return b;
}

export function montarBarra() {
	const barra = elemento('div', 'me-barra');
	const botaoModo = botao('3D', alternarModo, { classe: 'me-botao-modo', icone: 'modo', titulo: 'Alternar vista 2D / 3D' });
	montarVista(botaoModo);
	botaoJogar = botao('Jogar', alternarJogo);
	botaoIa = botao('MCP', () => { painel.hidden = !painel.hidden; painel.replaceChildren(); atualizarIa(); }, { icone: 'ia', titulo: 'Ligação com a IA' });
	barra.append(botaoJogar,
		botao('', () => (menuJogar.hidden = !menuJogar.hidden), { classe: 'me-quadrado', icone: 'janela', titulo: 'Jogar em outra janela' }),
		botaoModo,
		botao('Scripts', alternarScripts, { icone: 'codigo', titulo: 'Scripts da fase' }),
		botao('Câmera', alternarCamera, { icone: 'camera', titulo: 'Câmera do jogo' }),
		botao('Luz', alternarLuz, { icone: 'luz', titulo: 'Iluminação' }),
		botao('Terreno', alternarTerreno, { icone: 'terreno', titulo: 'Construtor de terreno' }),
		botao('Efeitos', alternarEfeitos, { icone: 'efeitos', titulo: 'Efeitos e partículas' }),
		botao('Interface', alternarHud, { icone: 'interface', titulo: 'Menus e placar do jogo' }),
		botao('Animação', () => alternarAnimacao(), { icone: 'animar', titulo: 'Animar o objeto selecionado' }),
		botao('Conteúdo', alternarNavegador, { icone: 'conteudo', titulo: 'Conteúdo (Ctrl+Espaço)' }),
		botao('Plugins', alternarPlugins, { icone: 'plugins', titulo: 'Plugins do editor' }),
		botao('Atalhos', alternarAjuda, { icone: 'atalhos', titulo: 'Atalhos' }),
		botaoDeTema(),
		botaoIa);
	painel = elemento('div', 'me-vidro me-painel me-painel-ia');
	painel.hidden = true;
	menuJogar = elemento('div', 'me-vidro me-painel me-menu');
	menuJogar.hidden = true;
	menuJogar.append(
		botao('Jogar em janela', () => jogarFora(true), { icone: 'janela' }),
		botao('Jogar em nova guia', () => jogarFora(false), { icone: 'direita' }));
	window.projetoParaJogar = () => JSON.stringify({ fase: estado.fase, projeto: { ...estado.editor.toJSON(), history: undefined } });
	document.body.append(barra, painel, menuJogar);
	barra.querySelectorAll('[data-dica]').forEach((b) => b.removeAttribute('title'));
	mostrarJogar(false);

	// Refaz a conta quando a janela muda e quando a própria barra muda (nomes do projeto e da fase).
	const ajustar = () => requestAnimationFrame(() => ajustarLargura(barra));
	window.addEventListener('resize', ajustar);
	new ResizeObserver(ajustar).observe(barra);

	// O botão Play da aba Project também mantém a barra em dia.
	const { signals } = estado.editor;
	signals.startPlayer.add(() => mostrarJogar(true));
	signals.stopPlayer.add(() => mostrarJogar(false));

	atualizarIa();
	setInterval(atualizarIa, 3000);
}
