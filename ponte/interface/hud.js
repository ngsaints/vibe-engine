// Painel "Interface": menus e placar do jogo, com a prévia por cima da vista (arraste para mover e redimensionar).
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { RemoveObjectCommand } from '../../editor/js/commands/RemoveObjectCommand.js';
import { estado, avisar, chamar, elemento, botao, executar, enviarAsset, aoMudarFases } from '../comum.js';
import { icone } from './tema.js';
import { TIPOS, ACOES_DE_CLIQUE, TECLAS, FONTES, ehTela, ehInterface, telasDa, telaDe, dentro, criarCamada } from '../runtime/hud.js';
import { MODELOS_DE_TELA, criarTela, criarItem, mudarUi, mudarClique, moverPara, reordenar, copiarAparencia } from '../acoes/hud.js';
import { duplicar } from '../acoes/cena.js';
import { alternarTerreno } from './terreno.js';
import { alternarLuz } from './luz.js';
import { alternarCamera } from './camera.js';
import { alternarFases } from './fases.js';
import { alternarScripts } from './scripts.js';

let painel, previa, camada, marca, alca, vista, abriuSozinho = false, larguraDeDesenho = 0;
const abertos = new Set(); // seções recolhidas que o usuário abriu
let telaEditada = null; // uuid da última tela mexida
let fases = [], imagens = [], fontesDosAssets = [];
let disposicao = { escala: 1, itens: [] };
const FORMATOS = { '16:9': 'Computador (16:9)', '4:3': 'Tablet (4:3)', '9:16': 'Celular em pé' };
let formato = '16:9';

const selecionado = () => (ehInterface(estado.editor.selected) ? estado.editor.selected : null);

function telaAtual() {
	const telas = telasDa(estado.editor.scene);
	const s = selecionado();
	const tela = (s && telaDe(s)) || telas.find((t) => t.uuid === telaEditada) || telas[0] || null;
	telaEditada = tela?.uuid ?? null;
	return tela;
}

// ---------- prévia na vista ----------

const ALCA = 11; // pixels
const lado = (ancora = 'centro') => ({
	x: ancora.endsWith('direita') ? -1 : 1, // para que lado o item cresce
	y: ancora.startsWith('baixo') ? -1 : 1,
});

/** O canto que redimensiona fica do lado oposto à âncora. */
function alcaDe(item) {
	const { r, d } = item, s = lado(d.ancora);
	return { x: s.x > 0 ? r.x + r.l : r.x, y: s.y > 0 ? r.y + r.a : r.y };
}

function pintarPrevia() {
	const tela = !painel.hidden && !estado.jogando ? telaAtual() : null;
	previa.hidden = !tela;
	if (!tela) return;
	// Uma "tela do jogo" no espaço que o painel deixa livre.
	const esquerda = Math.max(16, painel.getBoundingClientRect().right - vista.getBoundingClientRect().left + 16);
	const livre = { l: vista.clientWidth - esquerda - 16, a: vista.clientHeight - 116 };
	const [pl, pa] = formato.split(':').map(Number);
	const largura = Math.floor(Math.min(livre.l, (livre.a * pl) / pa)), altura = Math.floor((largura * pa) / pl);
	previa.hidden = largura < 80;
	if (previa.hidden) return;
	Object.assign(previa.style, { left: Math.round(esquerda + (livre.l - largura) / 2) + 'px', top: Math.round(44 + (livre.a - altura) / 2) + 'px', width: largura + 'px', height: altura + 'px' });
	const dpr = window.devicePixelRatio;
	larguraDeDesenho = Math.round(largura * dpr);
	disposicao = camada.desenhar(telasDa(estado.editor.scene), [tela], { largura: larguraDeDesenho, altura: Math.round(altura * dpr), cssLargura: largura, cssAltura: altura });
	const item = disposicao.itens.find((i) => i.objeto === selecionado());
	marca.hidden = !item;
	if (!item) return;
	const px = disposicao.escala / dpr; // uma unidade da interface em pixels da página
	const { r } = item;
	Object.assign(marca.style, { left: r.x * px + 'px', top: r.y * px + 'px', width: r.l * px + 'px', height: r.a * px + 'px' });
	alca.hidden = item.d.ancora === 'cheia';
	const s = lado(item.d.ancora);
	Object.assign(alca.style, { left: s.x > 0 ? '100%' : '0', top: s.y > 0 ? '100%' : '0' });
}

function ligarArraste() {
	let arraste = null;
	const ponto = (e) => {
		const area = previa.getBoundingClientRect();
		const k = larguraDeDesenho / area.width / disposicao.escala;
		return { x: (e.clientX - area.left) * k, y: (e.clientY - area.top) * k, px: k };
	};
	const consumir = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
	window.addEventListener('pointerdown', (e) => {
		if (previa.hidden || e.button !== 0 || e.target.tagName !== 'CANVAS' || !vista.contains(e.target)) return;
		const p = ponto(e);
		const atual = disposicao.itens.find((i) => i.objeto === selecionado());
		let item = null, modo = 'mover';
		if (atual && atual.d.ancora !== 'cheia') {
			const a = alcaDe(atual);
			if (Math.hypot(a.x - p.x, a.y - p.y) <= ALCA * p.px) { item = atual; modo = 'medir'; }
		}
		item ??= disposicao.itens.findLast((i) => dentro(i.r, p.x, p.y));
		if (!item) return; // fora da interface: a vista funciona como sempre
		consumir(e); // a câmera e a seleção do editor não veem este clique
		document.activeElement?.blur();
		estado.editor.select(item.objeto);
		if (item.d.ancora !== 'cheia') arraste = { item, modo, de: p, original: item.objeto.userData, moveu: false };
	}, true);
	window.addEventListener('pointermove', (e) => {
		if (!arraste) return;
		consumir(e);
		const p = ponto(e), { item, modo, de, original } = arraste;
		const dx = p.x - de.x, dy = p.y - de.y;
		if (!arraste.moveu && Math.hypot(dx, dy) < 3 * p.px) return;
		arraste.moveu = true;
		const ui = { ...original.ui }, ancora = ui.ancora ?? 'centro', s = lado(ancora);
		const meioX = !/esquerda|direita/.test(ancora), meioY = !/cima|baixo/.test(ancora);
		if (modo === 'mover') {
			ui.x = Math.round((original.ui.x ?? 0) + dx * s.x);
			ui.y = Math.round((original.ui.y ?? 0) + dy * s.y);
			if (meioX && Math.abs(ui.x) < 8) ui.x = 0; // gruda no centro
			if (meioY && Math.abs(ui.y) < 8) ui.y = 0;
		} else {
			// Centralizado, o item cresce para os dois lados.
			ui.largura = Math.max(16, Math.round(item.r.l + dx * s.x * (meioX ? 2 : 1)));
			ui.altura = Math.max(12, Math.round(item.r.a + dy * s.y * (meioY ? 2 : 1)));
		}
		item.objeto.userData = { ...original, ui };
		pintarPrevia();
	}, true);
	window.addEventListener('pointerup', (e) => {
		if (!arraste) return;
		consumir(e);
		const { item, original, moveu } = arraste;
		arraste = null;
		if (!moveu) return;
		const final = item.objeto.userData;
		item.objeto.userData = original; // o comando precisa ver o valor de antes
		executar([new SetValueCommand(estado.editor, item.objeto, 'userData', final)], `interface: ${item.objeto.name}`, false);
		desenhar();
	}, true);
}

// ---------- painel ----------

function tentar(fn) {
	try { fn(); } catch (e) { avisar(e.message, true); }
	desenhar();
}

function linha(rotulo, controle) {
	const l = elemento('label', 'me-linha');
	l.append(elemento('span', '', rotulo), controle);
	return l;
}

function selecao(opcoes, atual, aoMudar) {
	const s = elemento('select', 'me-campo');
	for (const [valor, texto] of opcoes) s.add(new Option(texto, valor, false, valor === atual));
	s.addEventListener('change', () => tentar(() => aoMudar(s.value)));
	return s;
}

const simNao = (atual, aoMudar) => selecao([['sim', 'Sim'], ['nao', 'Não']], atual ? 'sim' : 'nao', (v) => aoMudar(v === 'sim'));

function entrada(valor, aoMudar, tipo = 'input') {
	const i = elemento(tipo, 'me-campo');
	i.value = valor ?? '';
	i.addEventListener('change', () => tentar(() => aoMudar(i.value)));
	return i;
}

function numero(valor, aoMudar) {
	return entrada(valor, (texto) => {
		const n = Number(texto.replace(',', '.'));
		if (texto.trim() && !Number.isFinite(n)) throw new Error('Número inválido.');
		aoMudar(texto.trim() ? n : null); // vazio volta ao padrão
	});
}

function dupla(a, b) {
	const caixa = elemento('span', 'me-dupla');
	caixa.append(a, b);
	return caixa;
}

const subtitulo = (texto) => elemento('div', 'me-subtitulo', texto);

/** Seção recolhida: o que é para quem quer ir além. */
function dobra(chave, titulo, itens) {
	const d = elemento('details', 'me-dobra');
	d.open = abertos.has(chave);
	d.append(elemento('summary', '', titulo), ...itens);
	d.addEventListener('toggle', () => (d.open ? abertos.add(chave) : abertos.delete(chave)));
	return d;
}

function comBotao(controle, ...botoes) {
	const caixa = elemento('span', 'me-com-botao');
	caixa.append(controle, ...botoes);
	return caixa;
}

/** Cor com botão para voltar à padrão. */
function cor(rotulo, objeto, chave, padrao) {
	const d = objeto.userData.ui;
	const i = entrada('', (v) => mudarUi(objeto, { [chave]: v }));
	i.type = 'color';
	i.value = /^#[0-9a-f]{6}$/i.test(d[chave] ?? '') ? d[chave] : padrao;
	return linha(rotulo, comBotao(i, ...(d[chave] ? [botao('', () => tentar(() => mudarUi(objeto, { [chave]: '' })), { classe: 'me-quadrado', icone: 'desfazer', titulo: 'Voltar à cor padrão' })] : [])));
}

/** Arquivo dos assets (imagem ou fonte), com o botão de trazer um do computador. */
function arquivo(rotulo, objeto, chave, opcoes, aceita) {
	const atual = objeto.userData.ui[chave] ?? '';
	if (atual && !opcoes.some(([v]) => v === atual)) opcoes = [...opcoes, [atual, atual]];
	const seletor = elemento('input');
	seletor.type = 'file';
	seletor.hidden = true;
	seletor.accept = aceita;
	seletor.addEventListener('change', async () => {
		if (!seletor.files[0]) return;
		try {
			const nome = await enviarAsset(seletor.files[0]);
			await listar();
			tentar(() => mudarUi(objeto, { [chave]: nome }));
		} catch (e) { avisar(e.message, true); }
	});
	const l = linha(rotulo, comBotao(selecao(opcoes, atual, (v) => mudarUi(objeto, { [chave]: v })), botao('', () => seletor.click(), { classe: 'me-quadrado', icone: 'pacote', titulo: 'Importar do computador' })));
	l.append(seletor);
	return l;
}

const imagem = (rotulo, objeto, chave, vazio = '(nenhuma)') => arquivo(rotulo, objeto, chave, [['', vazio], ...imagens.map((n) => [n, n])], '.png,.jpg,.jpeg,.webp');
const fonte = (rotulo, objeto, vazio) => arquivo(rotulo, objeto, 'fonte', [['', vazio], ...Object.entries(FONTES), ...fontesDosAssets.map((n) => [n, n])], '.ttf,.otf,.woff,.woff2');

function opacidade(objeto) {
	const d = objeto.userData.ui;
	const i = elemento('input');
	Object.assign(i, { type: 'range', min: 0.05, max: 1, step: 0.05, value: d.opacidade ?? (d.tipo === 'painel' && !d.imagem ? 0.78 : 1) });
	i.addEventListener('change', () => tentar(() => mudarUi(objeto, { opacidade: Number(i.value) })));
	return linha('Opacidade', i);
}

/** "Ao clicar" e o alvo: serve para botões da interface e para objetos 3D. */
function camposDeAcao(dados, aoMudar) {
	const acao = dados?.acao ?? 'nenhuma';
	const itens = [linha('Ao clicar', selecao(Object.entries(ACOES_DE_CLIQUE), acao, (v) => aoMudar({ acao: v, alvo: '' })))];
	const comAlvo = { fase: 'Fase', jogar: 'Em qual fase', abrir: 'Tela', fechar: 'Tela' }[acao];
	if (!comAlvo) return itens;
	const nomes = acao === 'abrir' || acao === 'fechar' ? telasDa(estado.editor.scene).map((t) => t.name) : fases.map((f) => f.nome);
	const vazio = { jogar: 'Esta (só fecha o menu)', fechar: 'A do botão' }[acao] ?? 'Escolha...';
	if (dados.alvo && !nomes.includes(dados.alvo)) nomes.push(dados.alvo);
	itens.push(linha(comAlvo, selecao([['', vazio], ...nomes.map((n) => [n, n])], dados.alvo ?? '', (alvo) => aoMudar({ alvo }))));
	return itens;
}

/** Seção do painel do objeto 3D (menus 3D e portas clicáveis). */
export function secaoDeClique(objeto, redesenhar) {
	if (!fases.length) listar().then(redesenhar);
	const mudar = (m) => { mudarClique(objeto, m.acao === 'nenhuma' ? { acao: '' } : m); redesenhar(); };
	const titulo = elemento('div', 'me-subtitulo me-com-icone');
	titulo.append(icone('clique'), elemento('span', '', 'Clique no jogo'));
	return [titulo, ...camposDeAcao(objeto.userData.clique, mudar)];
}

function camposDaTela(tela) {
	const d = tela.userData.ui;
	return [
		linha('Nome', entrada(tela.name, (v) => v.trim() && renomear(tela, v.trim()))),
		linha('Aparece ao começar', simNao(d.inicio !== false, (inicio) => mudarUi(tela, { inicio }))),
		linha('Pausa o jogo', simNao(!!d.pausa, (pausa) => mudarUi(tela, { pausa }))),
		linha('Escolher no teclado', simNao(!!d.menu, (menu) => mudarUi(tela, { menu }))),
		linha('Tecla que abre', selecao(Object.entries(TECLAS), d.tecla ?? '', (tecla) => mudarUi(tela, { tecla }))),
		fonte('Fonte da tela', tela, 'Padrão'),
		elemento('div', 'me-texto', d.tecla === 'Escape' ? 'No editor, Esc para o jogo: teste o menu com P. No jogo publicado valem as duas.' : 'Em scripts: jogo.abrir(\'' + tela.name + '\') e jogo.fechar(\'' + tela.name + '\').'),
		dobra('css', 'CSS próprio (avançado)', cssDaTela(tela)),
	];
}

function cssDaTela(tela) {
	const campo = entrada(tela.userData.ui.css, (css) => mudarUi(tela, { css }), 'textarea');
	campo.classList.add('me-codigo-campo');
	campo.spellcheck = false;
	campo.placeholder = '#titulo {\n  letter-spacing: 6px;\n  text-transform: uppercase;\n}\n\n.botao:hover {\n  scale: 1.04;\n}';
	return [campo, elemento('div', 'me-texto', 'Vale para os itens: #nome, .botao, .texto, .painel, .barra, .imagem ou a sua classe. Arquivos: url(asset:fundo.png). A mudança entra ao sair do campo.')];
}

function renomear(objeto, nome) {
	const antes = objeto.name;
	executar([new SetValueCommand(estado.editor, objeto, 'name', nome)], `renomear ${antes}`, false);
}

/** Telas e itens em que este pode entrar (nunca ele mesmo ou o que está dentro dele). */
function destinos(objeto) {
	const lista = [];
	const descer = (o, nivel) => {
		if (o === objeto || !o.userData.ui) return;
		lista.push([o.uuid, '\u00a0'.repeat(nivel * 3) + o.name]);
		o.children.forEach((f) => descer(f, nivel + 1));
	};
	telasDa(estado.editor.scene).forEach((t) => descer(t, 0));
	return lista;
}

function camposDoItem(objeto) {
	const d = objeto.userData.ui;
	const mudar = (m) => mudarUi(objeto, m);
	const cheia = d.ancora === 'cheia';
	const comFundo = d.tipo === 'painel' || d.tipo === 'botao';
	const comLetra = !!TIPOS[d.tipo].tamanho;
	const itens = [linha('Nome', entrada(objeto.name, (v) => v.trim() && renomear(objeto, v.trim())))];
	if (['texto', 'botao', 'barra'].includes(d.tipo)) itens.push(linha('Texto', entrada(d.texto, (texto) => mudar({ texto }), 'textarea')));
	if (d.tipo === 'texto') itens.push(elemento('div', 'me-texto', '{pontos} mostra jogo.dados.pontos; {fase}, o nome da fase.'));
	if (d.tipo === 'botao') itens.push(...camposDeAcao(d, mudar), linha('Destaque', selecao([['normal', 'Normal'], ['principal', 'Principal']], d.estilo ?? 'normal', (estilo) => mudar({ estilo }))));
	if (d.tipo === 'barra') itens.push(
		linha('Valor (jogo.dados)', entrada(d.valor, (valor) => mudar({ valor: valor.trim() }))),
		linha('Máximo', numero(d.maximo ?? 100, (maximo) => mudar({ maximo }))));
	if (d.tipo === 'imagem') itens.push(imagem('Figura', objeto, 'imagem'));

	const ancoras = elemento('span', 'me-ancoras');
	for (const a of ['cima-esquerda', 'cima', 'cima-direita', 'esquerda', 'centro', 'direita', 'baixo-esquerda', 'baixo', 'baixo-direita']) {
		const b = elemento('button', 'me-ancora' + ((d.ancora ?? 'centro') === a ? ' me-escolhida' : ''));
		b.type = 'button';
		b.title = a.replace('-', ' ');
		b.setAttribute('aria-label', 'Âncora ' + b.title);
		b.addEventListener('click', () => tentar(() => mudar({ ancora: a, x: a === 'centro' ? 0 : 24, y: a === 'centro' ? 0 : 24 })));
		ancoras.append(b);
	}
	itens.push(
		subtitulo('Posição e tamanho'),
		linha('Preso em', ancoras),
		linha('Preencher tudo', simNao(cheia, (sim) => mudar({ ancora: sim ? 'cheia' : 'centro', x: 0, y: 0 }))),
		linha(cheia ? 'Margem x, y' : 'Distância x, y', dupla(numero(d.x ?? 0, (x) => mudar({ x })), numero(d.y ?? 0, (y) => mudar({ y })))));
	if (!cheia) {
		const medida = disposicao.itens.find((i) => i.objeto === objeto)?.r;
		itens.push(linha('Largura, altura', dupla(
			numero(Math.round(d.largura ?? medida?.l ?? TIPOS[d.tipo].largura), (largura) => mudar({ largura })),
			numero(Math.round(d.altura ?? medida?.a ?? TIPOS[d.tipo].altura ?? 40), (altura) => mudar({ altura })))));
	}
	const ordem = elemento('div', 'me-lados');
	ordem.append(
		botao('Para trás', () => tentar(() => reordenar(objeto, -1)), { icone: 'cima', titulo: 'Sobe na lista: desenhado antes' }),
		botao('Para frente', () => tentar(() => reordenar(objeto, 1)), { icone: 'baixo', titulo: 'Desce na lista: fica por cima' }));
	itens.push(linha('Dentro de', selecao(destinos(objeto), objeto.parent.uuid, (uuid) => moverPara(objeto, estado.editor.scene.getObjectByProperty('uuid', uuid)))), ordem);

	itens.push(subtitulo('Aparência'));
	if (comLetra) itens.push(
		linha('Tamanho da letra', numero(d.tamanho ?? TIPOS[d.tipo].tamanho, (tamanho) => mudar({ tamanho }))),
		fonte('Fonte', objeto, 'A da tela'),
		linha('Peso', selecao([['', 'Automático'], ['400', 'Normal'], ['600', 'Médio'], ['800', 'Negrito']], String(d.peso ?? ''), (v) => mudar({ peso: v ? Number(v) : '' }))));
	if (d.tipo === 'texto') itens.push(linha('Alinhar', selecao([['', 'Pela âncora'], ['esquerda', 'Esquerda'], ['centro', 'Centro'], ['direita', 'Direita']], d.alinhar ?? '', (alinhar) => mudar({ alinhar }))));
	if (d.tipo !== 'imagem') itens.push(cor(d.tipo === 'texto' ? 'Cor' : d.tipo === 'barra' ? 'Cor do preenchimento' : 'Cor do fundo', objeto, 'cor', { painel: '#121316', texto: '#ecebe7', botao: d.estilo === 'principal' ? '#ecebe7' : '#1e1f23', barra: '#e0a04a' }[d.tipo]));
	if (d.tipo === 'botao' || d.tipo === 'barra') itens.push(cor('Cor do texto', objeto, 'corTexto', d.estilo === 'principal' ? '#17181b' : '#ecebe7'));
	itens.push(opacidade(objeto));
	if (d.tipo !== 'texto') itens.push(
		linha('Cantos arredondados', numero(d.cantos ?? { painel: cheia ? 0 : 14, botao: 10, barra: Math.round((d.altura ?? 24) / 2), imagem: 0 }[d.tipo], (cantos) => mudar({ cantos }))),
		linha('Borda (espessura)', numero(d.borda ?? (d.tipo === 'imagem' || cheia ? 0 : 1), (borda) => mudar({ borda }))),
		cor('Cor da borda', objeto, 'corBorda', '#4a4b4f'));
	if (comFundo) {
		itens.push(imagem('Imagem de fundo', objeto, 'imagem'));
		if (d.imagem) itens.push(linha('Bordas fixas (9-slice)', numero(d.fatias ?? 0, (fatias) => mudar({ fatias: fatias || null }))));
	}
	if (d.tipo === 'botao') itens.push(
		botao('Usar esta aparência nos outros botões', () => tentar(() => avisar(`Aparência copiada para ${copiarAparencia(objeto)} botão(ões)`)), { classe: 'me-largo', icone: 'duplicar' }),
		dobra('estados', 'Estados do botão', [
			cor('Cor sob o ponteiro', objeto, 'corSobre', '#3a3b40'),
			cor('Cor ao apertar', objeto, 'corApertado', '#2a2b30'),
			...(d.imagem ? [imagem('Imagem sob o ponteiro', objeto, 'imagemSobre', 'A mesma'), imagem('Imagem ao apertar', objeto, 'imagemApertado', 'A mesma')] : []),
			linha('Desativado', simNao(!!d.desativado, (desativado) => mudar({ desativado: desativado || null }))),
		]));
	itens.push(
		dobra('avancado', 'Avançado', [
			linha('Classe CSS', entrada(d.classe, (classe) => mudar({ classe: classe.trim() }))),
			elemento('div', 'me-texto', `O CSS fica na tela, em CSS próprio. Em scripts, jogo.elemento('${objeto.name}') devolve o elemento HTML.`),
		]),
		linha('Visível', simNao(objeto.visible, (v) => executar([new SetValueCommand(estado.editor, objeto, 'visible', v)], objeto.name, false))));
	return itens;
}

function arvore(telas) {
	const lista = elemento('div', 'me-arvore');
	const s = selecionado();
	const acrescentar = (o, nivel) => {
		const d = o.userData.ui;
		if (!d) return;
		const b = elemento('button', 'me-item' + (o === s || (!s && o.uuid === telaEditada) ? ' me-escolhida' : '') + (nivel && !o.visible ? ' me-oculto' : ''));
		b.type = 'button';
		b.style.paddingLeft = 10 + nivel * 16 + 'px';
		const nome = d.tipo === 'tela' ? (d.pausa ? 'pausa' : 'interface') : d.tipo;
		b.append(icone(nome), elemento('span', 'me-item-texto', o.name), elemento('span', 'me-detalhe', d.tipo === 'tela' ? (d.inicio === false ? 'fechada' : 'no começo') : TIPOS[d.tipo]?.nome ?? d.tipo));
		b.addEventListener('click', () => { telaEditada = telaDe(o)?.uuid; estado.editor.select(o); });
		lista.append(b);
		for (const f of o.children) acrescentar(f, nivel + 1);
	};
	telas.forEach((t) => acrescentar(t, 0));
	return lista;
}

function desenhar() {
	if (painel.hidden) return pintarPrevia();
	const { editor } = estado;
	const telas = telasDa(editor.scene);
	const tela = telaAtual();
	pintarPrevia(); // antes: as medidas do item selecionado vêm da disposição
	const topo = elemento('div', 'me-cabecalho');
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone('interface'), elemento('span', '', 'Interface do jogo'));
	topo.append(titulo, botao('', alternarHud, { classe: 'me-quadrado me-mais', icone: 'fechar', titulo: 'Fechar' }));
	const modelos = elemento('div', 'me-ferramentas');
	for (const [id, m] of Object.entries(MODELOS_DE_TELA)) modelos.append(botao(m.nome.replace('Menu principal', 'Principal').replace('Tela vazia', 'Vazia'), () => tentar(() => { telaEditada = criarTela(id, undefined, false).uuid; }), { classe: 'me-bloco', icone: m.icone, titulo: 'Criar: ' + m.nome }));
	const itens = [topo];
	if (!tela) itens.push(elemento('div', 'me-texto', 'Menus e placar aparecem por cima do jogo. Comece por um modelo pronto:'), modelos);
	else {
		const s = selecionado();
		const alvo = s && telaDe(s) === tela ? s : tela;
		// Itens novos entram no painel selecionado; se for outro item, ao lado dele.
		const dono = alvo === tela || alvo.userData.ui.tipo === 'painel' ? alvo : alvo.parent;
		const novos = elemento('div', 'me-itens');
		for (const [tipo, t] of Object.entries(TIPOS)) novos.append(botao(t.nome, () => tentar(() => criarItem(dono, tipo)), { classe: 'me-bloco', icone: tipo, titulo: `Adicionar ${t.nome.toLowerCase()} em ${dono.name}` }));
		const rodape = elemento('div', 'me-lados');
		rodape.append(
			botao('Duplicar', () => tentar(() => { telaEditada = telaDe(duplicar(alvo, { daIA: false }))?.uuid; }), { icone: 'duplicar' }),
			botao('Excluir', () => tentar(() => executar([new RemoveObjectCommand(editor, alvo)], `remover ${alvo.name}`, false)), { icone: 'lixeira' }));
		itens.push(
			arvore(telas),
			linha('Prévia', selecao(Object.entries(FORMATOS), formato, (v) => (formato = v))),
			subtitulo('Adicionar em ' + dono.name), novos,
			subtitulo(ehTela(alvo) ? 'Esta tela' : TIPOS[alvo.userData.ui.tipo]?.nome ?? 'Item'),
			...(ehTela(alvo) ? camposDaTela(alvo) : camposDoItem(alvo)),
			rodape,
			elemento('div', 'me-texto', 'Na moldura da vista, arraste para mover; o quadradinho no canto redimensiona. Aperte Jogar para testar.'),
			subtitulo('Nova tela'), modelos);
	}
	const rolagem = painel.scrollTop;
	painel.replaceChildren(...itens);
	painel.scrollTop = rolagem;
}

async function listar() {
	const [jogo, assets] = await Promise.all([chamar('/api/fases').catch(() => null), chamar('/api/assets').catch(() => null)]);
	if (jogo) fases = jogo.fases;
	if (!assets) return;
	imagens = assets.assets.filter((a) => a.tipo === 'imagem').map((a) => a.nome);
	fontesDosAssets = assets.assets.filter((a) => a.tipo === 'fonte').map((a) => a.nome);
}

/** Os painéis da esquerda ocupam o mesmo lugar. */
function fecharOutros() {
	for (const [classe, alternar] of [['.me-painel-terreno', alternarTerreno], ['.me-painel-luz', alternarLuz], ['.me-painel-camera', alternarCamera], ['.me-painel-fases', alternarFases], ['.me-painel-scripts', alternarScripts]]) {
		const p = document.querySelector(classe);
		if (p && !p.hidden) alternar();
	}
}

export function alternarHud() {
	painel.hidden = !painel.hidden;
	abriuSozinho = false;
	document.body.classList.toggle('me-hud-aberto', !painel.hidden);
	if (!painel.hidden) {
		fecharOutros();
		listar().then(desenhar);
	}
	desenhar();
}

export function montarHud() {
	painel = elemento('div', 'me-vidro me-painel me-painel-hud');
	painel.hidden = true;
	vista = document.getElementById('viewport');
	previa = elemento('div', 'me-hud-previa');
	previa.hidden = true;
	camada = criarCamada({ editando: true });
	marca = elemento('div', 'me-hud-marca');
	alca = elemento('span', 'me-hud-alca');
	marca.append(alca);
	previa.append(camada.elemento, marca);
	vista.appendChild(previa);
	document.body.appendChild(painel);
	ligarArraste();
	const { signals } = estado.editor;
	signals.objectSelected.add((objeto) => {
		if (estado.jogando || estado.semAbrirPaineis) return;
		if (ehInterface(objeto)) {
			if (painel.hidden) { alternarHud(); abriuSozinho = true; }
		} else if (objeto && abriuSozinho && !painel.hidden) alternarHud();
		desenhar();
	});
	for (const sinal of [signals.objectChanged, signals.objectAdded, signals.objectRemoved, signals.historyChanged, signals.editorCleared]) sinal.add(() => { if (painel.contains(document.activeElement)) pintarPrevia(); else desenhar(); });
	aoMudarFases.ouvir(() => { telaEditada = null; listar().then(desenhar); desenhar(); });
	signals.startPlayer.add(() => { if (!painel.hidden) alternarHud(); });
	signals.stopPlayer.add(() => setTimeout(pintarPrevia, 0));
	new ResizeObserver(() => pintarPrevia()).observe(vista);
	window.addEventListener('me-hud-asset', pintarPrevia);
}
