// Painel "Iluminação": climas prontos, sol, sombras, neblina e luzes pontuais.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { estado, avisar, chamar, elemento, botao, aoMudarFases, enviarAsset } from '../comum.js';
import { icone } from './tema.js';
import { CLIMAS, completar, aplicarIluminacao, esquecerOriginais, ARQUIVO_DE_CEU } from '../runtime/iluminacao.js';
import { mudarIluminacao, mudarComCeu, sincronizarLuz } from '../acoes/iluminacao.js';
import { criarForma } from '../acoes/cena.js';

let painel;
let imagens = []; // arquivos do Conteúdo que podem virar céu

function tentar(fn) {
	try { fn(); } catch (e) { avisar(e.message, true); }
	desenhar();
}

function linha(rotulo, controle) {
	const l = elemento('label', 'me-linha');
	l.append(elemento('span', '', rotulo), controle);
	return l;
}

function deslizante(chave, valor, min, max, passo) {
	const caixa = elemento('span', 'me-deslizante');
	const i = elemento('input'), numero = elemento('b', '', valor);
	Object.assign(i, { type: 'range', min, max, step: passo, value: valor });
	// Arrastando: a vista muda na hora. Ao soltar: grava (um único desfazer).
	i.addEventListener('input', () => {
		numero.textContent = i.value;
		const { editor } = estado;
		aplicarIluminacao(editor.scene, { ...editor.scene.userData.iluminacao, [chave]: Number(i.value) });
		editor.signals.cameraChanged.dispatch(editor.camera);
	});
	i.addEventListener('change', () => tentar(() => mudarIluminacao({ [chave]: Number(i.value) }, false)));
	caixa.append(i, numero);
	return caixa;
}

async function usarCeu(arquivo) {
	try {
		const r = await mudarComCeu({ ceu: arquivo }, false);
		if (r.aviso) avisar(r.aviso, true);
	} catch (e) {
		avisar(e.message, true);
	}
	desenhar();
}

async function listarCeus() {
	const dados = await chamar('/api/assets').catch(() => null);
	if (!dados) return;
	// HDRI primeiro; imagens comuns também servem quando são panoramas 360°.
	const nova = dados.assets.filter((a) => ARQUIVO_DE_CEU.test(a.nome)).sort((a, b) => (a.tipo === 'ceu' ? 0 : 1) - (b.tipo === 'ceu' ? 0 : 1)).map((a) => a.nome);
	if (String(nova) === String(imagens)) return;
	imagens = nova;
	desenhar();
}

function secaoDoCeu(d) {
	const escolha = elemento('select', 'me-campo');
	escolha.add(new Option('Do clima', ''));
	for (const nome of imagens) escolha.add(new Option(nome, nome, false, d?.ceu === nome));
	if (d?.ceu && !imagens.includes(d.ceu)) escolha.add(new Option(d.ceu, d.ceu, false, true));
	escolha.addEventListener('change', () => usarCeu(escolha.value));
	const seletor = elemento('input');
	seletor.type = 'file';
	seletor.hidden = true;
	seletor.accept = '.hdr,.exr,.png,.jpg,.jpeg,.webp';
	seletor.addEventListener('change', async () => {
		const arquivo = seletor.files[0];
		if (!arquivo) return;
		try {
			const nome = await enviarAsset(arquivo);
			await usarCeu(nome);
			await listarCeus();
		} catch (e) {
			avisar(e.message, true);
		}
	});
	const itens = [elemento('div', 'me-subtitulo', 'Céu'), linha('Imagem 360°', escolha)];
	if (d?.ceu) itens.push(linha('Giro do céu', deslizante('giroCeu', d.giroCeu ?? 0, -180, 180, 1)));
	itens.push(botao('Importar céu (HDR, EXR, JPG, PNG)', () => seletor.click(), { classe: 'me-largo', icone: 'imagem' }), seletor);
	return itens;
}

/** Lâmpada ou tocha no centro da vista. */
function acender(tipo) {
	const { editor } = estado;
	const luz = criarForma('luz_ponto');
	let objeto = luz;
	if (tipo === 'tocha') {
		objeto = new THREE.Group();
		objeto.userData.particulas = { tipo: 'fogo', quantidade: 70, tamanho: 0.28 };
		luz.color.set('#ff8f3a');
		luz.position.y = 0.4;
		objeto.add(luz);
	}
	objeto.name = tipo;
	objeto.position.copy(editor.controls.center).y = Math.max(editor.controls.center.y, 0) + (tipo === 'tocha' ? 1.2 : 2.5);
	editor.execute(new AddObjectCommand(editor, objeto));
}

function desenhar() {
	if (painel.hidden) return;
	const bruto = estado.editor.scene.userData.iluminacao;
	const topo = elemento('div', 'me-cabecalho');
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone('luz'), elemento('span', '', 'Iluminação'));
	topo.append(titulo, botao('', alternarLuz, { classe: 'me-quadrado me-mais', icone: 'fechar', titulo: 'Fechar' }));
	const grade = elemento('div', 'me-climas');
	for (const [id, c] of Object.entries(CLIMAS)) {
		const b = elemento('button', 'me-camada' + (bruto?.clima === id ? ' me-escolhida' : ''));
		b.type = 'button';
		const amostra = elemento('span', 'me-amostra me-ceu');
		amostra.style.background = `linear-gradient(180deg, ${c.alto}, ${c.horizonte} 68%, ${c.chao})`;
		b.append(amostra, elemento('span', '', c.nome));
		b.addEventListener('click', () => tentar(() => mudarIluminacao({ clima: id }, false)));
		grade.append(b);
	}
	const itens = [topo, grade];
	if (bruto) {
		const d = completar(bruto);
		const sombras = elemento('select', 'me-campo');
		sombras.add(new Option('Ligadas', 'sim', false, d.sombras));
		sombras.add(new Option('Desligadas', 'nao', false, !d.sombras));
		sombras.addEventListener('change', () => tentar(() => mudarIluminacao({ sombras: sombras.value === 'sim' }, false)));
		itens.push(
			linha('Direção do sol', deslizante('direcao', d.direcao, -180, 180, 1)),
			linha('Altura do sol', deslizante('altura', d.altura, 3, 89, 1)),
			linha('Intensidade', deslizante('forca', d.forca, 0.2, 2, 0.05)),
			linha('Neblina', deslizante('neblina', d.neblina, 0, 1, 0.05)),
			linha('Sombras', sombras),
			...secaoDoCeu(d),
			botao('Remover o clima', () => tentar(() => mudarIluminacao({ clima: 'nenhuma' }, false)), { classe: 'me-largo', icone: 'desfazer' }));
	} else itens.push(elemento('div', 'me-texto', 'Escolha um clima: céu, sol, sombras e neblina entram juntos.'), ...secaoDoCeu());
	const luzes = elemento('div', 'me-lados');
	luzes.append(
		botao('Lâmpada', () => tentar(() => acender('lampada')), { icone: 'lampada' }),
		botao('Tocha', () => tentar(() => acender('tocha')), { icone: 'fogo' }));
	itens.push(elemento('div', 'me-subtitulo', 'Luzes no centro da vista'), luzes);
	painel.replaceChildren(...itens);
}

export function alternarLuz() {
	painel.hidden = !painel.hidden;
	document.body.classList.toggle('me-luz-aberta', !painel.hidden);
	desenhar();
	if (!painel.hidden) listarCeus();
}

export function montarLuz() {
	painel = elemento('div', 'me-vidro me-painel me-painel-luz');
	painel.hidden = true;
	document.body.appendChild(painel);
	const { signals } = estado.editor;
	aoMudarFases.ouvir(() => { sincronizarLuz(); desenhar(); });
	signals.historyChanged.add(() => { sincronizarLuz(); if (!painel.contains(document.activeElement)) desenhar(); });
	signals.objectAdded.add(() => sincronizarLuz()); // objeto novo também projeta sombra
	signals.editorCleared.add(() => esquecerOriginais(estado.editor.scene));
	signals.sceneEnvironmentChanged.add(() => sincronizarLuz()); // o editor refaz os reflexos: o céu da fase vale
	signals.startPlayer.add(() => { if (!painel.hidden) alternarLuz(); });
}
