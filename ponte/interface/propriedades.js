// Painel flutuante do objeto selecionado: física, controle, animações, movimento, sprite e partículas.
import { estado, avisar, elemento, botao, definirDado, chamar } from '../comum.js';
import { mudarFisica } from '../acoes/fisica.js';
import { mudarSprite } from '../acoes/sprites.js';
import { mudarAnimacao, mudarMovimento, mudarParticulas } from '../acoes/efeitos.js';
import { ESTADOS } from '../runtime/animacoes.js';
import { aplicarTextura, USOS } from '../acoes/texturas.js';
import { definirPrincipal } from '../acoes/camera.js';
import { icone, nomeDe } from './tema.js';
import { EFEITOS } from '../runtime/movimento.js';
import { TIPOS } from '../runtime/particulas.js';
import { ehPlaneta } from '../runtime/planeta.js';

let painel;
const campo = 'me-campo';

function linha(rotulo, controle) {
	const l = elemento('label', 'me-linha');
	l.append(elemento('span', '', rotulo), controle);
	return l;
}

function tentar(fn) {
	try { fn(); } catch (e) { avisar(e.message, true); }
	desenhar();
}

function selecao(opcoes, atual, aoMudar) {
	const s = elemento('select', campo);
	for (const [valor, texto] of opcoes) s.add(new Option(texto, valor, false, valor === atual));
	s.addEventListener('change', () => tentar(() => aoMudar(s.value)));
	return s;
}

function entrada(valor, aoMudar) {
	const i = elemento('input', campo);
	i.value = valor;
	i.addEventListener('change', () => tentar(() => aoMudar(i.value.trim())));
	return i;
}

function numero(valor, aoMudar) {
	return entrada(valor, (texto) => {
		const n = Number(texto.replace(',', '.'));
		if (texto === '' || !Number.isFinite(n)) throw new Error('Número inválido.');
		aoMudar(n);
	});
}

function subtitulo(texto, nomeIcone) {
	const e = elemento('div', 'me-subtitulo me-com-icone');
	if (nomeIcone) e.append(icone(nomeIcone));
	e.append(elemento('span', '', texto));
	return e;
}

// Imagens do Conteúdo, atualizadas em segundo plano.
let imagens = [];
async function buscarImagens() {
	const dados = await chamar('/api/assets').catch(() => null);
	const lista = dados?.assets.filter((a) => a.tipo === 'imagem').map((a) => a.nome) ?? imagens;
	if (lista.join() === imagens.join()) return;
	imagens = lista;
	if (!painel.contains(document.activeElement)) desenhar();
}

function secaoTextura(objeto) {
	let temSuperficie = false;
	objeto.traverse((o) => { if (o.isMesh) temSuperficie = true; });
	if (!temSuperficie) return [];
	const atual = objeto.userData.textura ?? {};
	const aplicar = (opcoes) => aplicarTextura(objeto, opcoes, false).then(desenhar, (e) => avisar(e.message, true));
	const itens = [subtitulo('Textura', 'imagem')];
	for (const uso of Object.keys(USOS)) {
		const nomes = [...new Set([...imagens, ...(atual[uso] ? [atual[uso].arquivo] : [])])];
		itens.push(linha(uso[0].toUpperCase() + uso.slice(1), selecao([['', '(nenhuma)'], ...nomes.map((n) => [n, n])], atual[uso]?.arquivo ?? '', (arquivo) => aplicar(arquivo ? { uso, arquivo } : { uso, remover: true }))));
		if (atual[uso]) itens.push(linha('Repetir', numero(atual[uso].repetir, (repetir) => aplicar({ uso, repetir: Math.max(0.1, repetir) }))));
	}
	const seletor = elemento('input');
	seletor.type = 'file';
	seletor.hidden = true;
	seletor.accept = '.png,.jpg,.jpeg,.webp';
	seletor.addEventListener('change', async () => {
		const arquivo = seletor.files[0];
		if (!arquivo) return;
		try {
			const r = await fetch('/api/assets?nome=' + encodeURIComponent(arquivo.name), { method: 'POST', headers: { 'x-meu-editor': '1' }, body: arquivo });
			const dados = await r.json();
			if (!dados.ok) throw new Error(dados.erro);
			await aplicar({ uso: 'cor', arquivo: dados.nome });
			buscarImagens();
		} catch (e) {
			avisar(e.message, true);
		}
	});
	itens.push(botao('Importar imagem do computador', () => seletor.click(), { icone: 'mais' }), seletor);
	return itens;
}

function secaoPersonagem(objeto) {
	const fisica = objeto.userData.fisica;
	const mudar = (opcoes) => mudarFisica(objeto, { tipo: fisica.tipo, ...opcoes }, false);
	const itens = [];
	if (fisica.tipo !== 'fixo') itens.push(linha('Gravidade (x)', numero(fisica.gravidade ?? 1, (gravidade) => mudar({ gravidade }))));
	if (fisica.tipo === 'personagem') {
		const c = objeto.userData.controle;
		itens.push(linha('Controle', selecao([['nao', 'Por script'], ['sim', 'Teclado (pronto)']], c ? 'sim' : 'nao', (v) => mudar({ controle: v === 'sim' }))));
		if (c) itens.push(linha('Velocidade', numero(c.velocidade, (velocidade) => mudar({ velocidade }))), linha('Força do pulo', numero(c.pulo, (pulo) => mudar({ pulo }))));
	}
	return itens;
}

function secaoAnimacoes(objeto) {
	const mapa = objeto.userData.animacao ?? {};
	const opcoes = [['', '(nenhuma)'], ...objeto.animations.map((a) => [a.name, a.name])];
	const itens = [subtitulo('Animações do modelo', 'filme')];
	for (const estado_ of ESTADOS) itens.push(linha(estado_[0].toUpperCase() + estado_.slice(1), selecao(opcoes, mapa[estado_] ?? '', (v) => mudarAnimacao(objeto, { [estado_]: v }, false))));
	itens.push(linha('Tocar sempre', selecao(opcoes, mapa.tocar ?? '', (v) => mudarAnimacao(objeto, { tocar: v }, false))));
	itens.push(elemento('div', 'me-texto', 'Troca sozinha conforme o movimento. Prévia: barra de animação embaixo.'));
	return itens;
}

function secaoMovimento(objeto) {
	const lista = objeto.userData.movimento ?? [];
	const itens = [subtitulo('Movimento pronto', 'movimento')];
	lista.forEach((efeito, i) => {
		const dados = { ...EFEITOS[efeito.tipo], ...efeito };
		const mudar = (chave, valor) => mudarMovimento(objeto, lista.map((e, n) => (n === i ? { ...e, [chave]: valor } : e)), false);
		const cabecalho = elemento('div', 'me-cabecalho');
		cabecalho.append(elemento('b', '', nomeDe(efeito.tipo)), botao('', () => tentar(() => mudarMovimento(objeto, lista.filter((_, n) => n !== i), false)), { classe: 'me-quadrado me-mais', icone: 'fechar', titulo: 'Remover' }));
		itens.push(cabecalho);
		if (dados.eixo) itens.push(linha('Eixo', selecao([['x', 'X'], ['y', 'Y'], ['z', 'Z']], dados.eixo, (v) => mudar('eixo', v))));
		if (dados.distancia !== undefined) itens.push(linha('Distância', numero(dados.distancia, (v) => mudar('distancia', v))));
		itens.push(linha('Velocidade', numero(dados.velocidade, (v) => mudar('velocidade', v))));
	});
	itens.push(linha('Adicionar', selecao([['', 'Escolher...'], ...Object.keys(EFEITOS).map((e) => [e, nomeDe(e)])], '', (tipo) => tipo && mudarMovimento(objeto, [...lista, { tipo }], false))));
	return itens;
}

function secaoParticulas(objeto) {
	const d = objeto.userData.particulas;
	const itens = [subtitulo('Partículas', 'efeitos')];
	itens.push(linha('Tipo', selecao([['', 'Nenhuma'], ...Object.keys(TIPOS).map((p) => [p, nomeDe(p)])], d?.tipo ?? '', (tipo) => {
		if (tipo) mudarParticulas(objeto, { tipo, quantidade: undefined, cor: undefined, tamanho: undefined }, false);
		else definirDado(objeto, 'particulas', undefined, false);
	})));
	if (!d) return itens;
	const padrao = TIPOS[d.tipo];
	const cor = entrada('', (v) => mudarParticulas(objeto, { cor: v }, false));
	cor.type = 'color';
	cor.value = d.cor ?? padrao.cor;
	itens.push(
		linha('Quantidade', numero(d.quantidade ?? padrao.quantidade, (n) => mudarParticulas(objeto, { quantidade: Math.min(3000, Math.max(1, Math.round(n))) }, false))),
		linha('Tamanho', numero(d.tamanho ?? padrao.tamanho, (n) => mudarParticulas(objeto, { tamanho: Math.max(0.01, n) }, false))),
		linha('Cor', cor));
	return itens;
}

// Animações em texto: "andar:0-3, pular:4-5"
const paraTexto = (animacoes) => Object.entries(animacoes ?? {}).map(([n, [a, b]]) => `${n}:${a}-${b}`).join(', ');
function deTexto(texto) {
	const animacoes = {};
	for (const parte of texto.split(',').map((p) => p.trim()).filter(Boolean)) {
		const m = parte.match(/^([^:]+):\s*(\d+)\s*-\s*(\d+)$/);
		if (!m) throw new Error('Escreva assim: andar:0-3, pular:4-5');
		animacoes[m[1].trim()] = [Number(m[2]), Number(m[3])];
	}
	return animacoes;
}

const ehRelevo = (o) => ['TerrenoGeometry', 'PlanetaGeometry'].includes(o.geometry?.type);

function desenhar() {
	const { editor } = estado;
	const objeto = editor.selected;
	const serve = objeto && objeto.parent === editor.scene && !objeto.isLight && !objeto.isCamera && !objeto.isScene;
	painel.hidden = !serve || estado.jogando;
	if (painel.hidden) return;
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone(objeto.isSprite ? 'imagem' : ehPlaneta(objeto) ? 'planeta' : ehRelevo(objeto) ? 'terreno' : objeto.userData.particulas ? 'efeitos' : 'objeto'), elemento('span', '', objeto.name || objeto.type));
	const itens = [titulo];
	if (!ehRelevo(objeto)) {
		if (editor.scene.userData.principal === objeto.uuid) {
			const selo = elemento('div', 'me-selo me-selo-principal');
			selo.append(icone('personagem'), elemento('span', '', 'Personagem principal'));
			itens.push(selo);
		} else itens.push(botao('Definir como personagem principal', () => tentar(() => definirPrincipal(objeto, false)), { classe: 'me-largo', icone: 'personagem' }));
	}
	itens.push(linha('Física', selecao([['nenhuma', 'Nenhuma'], ['fixo', 'Fixo (chão, parede)'], ['dinamico', 'Dinâmico (cai)'], ['personagem', 'Personagem']], objeto.userData.fisica?.tipo ?? 'nenhuma', (tipo) => mudarFisica(objeto, { tipo }, false))));
	if (objeto.userData.fisica && !ehRelevo(objeto)) {
		itens.push(linha('Forma', selecao([['caixa', 'Caixa'], ['esfera', 'Esfera'], ['capsula', 'Cápsula']], objeto.userData.fisica.forma ?? (objeto.userData.fisica.tipo === 'personagem' ? 'capsula' : 'caixa'), (forma) => mudarFisica(objeto, { tipo: objeto.userData.fisica.tipo, forma }, false))));
		itens.push(...secaoPersonagem(objeto));
	}
	itens.push(...secaoTextura(objeto));
	if (objeto.animations.length) itens.push(...secaoAnimacoes(objeto));
	if (objeto.isSprite && objeto.material.map) {
		const d = { colunas: 1, linhas: 1, fps: 8, animacoes: {}, atual: '', ...objeto.userData.sprite };
		const numero = (chave) => entrada(d[chave], (v) => {
			const n = Number(v);
			if (!(n >= (chave === 'fps' ? 0 : 1))) throw new Error('Número inválido.');
			mudarSprite(objeto, { [chave]: chave === 'fps' ? n : Math.round(n) }, false);
		});
		itens.push(subtitulo('Sprite 2D', 'imagem'), linha('Colunas', numero('colunas')), linha('Linhas', numero('linhas')), linha('Quadros/s', numero('fps')), linha('Animações', entrada(paraTexto(d.animacoes), (v) => mudarSprite(objeto, { animacoes: deTexto(v) }, false))));
		const nomes = Object.keys(d.animacoes);
		if (nomes.length) itens.push(linha('Começa em', selecao(nomes.map((n) => [n, n]), d.atual, (atual) => mudarSprite(objeto, { atual }, false))));
	}
	if (!ehRelevo(objeto)) itens.push(...secaoMovimento(objeto), ...secaoParticulas(objeto));
	painel.replaceChildren(...itens);
}

export function montarPropriedades() {
	painel = elemento('div', 'me-vidro me-painel me-painel-objeto');
	painel.hidden = true;
	document.body.appendChild(painel);
	const { signals } = estado.editor;
	for (const sinal of [signals.objectSelected, signals.objectChanged, signals.objectRemoved, signals.historyChanged, signals.editorCleared]) sinal.add(() => { if (!painel.contains(document.activeElement)) desenhar(); });
	signals.objectSelected.add(buscarImagens);
	signals.startPlayer.add(() => (painel.hidden = true));
	signals.stopPlayer.add(() => setTimeout(desenhar, 0));
}
