// Guia de scripts dentro do editor: o que existe e receitas prontas para inserir no código.
// Abre pelo botão "Guia" do editor de código e do painel Scripts. A versão completa fica em docs/SCRIPTS.md.
import { estado, elemento, botao, botaoFechar, avisar } from '../comum.js';
import { ICONES, icone } from './tema.js';

ICONES.ajuda ??= '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .9-1 1.700M12 17h.01"/></svg>';

const FUNCOES = [
	['init()', 'uma vez, quando o jogo começa'],
	['update( event )', 'a cada quadro; event.delta em milissegundos'],
	['keydown( event )', 'tecla apertada; event.code, como KeyE ou Space'],
	['pointerdown( event )', 'clique ou toque'],
];

const DISPONIVEL = [
	['this', 'o objeto dono do script (position, rotation, scale, visible)'],
	['scene', 'a fase; scene.getObjectByName( "nome" ) acha um objeto'],
	['jogo', 'fases, pontos e interface: jogo.proxima(), jogo.dados.pontos'],
	['THREE', 'a biblioteca three.js: vetores e matemática'],
];

const RECEITAS = [
	{
		titulo: 'Girar sem parar',
		codigo: `const GRAUS_POR_SEGUNDO = 90;

function update( event ) {
	this.rotation.y += ( GRAUS_POR_SEGUNDO * Math.PI / 180 ) * event.delta / 1000;
}
`,
	},
	{
		titulo: 'Flutuar para cima e para baixo',
		codigo: `const ALTURA = 0.3; // metros
const VELOCIDADE = 1.5;
let tempo = 0, base = null;

function update( event ) {
	if ( base === null ) base = this.position.y;
	tempo += event.delta / 1000;
	this.position.y = base + Math.sin( tempo * VELOCIDADE ) * ALTURA;
}
`,
	},
	{
		titulo: 'Reagir quando o personagem chega perto',
		codigo: `const DISTANCIA = 2; // metros
const principal = () => scene.getObjectByProperty( 'uuid', scene.userData.principal );

function update() {
	const heroi = principal();
	if ( ! heroi || heroi.position.distanceTo( this.position ) > DISTANCIA ) return;
	// o personagem chegou perto: faça algo aqui
	console.log( 'chegou perto' );
}
`,
	},
	{
		titulo: 'Somar pontos (aparecem no placar)',
		codigo: `// Um texto da interface com {pontos} mostra este valor na tela.
jogo.dados.pontos = ( jogo.dados.pontos || 0 ) + 1;
`,
	},
	{
		titulo: 'Ir para a próxima fase ou para outra',
		codigo: `jogo.proxima();
// jogo.irPara( 'Nome da fase' );
// jogo.reiniciar();
`,
	},
	{
		titulo: 'Reagir a uma tecla',
		codigo: `function keydown( event ) {
	if ( event.code !== 'KeyE' ) return;
	this.visible = ! this.visible; // liga e desliga o objeto
}
`,
	},
	{
		titulo: 'Fazer o personagem pular',
		codigo: `function keydown( event ) {
	// só funciona num objeto com física de personagem
	if ( event.code === 'Space' && this.userData.fisica?.noChao ) this.userData.fisica.pular = 6;
}
`,
	},
	{
		titulo: 'Perseguir o personagem',
		codigo: `const VELOCIDADE = 2; // metros por segundo
const principal = () => scene.getObjectByProperty( 'uuid', scene.userData.principal );

function update( event ) {
	const heroi = principal();
	if ( ! heroi ) return;
	const dx = heroi.position.x - this.position.x, dz = heroi.position.z - this.position.z;
	const distancia = Math.hypot( dx, dz );
	if ( distancia < 0.5 ) return;
	const passo = VELOCIDADE * event.delta / 1000 / distancia;
	this.position.x += dx * passo;
	this.position.z += dz * passo;
	this.rotation.y = Math.atan2( dx, dz );
}
`,
	},
];

let painel;

const editorDeCodigo = () => document.querySelector('#script .CodeMirror')?.CodeMirror ?? null;
const codigoAberto = () => document.getElementById('script')?.style.display !== 'none' && !!editorDeCodigo();

/** Coloca a receita no fim do código aberto; o editor salva sozinho. */
function inserir(codigo) {
	const cm = editorDeCodigo();
	if (!cm || !codigoAberto()) return avisar('Abra um script para inserir a receita.', true);
	const fim = cm.lineCount();
	const ultima = cm.getLine(fim - 1);
	cm.replaceRange((ultima === '' ? '' : '\n') + '\n' + codigo, { line: fim, ch: ultima.length });
	cm.focus();
	avisar('Receita inserida no fim do código.');
}

async function copiar(codigo) {
	try { await navigator.clipboard.writeText(codigo); avisar('Copiado.'); } catch { avisar('Não consegui copiar.', true); }
}

function lista(itens) {
	const l = elemento('div', 'me-guia-lista');
	for (const [nome, texto] of itens) l.append(elemento('code', 'me-guia-nome', nome), elemento('span', 'me-guia-texto', texto));
	return l;
}

function desenhar() {
	const topo = elemento('div', 'me-cabecalho');
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone('ajuda'), elemento('span', '', 'Guia de scripts'));
	topo.append(titulo, botaoFechar(alternarGuia));
	const itens = [topo];
	itens.push(elemento('div', 'me-texto', 'Um script é um conjunto de funções com nomes fixos: o motor chama cada uma na hora certa. Metros, Y para cima, ângulos em radianos.'));
	itens.push(elemento('div', 'me-subtitulo', 'Funções'), lista(FUNCOES));
	itens.push(elemento('div', 'me-subtitulo', 'O que você tem à mão'), lista(DISPONIVEL));
	itens.push(elemento('div', 'me-subtitulo', 'Receitas'));
	for (const r of RECEITAS) {
		const cartao = elemento('div', 'me-guia-receita');
		const cabeca = elemento('div', 'me-guia-cabeca');
		const acoes = elemento('span', 'me-topo-botoes');
		acoes.append(botao('Inserir', () => inserir(r.codigo), { classe: 'me-destaque', titulo: 'Coloca no fim do script aberto' }), botao('Copiar', () => copiar(r.codigo)));
		cabeca.append(elemento('span', 'me-guia-titulo', r.titulo), acoes);
		const pre = elemento('pre', 'me-guia-codigo');
		pre.textContent = r.codigo.trim();
		cartao.append(cabeca, pre);
		itens.push(cartao);
	}
	itens.push(elemento('div', 'me-texto', 'Outros recursos prontos, sem script: controle do personagem, câmera, movimento, animação, partículas e interface. A IA escreve scripts pelo MCP (salvar_script).'));
	painel.replaceChildren(...itens);
}

export function alternarGuia() {
	painel.hidden = !painel.hidden;
	if (!painel.hidden) desenhar();
}

/** Botão "Guia" no cabeçalho do editor de código (que é do editor original e já existe na página). */
function botaoNoCodigo() {
	const cabecalho = document.querySelector('#script > div');
	if (!cabecalho || cabecalho.querySelector('.me-guia-botao')) return;
	const b = botao('Guia', alternarGuia, { classe: 'me-guia-botao', icone: 'ajuda', titulo: 'Funções, o que usar e receitas' });
	cabecalho.append(b);
}

export function montarGuiaScript() {
	painel = elemento('div', 'me-vidro me-painel me-painel-guia-script');
	painel.hidden = true;
	document.body.appendChild(painel);
	botaoNoCodigo();
	estado.editor.signals.editScript.add(() => { botaoNoCodigo(); if (!painel.hidden) desenhar(); });
}
