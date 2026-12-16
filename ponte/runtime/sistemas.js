// Sistemas que rodam junto com o jogo (chamados por editor/js/libs/app.js).
// Para um sistema novo: crie o arquivo ao lado e acrescente em CRIADORES.
import './terreno.js'; // registra a geometria de terreno
import './planeta.js'; // e a de planeta
import { monitorar } from './monitor.js';
import { vestirTerreno, liberarCamadas } from './camadas.js';
import { criarControle } from './controle.js';
import { criarMovimento } from './movimento.js';
import { criarFisica } from './fisica.js';
import { criarAnimacoes } from './animacoes.js';
import { criarSprites } from './sprites.js';
import { criarParticulas } from './particulas.js';
import { criarCamera } from './camera.js';
import { criarIluminacao } from './iluminacao.js';
import { criarVisual } from './visual.js';
import { criarAgua } from './agua.js';
import { criarSistemaDeVegetacao } from './vegetacao.js';
import { criarInterface } from './hud.js';
import { ajustarResolucao } from './qualidade.js';

// A ordem é a ordem de atualização: primeiro quem move, depois a física, por fim o que só aparece.
const CRIADORES = [criarControle, criarMovimento, criarFisica, criarAnimacoes, criarSprites, criarSistemaDeVegetacao, criarAgua, criarParticulas, criarIluminacao, criarCamera, criarVisual];
const visitadas = new WeakMap();

export async function criarSistemas(cena, camera, renderer, trocando = false) {
	// A cópia do jogo não pode alterar os dados da cena aberta no editor.
	cena.traverse((o) => { o.userData = structuredClone(o.userData); });
	cena.traverse(vestirTerreno); // texturas em camadas
	const sistemas = [ajustarResolucao(renderer), monitorar(renderer)];
	const parar = () => { for (const s of sistemas) s?.parar?.(); liberarCamadas(); };
	let fisica, hud;
	try {
		for (const criar of CRIADORES) {
			if (criar === criarFisica) {
				// Reserve a ordem de atualização, enquanto o Worker monta o terreno.
				const indice = sistemas.push(null) - 1;
				fisica = criarFisica(cena, camera, renderer).then(s => { sistemas[indice] = s; });
				fisica.catch(() => {}); // a falha é propagada no Promise.all abaixo
				continue;
			}
			const sistema = await criar(cena, camera, renderer);
			if (sistema) sistemas.push(sistema);
		}
		// compileAsync inclui materiais invisíveis. Evite essa rodada extra nas revisitas.
		const vistas = renderer?.isWebGLRenderer ? (visitadas.get(renderer) ?? new Set()) : null;
		const shaders = trocando && vistas && !vistas.has(cena.uuid) ? renderer.compileAsync?.(cena, camera) : null;
		await Promise.all([fisica, shaders]);
		if (vistas) {
			vistas.add(cena.uuid);
			visitadas.set(renderer, vistas);
		}
		hud = await criarInterface(cena, camera, renderer);
		sistemas.push(hud);
	} catch (erro) {
		await fisica?.catch(() => {});
		parar();
		throw erro;
	}
	return {
		atualizar(dt) { for (const s of sistemas) s?.atualizar(dt); },
		pausado: hud.pausado,
		atualizarPausado: hud.atualizar, // com o jogo pausado, só a interface anda
		interface: hud.camada, // para fotos e vídeos
		desenhar: sistemas.find((s) => s?.desenhar)?.desenhar,
		parar,
	};
}
