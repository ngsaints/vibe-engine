// Entrada do jogo publicado (Web e .exe): roda sem o editor e sem o servidor, só com os arquivos da pasta.
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { APP } from '../editor/js/libs/app.js';
import { criarSistemas } from './runtime/sistemas.js'; // inclui o registro do terreno e do planeta
import { ligarJogo } from './runtime/jogo.js';
import { texturasProntas } from './runtime/camadas.js';
import { ehCelular } from './runtime/qualidade.js';

const ler = async (caminho) => {
	const resposta = await fetch(caminho);
	if (!resposta.ok) throw new Error('Arquivo do jogo não encontrado: ' + caminho);
	return resposta.json();
};
const carregarFase = (id) => ler(`./fases/${encodeURIComponent(id)}.json`);

const tela = document.getElementById('carregando');
try {
	const jogo = await ler('./jogo.json');
	// O restante do motor pergunta aqui o que, no editor, perguntaria ao servidor.
	globalThis.MEU_JOGO = {
		assets: './assets/',
		qualidade: jogo.qualidade,
		async pedir(caminho) {
			if (caminho === '/api/fases') return jogo;
			const id = new URL(caminho, 'http://jogo').searchParams.get('id');
			return { projeto: await carregarFase(id) };
		},
	};
	window.THREE = THREE; // o reprodutor e os scripts dos jogos usam este nome
	THREE.ObjectLoader.registerGeometry('TextGeometry', TextGeometry);
	APP.antialias = !ehCelular();
	APP.criarSistemas = criarSistemas;
	let faseAberta = jogo.fases.find((f) => f.id === jogo.inicial) ?? jogo.fases[0];
	ligarJogo(APP, () => faseAberta);
	const jogador = new APP.Player();
	document.getElementById('jogo').appendChild(jogador.dom);
	await jogador.load(await carregarFase(faseAberta.id));
	jogador.setSize(innerWidth, innerHeight);
	window.addEventListener('resize', () => jogador.setSize(innerWidth, innerHeight));
	jogador.play();
	window.focus();
	await Promise.race([texturasProntas(), new Promise((ok) => setTimeout(ok, 20000))]); // o chão não aparece sem textura
	tela.remove();
} catch (e) {
	console.error(e);
	tela.textContent = 'Não consegui abrir o jogo: ' + e.message;
}

// No .exe, o programa se encerra quando a janela para de dar sinal.
if (new URLSearchParams(location.search).has('programa')) {
	const sinal = () => fetch('./vivo', { cache: 'no-store' }).catch(() => {});
	sinal();
	setInterval(sinal, 2000);
}
