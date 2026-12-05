// Página do jogo em janela ou guia própria (jogar.html). Usa o mesmo reprodutor do editor.
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { APP } from '../editor/js/libs/app.js';
import { criarSistemas } from './runtime/sistemas.js'; // inclui o registro do terreno
import { ligarJogo } from './runtime/jogo.js';
import { temaAtual } from './interface/tema.js';

document.documentElement.dataset.tema = temaAtual();

window.THREE = THREE; // o reprodutor e os scripts dos jogos usam este nome
THREE.ObjectLoader.registerGeometry('TextGeometry', TextGeometry);
APP.criarSistemas = criarSistemas;
let faseAberta;
ligarJogo(APP, () => faseAberta);

function aviso(texto, erro = false) {
	const faixa = document.createElement('div');
	faixa.className = 'me-vidro me-aviso me-aviso-jogo' + (erro ? ' me-erro' : '');
	faixa.textContent = texto;
	document.body.appendChild(faixa);
	if (!erro) setTimeout(() => faixa.remove(), 4000);
}

/** Vindo do editor, leva o estado atual (mesmo ainda não salvo); aberto direto, lê a pasta. */
async function obterProjeto() {
	const doEditor = window.opener?.projetoParaJogar?.();
	const dados = doEditor ? JSON.parse(doEditor) : await (await fetch('/api/projeto')).json();
	if (!dados.projeto) throw new Error(dados.erro ?? 'Nenhum projeto salvo ainda.');
	faseAberta = dados.fase;
	return dados.projeto;
}

try {
	const projeto = await obterProjeto();
	const jogador = new APP.Player();
	document.getElementById('jogo').appendChild(jogador.dom);
	await jogador.load(projeto);
	jogador.setSize(innerWidth, innerHeight);
	window.addEventListener('resize', () => jogador.setSize(innerWidth, innerHeight));
	jogador.play();
	window.focus();
	// Em janela ou guia própria, Esc fecha. Onde o navegador reaproveita a aba do editor, volta para ele.
	const propria = !!window.opener;
	if (!propria) {
		const voltar = document.createElement('a');
		voltar.className = 'me-botao me-voltar';
		voltar.href = '/editor/';
		voltar.textContent = 'Voltar ao editor';
		document.body.appendChild(voltar);
	}
	window.addEventListener('keydown', (e) => {
		if (e.code !== 'Escape') return;
		if (propria) window.close();
		else location.assign('/editor/');
	});
	aviso(`Se as teclas não responderem, clique no jogo. Esc ${propria ? 'fecha' : 'volta ao editor'}.`);
} catch (e) {
	console.error(e);
	aviso('Não consegui abrir o jogo: ' + e.message, true);
}
