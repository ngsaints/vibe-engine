// Ações do grupo "fases" (registro: compartilhado/acoes.mjs). A interface usa as mesmas funções.
import * as THREE from 'three';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, chamar, aoMudarFases, executar, avisar, trocarCena } from '../comum.js';
import { mudarModo } from '../interface/vista2d.js';
import { salvarAgora } from '../ponte.js';
import { projetoDePlaneta } from '../modelos-de-fase.js';

export const listar = () => chamar('/api/fases');

function bloco(nome, cor, [x, y], [l, a], dados) {
	const malha = new THREE.Mesh(new THREE.BoxGeometry(l, a, 1), new THREE.MeshStandardMaterial({ color: cor }));
	malha.name = nome;
	malha.position.set(x, y, 0);
	malha.userData = dados;
	return malha;
}

/** Cena de uma fase nova. "basica": chão e luzes. "2d": jogo de plataforma pronto para testar. */
export function projetoNovo(base) {
	if (base === 'planeta') return projetoDePlaneta(estado.editor.toJSON().project);
	const cena = new THREE.Scene();
	cena.name = 'Scene';
	if (base === '2d') {
		cena.userData.modo = '2d';
		const fixo = () => ({ fisica: { tipo: 'fixo' } });
		cena.add(
			bloco('chao', '#6fa653', [0, -0.5], [30, 1], fixo()),
			bloco('plataforma', '#8a6a47', [4, 2], [4, 0.5], fixo()),
			bloco('plataforma_movel', '#8b8d92', [-5, 3], [3, 0.5], { ...fixo(), movimento: [{ tipo: 'vaivem', eixo: 'x', distancia: 4, velocidade: 1 }] }),
			bloco('jogador', '#4c63f0', [0, 0.62], [0.8, 1.2], { fisica: { tipo: 'personagem', forma: 'caixa' }, controle: { velocidade: 4, pulo: 7 } }));
	}
	if (base === 'basica' || base === '2d') {
		if (base === 'basica') {
		const chao = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8fae82' }));
		chao.name = 'chao';
		chao.userData.fisica = { tipo: 'fixo' };
		cena.add(chao);
		}
		const ceu = new THREE.HemisphereLight('#ffffff', '#555555', 2);
		ceu.name = 'luz_ceu';
		ceu.position.set(0, 10, 0);
		const sol = new THREE.DirectionalLight('#ffffff', 2);
		sol.name = 'sol';
		sol.position.set(5, 10, 7);
		cena.add(ceu, sol);
	}
	if (base !== 'vazia') cena.background = new THREE.Color('#bcdcf5'); // céu
	cena.updateMatrixWorld(true); // sem isto as posições não vão para o arquivo
	const doisD = base === '2d';
	const camera = doisD ? new THREE.OrthographicCamera(-50, 50, 50, -50, 0, 10000) : new THREE.PerspectiveCamera(50, 1, 0.001, 1e10);
	camera.name = 'Camera';
	if (doisD) { camera.position.set(0, 3, 50); camera.zoom = 100 / 14; camera.updateProjectionMatrix(); }
	else { camera.position.set(0, 5, 10); camera.lookAt(0, 0, 0); }
	camera.updateMatrixWorld();
	return {
		metadata: {}, project: estado.editor.toJSON().project, camera: camera.toJSON(), controls: { center: doisD ? [0, 3, 0] : [0, 0, 0] },
		scene: cena.toJSON(), scripts: {}, backgroundType: base === 'vazia' ? 'Default' : 'Color', environmentType: 'Default',
	};
}

function exigirEdicao() {
	if (!estado.ativo) throw new Error('O editor não está pronto para mexer nas fases. Recarregue a página.');
	if (estado.jogando) throw new Error('Pare o jogo antes de mexer nas fases.');
}

async function salvarAntes() {
	if (!(await salvarAgora())) throw new Error('A fase atual não pôde ser salva, então nada foi alterado.');
}

export async function abrir(ref) {
	exigirEdicao();
	await salvarAntes();
	estado.ativo = false; // nada é salvo enquanto a cena está sendo trocada
	let dados;
	try {
		dados = await chamar('/api/fases', { op: 'abrir', fase: ref });
	} catch (e) {
		estado.ativo = true;
		throw e;
	}
	// Se a carga falhar no meio, o editor continua sem salvar para não estragar nenhuma fase.
	avisar(`Abrindo ${dados.fase.nome}...`);
	await trocarCena(async () => {
		estado.editor.clear();
		await estado.editor.fromJSON(dados.projeto);
		estado.fase = dados.fase;
		estado.ativo = true;
		aoMudarFases.avisar(); // luz, céu e vista 2D entram antes de preparar os sombreadores
	});
	return dados.fase;
}

export async function criar({ nome, pasta, copiarDe, base = 'basica', abrir: abrirDepois = true }) {
	exigirEdicao();
	await salvarAntes();
	const corpo = { op: 'criar', nome, pasta, copiarDe };
	if (!copiarDe) corpo.projeto = projetoNovo(base);
	const { fase } = await chamar('/api/fases', corpo);
	if (abrirDepois) await abrir(fase.id);
	aoMudarFases.avisar();
	return fase;
}

export async function organizar(opcoes) {
	exigirEdicao();
	const { fase } = await chamar('/api/fases', { op: 'organizar', ...opcoes });
	if (fase.id === estado.fase.id) estado.fase = fase;
	aoMudarFases.avisar();
	return fase;
}

export async function remover(ref) {
	exigirEdicao();
	const jogo = await listar();
	const alvo = jogo.fases.find((f) => f.id === ref) ?? jogo.fases.find((f) => f.nome.toLowerCase() === String(ref).toLowerCase());
	if (!alvo) throw new Error(`Fase "${ref}" não encontrada.`);
	if (alvo.id === estado.fase.id) {
		const outra = jogo.fases.find((f) => f.id !== alvo.id);
		if (!outra) throw new Error('O jogo precisa de pelo menos uma fase.');
		await abrir(outra.id);
	}
	const resultado = await chamar('/api/fases', { op: 'remover', fase: alvo.id });
	aoMudarFases.avisar();
	return { removida: resultado.removida, aberta: estado.fase.id };
}

/** Ajustes da fase aberta: modo 2D/3D e gravidade. */
export function configurar({ modo, gravidade }, daIA = true) {
	exigirEdicao();
	if (gravidade !== undefined) {
		const { editor } = estado;
		executar([new SetValueCommand(editor, editor.scene, 'userData', { ...editor.scene.userData, gravidade })], 'gravidade da fase', daIA);
	}
	if (modo !== undefined) mudarModo(modo, daIA);
	const dados = estado.editor.scene.userData;
	return { fase: estado.fase.id, modo: dados.modo ?? '3d', gravidade: dados.gravidade ?? 9.81 };
}

export default {
	configurar_fase(opcoes) {
		return configurar(opcoes);
	},
	async criar_fase(opcoes) {
		const fase = await criar(opcoes);
		return { fase, aberta: estado.fase.id };
	},
	async abrir_fase({ fase }) {
		return { aberta: await abrir(fase) };
	},
	async organizar_fase(opcoes) {
		return { fase: await organizar(opcoes) };
	},
	async remover_fase({ fase }) {
		return remover(fase);
	},
};
