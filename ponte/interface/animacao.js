// Janela "Animação": linha do tempo com quadros-chave (como a janela Animation da Unity) e a folha de sprites.
// Enquanto ela está aberta, o objeto aparece posado no tempo escolhido; o arquivo da fase guarda sempre a pose
// de descanso (editor.toJSON é interceptado), e ao fechar tudo volta ao lugar.
import * as THREE from 'three';
import { estado, avisar, elemento, botao, botaoFechar, definirBotao, aoMudarFases, urlAsset } from '../comum.js';
import { icone } from './tema.js';
import { partesDe, temEsqueleto, noDe, lerNome, ler, escrever, afastamento, chavesDe, alterarTrilha, comChave, semChave, comAjustes, comSuavidade, novoClipe, guardarPose, restaurarPose, posar, PROPRIEDADES, MESMO_TEMPO } from '../runtime/clipes.js';
import { QUANDO, quandoToca, salvarClipe, removerClipe, alvoDe } from '../acoes/animacao.js';
import { mudarSprite } from '../acoes/sprites.js';
import { aplicarQuadro, primeiroQuadro } from '../runtime/sprites.js';
import { alternarNavegador } from './navegador-assets.js';

const QUADRO = 1 / 30; // o cursor anda de quadro em quadro
const LINHA = 22, ROTULOS = 150, REGUA = 22;
const DE_COMANDO = { SetPositionCommand: 'position', SetRotationCommand: 'quaternion', SetScaleCommand: 'scale' };

let painel, corpo, topo, linhaDoTempo, relogio, botaoTocar;
let alvo = null; // o objeto animado (null com a janela fechada)
let parte = null, nomeDoClipe = null, tempo = 0, tocando = false, gravando = true, aba = 'movimento';
let pose = [], chaveEscolhida = null, serializarOriginal = null, vistos = new WeakSet(), antes = 0;

const clipe = () => alvo?.animations.find((c) => c.name === nomeDoClipe) ?? null;
const arredondar = (t) => Math.round(Math.max(0, t) / QUADRO) * QUADRO;
const segundos = (t) => t.toFixed(2).replace('.', ',') + ' s';
const redesenharVista = () => estado.editor.signals.cameraChanged.dispatch(estado.editor.camera);

/** Do objeto selecionado até o que está na raiz da cena: é ele que se anima. */
function raizDe(objeto) {
	const { editor } = estado;
	if (!objeto || objeto === editor.scene || objeto.isCamera || objeto.userData.ui) return null;
	let o = objeto;
	while (o.parent && o.parent !== editor.scene) o = o.parent;
	return o.parent ? o : null;
}

const dentroDoAlvo = (o) => { for (; o; o = o.parent) if (o === alvo) return true; return false; };

// ---------- pose ----------

function posarAgora() {
	if (!alvo) return;
	posar(alvo, pose, aba === 'movimento' ? clipe() : null, tempo);
	alvo.updateMatrixWorld(true);
	redesenharVista();
}

/** Devolve o objeto ao descanso; a função devolvida repõe a pose (usada pelas ações da IA e ao salvar). */
function soltarPose() {
	restaurarPose(pose);
	return () => {
		if (!alvo) return;
		pose = guardarPose(alvo);
		posarAgora();
	};
}

function pegar(objeto) {
	const { editor } = estado;
	alvo = objeto;
	parte = editor.selected && dentroDoAlvo(editor.selected) ? editor.selected : objeto;
	pose = guardarPose(objeto);
	nomeDoClipe = objeto.animations.some((c) => c.name === nomeDoClipe) ? nomeDoClipe : objeto.animations[0]?.name ?? null;
	aba = objeto.isSprite && !objeto.animations.length ? 'quadros' : 'movimento';
	tempo = 0;
	chaveEscolhida = null;
	// Quem salva a fase, joga ou fotografa vê o objeto em descanso, não na pose da prévia.
	serializarOriginal = editor.toJSON;
	editor.toJSON = function (...args) {
		const atual = guardarPose(alvo);
		const por = (p) => { restaurarPose(p); alvo.updateMatrixWorld(true); }; // o arquivo guarda as matrizes
		por(pose);
		try { return serializarOriginal.apply(this, args); } finally { por(atual); }
	};
	vistos = new WeakSet([...editor.history.undos, ...editor.history.redos]);
	estado.semPose = soltarPose;
}

/** restaurar: false quando a cena já foi trocada. */
function largar(restaurar = true) {
	if (!alvo) return;
	tocando = false;
	if (restaurar) { restaurarPose(pose); alvo.updateMatrixWorld(true); }
	estado.editor.toJSON = serializarOriginal;
	delete estado.semPose;
	alvo = parte = null;
	redesenharVista();
}

// ---------- gravar ----------

/** Põe uma chave no clipe para uma propriedade de um nó, com o valor que ele tem agora. */
function comChaveDe(base, no, propriedade, valor) {
	const raiz = no === alvo;
	const descanso = pose.find((p) => p.no === no);
	const repouso = propriedade === 'position' ? descanso.p : propriedade === 'quaternion' ? descanso.q : propriedade === 'scale' ? descanso.s : [descanso.g];
	const guardado = raiz ? afastamento(propriedade, valor, repouso) : valor;
	const inicial = raiz ? PROPRIEDADES[propriedade].neutro : repouso.slice();
	return alterarTrilha(base, alvoDe(alvo, no), propriedade, (chaves) => {
		// A primeira chave de uma trilha, longe do começo, parte do descanso.
		if (!chaves.length && tempo > MESMO_TEMPO) chaves = [{ t: 0, v: inicial }];
		return comChave(chaves, tempo, guardado);
	});
}

function exigirClipe() {
	if (clipe()) return clipe();
	const novo = novoClipe(nomeLivre('animacao'), 1);
	nomeDoClipe = novo.name;
	return novo;
}

function nomeLivre(base) {
	let nome = base;
	for (let n = 2; alvo.animations.some((c) => c.name === nome); n++) nome = `${base}_${n}`;
	return nome;
}

function guardar(novo, opcoes = {}) {
	const existia = alvo.animations.some((c) => c.name === (opcoes.antes ?? novo.name));
	nomeDoClipe = novo.name;
	salvarClipe(alvo, novo, { ...(existia ? {} : { quando: 'sempre' }), ...opcoes });
}

/** Grava posição, giro e tamanho da parte escolhida no tempo do cursor. */
function gravarTudo() {
	if (!parte) return;
	let novo = exigirClipe();
	const propriedades = parte === alvo && parte.isSprite ? ['position', 'material.rotation', 'scale'] : ['position', 'quaternion', 'scale'];
	for (const p of propriedades) novo = comChaveDe(novo, parte, p, ler(parte, p));
	guardar(novo);
}

function apagarChave() {
	const c = clipe();
	const escolhida = chaveEscolhida ?? (parte && { alvo: parte === alvo ? '' : partesDe(alvo).find((p) => p.no === parte)?.alvo, t: tempo });
	if (!c || !escolhida) return;
	let novo = c;
	for (const trilha of c.tracks) {
		const n = lerNome(trilha);
		if (n.alvo === escolhida.alvo && PROPRIEDADES[n.propriedade]) novo = alterarTrilha(novo, n.alvo, n.propriedade, (chaves) => semChave(chaves, escolhida.t));
	}
	chaveEscolhida = null;
	guardar(comAjustes(novo, { duracao: c.duration }));
}

function moverChave(alvoDaTrilha, de, para) {
	const c = clipe();
	let novo = c;
	for (const trilha of c.tracks) {
		const n = lerNome(trilha);
		if (n.alvo !== alvoDaTrilha || !PROPRIEDADES[n.propriedade]) continue;
		novo = alterarTrilha(novo, n.alvo, n.propriedade, (chaves) => {
			const movida = chaves.find((k) => Math.abs(k.t - de) <= MESMO_TEMPO);
			return movida ? comChave(semChave(chaves, de), para, movida.v) : chaves;
		});
	}
	chaveEscolhida = { alvo: alvoDaTrilha, t: para };
	tempo = para;
	guardar(novo);
}

/** O editor terminou de mover, girar ou redimensionar algo (ou desfez): vira chave ou muda o descanso. */
function aoMudarHistorico(comando) {
	if (!alvo) return;
	const { editor } = estado;
	const novoDeAgora = comando && editor.history.undos.at(-1) === comando && !editor.history.redos.length && !vistos.has(comando);
	if (comando) vistos.add(comando);
	const propriedade = comando && DE_COMANDO[comando.type];
	const no = comando?.object;
	if (propriedade && no && dentroDoAlvo(no)) {
		const p = no === alvo && no.isSprite && propriedade === 'quaternion' ? null : propriedade;
		// No instante zero, mover o objeto inteiro é mudar o lugar dele: a animação vai junto.
		const eLugar = no === alvo && tempo <= MESMO_TEMPO;
		if (novoDeAgora && p && gravando && !eLugar && aba === 'movimento') {
			const valor = ler(no, p);
			editor.history.undos.pop(); // o movimento vira a chave, num passo só de desfazer
			try { guardar(comChaveDe(exigirClipe(), no, p, valor)); } catch (e) { avisar(e.message, true); }
		} else {
			const descanso = pose.find((x) => x.no === no);
			if (descanso) descanso[{ position: 'p', quaternion: 'q', scale: 's' }[propriedade]] = ler(no, propriedade);
		}
	}
	if (!alvo.parent) return fecharAnimacao();
	if (!clipe()) nomeDoClipe = alvo.animations[0]?.name ?? null;
	posarAgora();
	desenhar();
}

// ---------- tocar ----------

function laco(agora) {
	if (!tocando || !alvo) return;
	const c = clipe();
	if (!c) return parar();
	tempo += Math.min((agora - antes) / 1000, 0.1);
	antes = agora;
	if (tempo > c.duration) {
		if (c.userData.repetir === false) { tempo = c.duration; tocando = false; atualizarTocar(); }
		else tempo %= c.duration || 1;
	}
	posarAgora();
	desenharLinhaDoTempo();
	requestAnimationFrame(laco);
}

const atualizarTocar = () => botaoTocar && definirBotao(botaoTocar, tocando ? 'Pausar' : 'Tocar', tocando ? 'pausa' : 'jogar');

function tocar() {
	if (!clipe()) return avisar('Grave uma chave primeiro.', true);
	tocando = !tocando;
	if (tocando) {
		if (tempo >= clipe().duration - MESMO_TEMPO) tempo = 0;
		antes = performance.now();
		requestAnimationFrame(laco);
	}
	atualizarTocar();
}

function parar() {
	tocando = false;
	tempo = 0;
	posarAgora();
	atualizarTocar();
	desenharLinhaDoTempo();
}

// ---------- linha do tempo ----------

/** Uma linha por parte animada, mais a da parte escolhida (para dar o primeiro quadro). */
function linhas() {
	const c = clipe();
	const mapa = new Map();
	for (const trilha of c?.tracks ?? []) {
		const { alvo: a, propriedade } = lerNome(trilha);
		if (!PROPRIEDADES[propriedade]) continue;
		if (!mapa.has(a)) mapa.set(a, []);
		for (const k of chavesDe(trilha)) if (!mapa.get(a).some((t) => Math.abs(t - k.t) <= MESMO_TEMPO)) mapa.get(a).push(k.t);
	}
	const daParte = parte && (parte === alvo ? '' : partesDe(alvo).find((p) => p.no === parte)?.alvo);
	if (daParte !== undefined && !mapa.has(daParte)) mapa.set(daParte, []);
	return [...mapa].map(([a, tempos]) => ({ alvo: a, no: noDe(alvo, a), tempos, escolhida: a === daParte }));
}

const fim = () => Math.max(clipe()?.duration ?? 1, 0.5);
const larguraUtil = () => linhaDoTempo.clientWidth - ROTULOS - 28; // folga para a chave do fim não ser cortada
const xDe = (t) => ROTULOS + 8 + (t / fim()) * larguraUtil();
const tempoDe = (x) => Math.min(fim(), arredondar(((x - ROTULOS - 8) / larguraUtil()) * fim()));

function desenharLinhaDoTempo() {
	if (!linhaDoTempo?.isConnected || !alvo) return;
	const lista = linhas();
	const dpr = window.devicePixelRatio;
	const l = linhaDoTempo.clientWidth, a = Math.max(linhaDoTempo.parentElement.clientHeight, REGUA + lista.length * LINHA + 6);
	if (!l) return;
	linhaDoTempo.style.height = a + 'px';
	linhaDoTempo.width = l * dpr;
	linhaDoTempo.height = a * dpr;
	const g = linhaDoTempo.getContext('2d');
	g.scale(dpr, dpr);
	const estilo = getComputedStyle(document.documentElement);
	const cor = (n) => estilo.getPropertyValue(n).trim();
	g.font = '500 11px Inter, "Segoe UI", system-ui, sans-serif';
	g.textBaseline = 'middle';
	// régua
	const passo = [0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60].find((p) => (p / fim()) * larguraUtil() >= 46) ?? 60;
	g.fillStyle = cor('--me-suave');
	g.strokeStyle = cor('--me-linha');
	for (let t = 0; t <= fim() + 1e-6; t += passo) {
		const x = xDe(t);
		g.beginPath(); g.moveTo(x, REGUA - 5); g.lineTo(x, a); g.stroke();
		g.textAlign = 'center';
		g.fillText(String(Math.round(t * 100) / 100).replace('.', ','), x, 9);
	}
	g.textAlign = 'left';
	lista.forEach((linha, i) => {
		const y = REGUA + i * LINHA;
		if (linha.escolhida) { g.fillStyle = cor('--me-destaque-suave'); g.fillRect(0, y, l, LINHA); }
		g.beginPath(); g.moveTo(0, y + LINHA); g.lineTo(l, y + LINHA); g.stroke();
		g.fillStyle = cor('--me-texto');
		g.save(); g.beginPath(); g.rect(0, y, ROTULOS, LINHA); g.clip();
		g.fillText(linha.no === alvo ? 'Objeto inteiro' : linha.no?.name || 'parte ausente', 10, y + LINHA / 2);
		g.restore();
		for (const t of linha.tempos) {
			const x = xDe(t), meio = y + LINHA / 2;
			const marcada = chaveEscolhida && chaveEscolhida.alvo === linha.alvo && Math.abs(chaveEscolhida.t - t) <= MESMO_TEMPO;
			g.fillStyle = cor(marcada ? '--me-destaque' : '--me-texto');
			g.beginPath(); g.moveTo(x, meio - 5); g.lineTo(x + 5, meio); g.lineTo(x, meio + 5); g.lineTo(x - 5, meio); g.closePath(); g.fill();
		}
	});
	// cursor do tempo
	const x = xDe(tempo);
	g.strokeStyle = cor('--me-vermelho');
	g.fillStyle = cor('--me-vermelho');
	g.beginPath(); g.moveTo(x, 2); g.lineTo(x, a); g.stroke();
	g.beginPath(); g.moveTo(x - 5, 16); g.lineTo(x + 5, 16); g.lineTo(x, 22); g.closePath(); g.fill();
	relogio.value = tempo.toFixed(2).replace('.', ',');
}

function irPara(t) {
	tempo = Math.max(0, t);
	posarAgora();
	desenharLinhaDoTempo();
}

function ligarLinhaDoTempo(tela) {
	tela.addEventListener('pointerdown', (e) => {
		if (e.button !== 0) return;
		tocando = false;
		atualizarTocar();
		tela.setPointerCapture(e.pointerId);
		const x = e.offsetX, y = e.offsetY;
		const linha = y > REGUA ? linhas()[Math.floor((y - REGUA) / LINHA)] : null;
		if (linha && x < ROTULOS) { if (linha.no) escolherParte(linha.no); return; }
		const chave = linha?.tempos.find((t) => Math.abs(xDe(t) - x) <= 7);
		chaveEscolhida = chave === undefined ? null : { alvo: linha.alvo, t: chave };
		irPara(chave ?? tempoDe(x));
		let destino = null;
		const mover = (m) => {
			const t = tempoDe(m.offsetX);
			if (chave === undefined) return irPara(t);
			if (Math.abs(m.offsetX - x) < 4) return;
			destino = t;
			tempo = t;
			desenharLinhaDoTempo();
		};
		const soltar = () => {
			tela.removeEventListener('pointermove', mover);
			tela.removeEventListener('pointerup', soltar);
			if (destino !== null) moverChave(linha.alvo, chave, destino);
		};
		tela.addEventListener('pointermove', mover);
		tela.addEventListener('pointerup', soltar);
	});
}

// ---------- painel ----------

function tentar(fn) {
	try { fn(); } catch (e) { avisar(e.message, true); }
	posarAgora();
	desenhar();
}

function selecao(opcoes, atual, aoMudar) {
	const s = elemento('select', 'me-campo');
	for (const [v, t] of opcoes) s.add(new Option(t, v, false, v === atual));
	s.addEventListener('change', () => tentar(() => aoMudar(s.value)));
	return s;
}

function entrada(valor, aoMudar, classe = '') {
	const i = elemento('input', ('me-campo ' + classe).trim());
	i.value = valor;
	i.addEventListener('change', () => tentar(() => aoMudar(i.value.trim())));
	return i;
}

function numero(valor, aoMudar, minimo = 0) {
	return entrada(String(valor).replace('.', ','), (texto) => {
		const n = Number(texto.replace(',', '.'));
		if (!Number.isFinite(n) || n < minimo) throw new Error('Número inválido.');
		aoMudar(n);
	}, 'me-curto');
}

function rotulado(rotulo, controle) {
	const l = elemento('label', 'me-rotulado');
	l.append(elemento('span', '', rotulo), controle);
	return l;
}

function escolherParte(no) {
	parte = no;
	chaveEscolhida = null;
	if (estado.editor.selected !== no) estado.editor.select(no);
	desenhar();
}

function listaDePartes() {
	const caixa = elemento('div', 'me-anim-partes');
	for (const p of partesDe(alvo)) {
		const b = elemento('button', 'me-item' + (p.no === parte ? ' me-escolhida' : ''));
		b.type = 'button';
		b.style.paddingLeft = 8 + Math.min(p.nivel, 8) * 11 + 'px';
		b.append(icone(p.tipo === 'osso' ? 'osso' : p.tipo === 'peça' ? 'objeto' : alvo.isSprite ? 'imagem' : 'movimento'), elemento('span', 'me-item-texto', p.no === alvo ? 'Objeto inteiro' : p.no.name || p.no.type));
		b.addEventListener('click', () => escolherParte(p.no));
		caixa.append(b);
	}
	return caixa;
}

function dica() {
	if (alvo.isSprite) return 'Mova o cursor no tempo e depois mova ou redimensione o sprite: a chave é gravada.';
	if (temEsqueleto(alvo)) return 'Escolha um osso na lista, leve o cursor no tempo e gire (tecla Espaço troca a alça): a chave é gravada.';
	if (partesDe(alvo).length > 1) return 'Escolha uma peça, leve o cursor no tempo e mova ou gire: a chave é gravada.';
	return 'Peça única, sem ossos: dá para animar o objeto inteiro. Para dobrar braços e pernas, passe antes pelo auto-rig do Mixamo ou pelo Blender.';
}

function abaMovimento() {
	const c = clipe();
	botaoTocar = botao('Tocar', tocar, { classe: 'me-destaque', icone: 'jogar' });
	atualizarTocar();
	relogio = entrada('0,00', (v) => irPara(arredondar(Number(v.replace(',', '.')) || 0)), 'me-curto');
	const controles = elemento('div', 'me-anim-controles');
	controles.append(
		botaoTocar,
		botao('', parar, { classe: 'me-quadrado', icone: 'parar', titulo: 'Voltar ao começo' }),
		rotulado('Tempo', relogio),
		botao('Gravar sozinho', () => { gravando = !gravando; desenhar(); }, { classe: gravando ? 'me-gravando' : '', icone: 'gravar', titulo: 'Ligado, mover uma parte grava a chave no tempo do cursor' }),
		botao('Chave', () => tentar(gravarTudo), { icone: 'chave', titulo: 'Gravar a parte escolhida neste instante (K)' }),
		botao('Apagar chave', () => tentar(apagarChave), { icone: 'lixeira', titulo: 'Apagar a chave escolhida (Delete)' }),
		elemento('span', 'me-anim-dica', dica()));
	linhaDoTempo = elemento('canvas', 'me-anim-tela');
	ligarLinhaDoTempo(linhaDoTempo);
	const rolagem = elemento('div', 'me-anim-rolagem');
	rolagem.append(linhaDoTempo);
	const direita = elemento('div', 'me-anim-direita');
	direita.append(controles, rolagem);
	if (!c) direita.insertBefore(elemento('div', 'me-texto me-anim-vazio', 'Ainda não há animação neste objeto. Leve o tempo para 1 s e mova o objeto, ou clique em Chave.'), rolagem);
	corpo.replaceChildren(listaDePartes(), direita);
}

// ---------- folha de sprites ----------

let quadroDaFolha = null, nomeDosQuadros = null, previa = 0;

function abaQuadros() {
	const d = { colunas: 1, linhas: 1, fps: 8, animacoes: {}, atual: '', ...alvo.userData.sprite };
	const mudar = (m) => mudarSprite(alvo, m, false);
	const nomes = Object.keys(d.animacoes);
	nomeDosQuadros = d.animacoes[nomeDosQuadros] ? nomeDosQuadros : d.atual || nomes[0] || null;
	const lista = elemento('div', 'me-anim-partes');
	for (const n of nomes) {
		const b = elemento('button', 'me-item' + (n === nomeDosQuadros ? ' me-escolhida' : ''));
		b.type = 'button';
		b.append(icone('filme'), elemento('span', 'me-item-texto', n), elemento('span', 'me-detalhe', `${d.animacoes[n][0]} a ${d.animacoes[n][1]}`));
		b.addEventListener('click', () => { nomeDosQuadros = n; quadroDaFolha = null; tentar(() => mudar({ atual: n })); });
		lista.append(b);
	}
	const novoNome = elemento('select', 'me-campo');
	novoNome.add(new Option('Nova...', ''));
	for (const n of ['parado', 'andando', 'correndo', 'pulando', 'ataque', 'dano']) if (!d.animacoes[n]) novoNome.add(new Option(n, n));
	novoNome.addEventListener('change', () => tentar(() => { nomeDosQuadros = novoNome.value; mudar({ animacoes: { ...d.animacoes, [novoNome.value]: [0, Math.max(0, d.colunas - 1)] }, atual: novoNome.value }); }));
	lista.append(novoNome);
	if (nomeDosQuadros) lista.append(botao('Excluir esta', () => tentar(() => { const resto = { ...d.animacoes }; delete resto[nomeDosQuadros]; nomeDosQuadros = null; mudar({ animacoes: resto }); }), { icone: 'lixeira' }));

	const controles = elemento('div', 'me-anim-controles');
	controles.append(
		rotulado('Colunas', numero(d.colunas, (colunas) => mudar({ colunas: Math.round(colunas), animacoes: {} }), 1)),
		rotulado('Linhas', numero(d.linhas, (linhas) => mudar({ linhas: Math.round(linhas), animacoes: {} }), 1)),
		rotulado('Quadros por segundo', numero(d.fps, (fps) => mudar({ fps }))),
		elemento('span', 'me-anim-dica', nomeDosQuadros ? `Clique no primeiro e depois no último quadro de "${nomeDosQuadros}". Com controle pronto, parado, andando, correndo e pulando trocam sozinhos.` : 'Informe colunas e linhas da folha e crie uma animação em "Nova...".'));

	const imagem = alvo.material.map.image;
	const folha = elemento('canvas', 'me-anim-folha'), amostra = elemento('canvas', 'me-anim-amostra');
	const escala = Math.min(520 / imagem.width, 168 / imagem.height, 4);
	folha.width = Math.max(1, Math.round(imagem.width * escala));
	folha.height = Math.max(1, Math.round(imagem.height * escala));
	const lq = folha.width / d.colunas, aq = folha.height / d.linhas;
	const pintar = () => {
		const g = folha.getContext('2d');
		g.imageSmoothingEnabled = false;
		g.clearRect(0, 0, folha.width, folha.height);
		g.drawImage(imagem, 0, 0, folha.width, folha.height);
		const destaque = getComputedStyle(document.documentElement).getPropertyValue('--me-destaque').trim();
		const par = d.animacoes[nomeDosQuadros];
		for (let q = 0; q < d.colunas * d.linhas; q++) {
			const x = (q % d.colunas) * lq, y = Math.floor(q / d.colunas) * aq;
			const marcado = quadroDaFolha === q || (quadroDaFolha === null && par && q >= par[0] && q <= par[1]);
			g.strokeStyle = marcado ? destaque : 'rgba(128, 128, 128, 0.5)';
			g.lineWidth = marcado ? 2 : 1;
			g.strokeRect(x + 1, y + 1, lq - 2, aq - 2);
		}
	};
	folha.addEventListener('click', (e) => {
		if (!nomeDosQuadros) return avisar('Crie uma animação em "Nova..." antes de escolher os quadros.', true);
		const r = folha.getBoundingClientRect();
		const q = Math.floor(((e.clientY - r.top) / r.height) * d.linhas) * d.colunas + Math.floor(((e.clientX - r.left) / r.width) * d.colunas);
		if (quadroDaFolha === null) { quadroDaFolha = q; return pintar(); }
		const par = [Math.min(quadroDaFolha, q), Math.max(quadroDaFolha, q)];
		quadroDaFolha = null;
		tentar(() => mudar({ animacoes: { ...d.animacoes, [nomeDosQuadros]: par }, atual: nomeDosQuadros }));
	});
	pintar();
	// amostra em movimento
	const par = d.animacoes[nomeDosQuadros];
	amostra.width = Math.max(1, Math.round(imagem.width / d.colunas));
	amostra.height = Math.max(1, Math.round(imagem.height / d.linhas));
	clearInterval(previa);
	let passo = 0;
	const quadro = () => {
		if (!amostra.isConnected) return clearInterval(previa);
		const q = par ? par[0] + (passo++ % (par[1] - par[0] + 1)) : primeiroQuadro(d);
		const g = amostra.getContext('2d');
		g.clearRect(0, 0, amostra.width, amostra.height);
		g.drawImage(imagem, (q % d.colunas) * amostra.width, Math.floor(q / d.colunas) * amostra.height, amostra.width, amostra.height, 0, 0, amostra.width, amostra.height);
		aplicarQuadro(alvo.material.map, d, q);
		redesenharVista();
	};
	previa = setInterval(quadro, 1000 / Math.max(d.fps, 0.5));
	const palco = elemento('div', 'me-anim-sprites');
	palco.append(folha, amostra);
	const direita = elemento('div', 'me-anim-direita');
	direita.append(controles, palco);
	corpo.replaceChildren(lista, direita);
	quadro();
}

function desenharTopo() {
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone('animar'), elemento('span', '', alvo ? `Animação · ${alvo.name || alvo.type}` : 'Animação'));
	const itens = [titulo];
	if (alvo?.isSprite) {
		const abas = elemento('div', 'me-abas');
		for (const [id, nome] of [['quadros', 'Quadros'], ['movimento', 'Movimento']]) {
			const b = elemento('button', 'me-aba' + (aba === id ? ' me-escolhida' : ''), nome);
			b.type = 'button';
			b.addEventListener('click', () => { aba = id; tocando = false; if (id === 'movimento') aplicarQuadro(alvo.material.map, alvo.userData.sprite ?? {}, primeiroQuadro(alvo.userData.sprite ?? {})); tentar(() => {}); });
			abas.append(b);
		}
		itens.push(abas);
	}
	if (alvo && aba === 'movimento') {
		const c = clipe();
		if (c) itens.push(
			selecao(alvo.animations.map((a) => [a.name, a.name]), c.name, (n) => { nomeDoClipe = n; tempo = 0; chaveEscolhida = null; }),
			entrada(c.name, (nome) => nome && nome !== c.name && guardar(comAjustes(c, { nome }), { antes: c.name }), 'me-nome-clipe'));
		itens.push(botao('Nova', () => tentar(() => { const n = novoClipe(nomeLivre('animacao'), 1); tempo = 0; guardar(n, { quando: alvo.animations.length ? 'script' : 'sempre' }); }), { icone: 'mais' }));
		if (c) {
			const proprio = c.userData.relativo !== undefined;
			itens.push(
				botao('', () => tentar(() => { const copia = comAjustes(c, { nome: nomeLivre(c.name + '_copia') }); guardar(copia, { quando: 'script' }); }), { classe: 'me-quadrado', icone: 'duplicar', titulo: 'Duplicar a animação' }),
				botao('', () => tentar(() => { removerClipe(alvo, c.name); nomeDoClipe = null; }), { classe: 'me-quadrado', icone: 'lixeira', titulo: 'Excluir a animação' }),
				rotulado('Duração (s)', numero(Math.round(c.duration * 100) / 100, (duracao) => guardar(comAjustes(c, { duracao })), 0.05)),
				rotulado('Repetir', selecao([['sim', 'Sim'], ['nao', 'Uma vez']], c.userData.repetir === false ? 'nao' : 'sim', (v) => guardar(comAjustes(c, { dados: { ...c.userData, repetir: v === 'sim' } })))),
				...(proprio ? [rotulado('Passagem', selecao([['reta', 'Reta'], ['suave', 'Suave']], c.userData.suave ? 'suave' : 'reta', (v) => guardar(comSuavidade(c, v === 'suave'))))] : []),
				rotulado('Toca quando', selecao(Object.entries(QUANDO), quandoToca(alvo, c.name), (quando) => salvarClipe(alvo, c, { quando }))));
		}
	}
	itens.push(botaoFechar(fecharAnimacao)); // fixo no canto (tema.css)
	topo.replaceChildren(...itens);
}

function desenhar() {
	if (painel.hidden) return;
	desenharTopo();
	if (!alvo) {
		clearInterval(previa);
		return corpo.replaceChildren(elemento('div', 'me-texto me-anim-vazio', 'Selecione um objeto da cena (modelo, peça, forma ou sprite) para animar.'));
	}
	if (alvo.isSprite && aba === 'quadros' && alvo.material.map?.image) return abaQuadros();
	clearInterval(previa);
	const rolagem = corpo.querySelector('.me-anim-partes')?.scrollTop ?? 0;
	abaMovimento();
	corpo.querySelector('.me-anim-partes').scrollTop = rolagem;
	desenharLinhaDoTempo();
}

function posicionar() {
	painel.style.right = document.getElementById('sidebar').offsetWidth + 12 + 'px';
	desenharLinhaDoTempo();
}

export function fecharAnimacao() {
	if (painel.hidden) return;
	largar();
	clearInterval(previa);
	painel.hidden = true;
	document.body.classList.remove('me-animando');
}

/** Abre a janela para o objeto pedido (ou o selecionado). */
export function abrirAnimacao(objeto = estado.editor.selected) {
	if (estado.jogando) return avisar('Pare o jogo antes de animar.', true);
	const raiz = raizDe(objeto);
	if (painel.hidden) {
		if (!document.querySelector('.me-conteudo')?.hidden) alternarNavegador(); // os dois moram embaixo
		painel.hidden = false;
		document.body.classList.add('me-animando');
	}
	if (raiz !== alvo) {
		largar();
		if (raiz) pegar(raiz);
	}
	posicionar();
	posarAgora();
	desenhar();
}

export const alternarAnimacao = () => (painel.hidden ? abrirAnimacao() : fecharAnimacao());

export function montarAnimacao() {
	const { signals } = estado.editor;
	painel = elemento('div', 'me-vidro me-animador');
	painel.hidden = true;
	topo = elemento('div', 'me-anim-topo');
	corpo = elemento('div', 'me-anim-corpo');
	painel.append(topo, corpo);
	document.body.appendChild(painel);
	signals.historyChanged.add(aoMudarHistorico);
	signals.objectSelected.add((o) => {
		if (painel.hidden || estado.semAbrirPaineis || !o) return;
		if (alvo && dentroDoAlvo(o)) { if (o !== parte) { parte = o; chaveEscolhida = null; desenhar(); } }
		else if (raizDe(o)) abrirAnimacao(o);
	});
	signals.objectRemoved.add(() => { if (alvo && !alvo.parent) { largar(false); desenhar(); } });
	signals.editorCleared.add(() => { largar(false); fecharAnimacao(); });
	aoMudarFases.ouvir(() => { nomeDoClipe = null; });
	signals.startPlayer.add(fecharAnimacao);
	new ResizeObserver(() => { if (!painel.hidden) posicionar(); }).observe(document.getElementById('sidebar'));
	new ResizeObserver(() => { if (!painel.hidden) desenharLinhaDoTempo(); }).observe(painel);
	window.addEventListener('me-tema', () => desenharLinhaDoTempo());
	// K grava; Delete apaga a chave escolhida ou a do cursor, e nunca o objeto que está sendo animado.
	window.addEventListener('keydown', (e) => {
		if (painel.hidden || !alvo || estado.jogando || aba !== 'movimento' || e.ctrlKey || e.metaKey || e.altKey) return;
		if (e.target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
		if (e.code === 'KeyK') tentar(gravarTudo);
		else if (e.code === 'Delete' || e.code === 'Backspace') tentar(apagarChave);
		else return;
		e.preventDefault();
		e.stopImmediatePropagation();
	}, true);
}
