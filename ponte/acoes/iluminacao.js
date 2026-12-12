// Ações do grupo "iluminacao" (registro: compartilhado/acoes.mjs). O painel usa a mesma função.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, executar, avisar } from '../comum.js';
import { CLIMAS, completar, aplicarIluminacao, luzesDaCena, carregarCeu, ceuCarregado } from '../runtime/iluminacao.js';
import { VISUAL_PADRAO, completarVisual, temVisual } from '../runtime/visual.js';
import { validar } from '../../compartilhado/sdk.mjs';

const conferir = (nome, dados) => {
	const erro = validar(nome, dados);
	if (erro) throw new Error(erro);
	return dados;
};

export function mudarIluminacao(mudancas, daIA = true) {
	const { editor } = estado;
	const userData = { ...editor.scene.userData };
	const comandos = [];
	let dados;
	const informadas = Object.entries(mudancas).filter(([, v]) => v !== undefined);
	const doVisual = Object.fromEntries(informadas.filter(([k]) => k in VISUAL_PADRAO));
	const daLuz = Object.fromEntries(informadas.filter(([k]) => !(k in VISUAL_PADRAO)));
	const soVisual = Object.keys(doVisual).length > 0 && Object.keys(daLuz).length === 0;
	if (Object.keys(doVisual).length) {
		conferir('visual', doVisual);
		const visual = completarVisual({ ...userData.visual, ...doVisual });
		if (temVisual(visual)) userData.visual = visual;
		else delete userData.visual;
	}
	if (mudancas.clima === 'nenhuma') delete userData.iluminacao;
	else if (!soVisual) {
		const atual = userData.iluminacao ?? {};
		const trocou = mudancas.clima && mudancas.clima !== atual.clima;
		// Ao trocar de clima, céu, sol e neblina voltam ao padrão dele; as sombras continuam como estavam.
		const base = trocou ? { clima: mudancas.clima, ...(atual.sombras !== undefined ? { sombras: atual.sombras } : {}) } : atual;
		const pedido = daLuz;
		const ceuNovo = pedido.ceu && pedido.ceu !== base.ceu;
		// A neblina tem a cor do clima e taparia um céu próprio: ele entra sem ela.
		dados = completar({ ...base, ...(ceuNovo ? { neblina: 0, giroCeu: 0 } : {}), ...pedido });
		if (!dados.ceu) { delete dados.ceu; delete dados.giroCeu; }
		conferir('iluminacao', dados);
		userData.iluminacao = dados;
		const { sol, ambiente } = luzesDaCena(editor.scene);
		if (!sol) { const novo = new THREE.DirectionalLight(); novo.name = 'sol'; comandos.push(new AddObjectCommand(editor, novo)); }
		if (!ambiente) { const novo = new THREE.HemisphereLight(); novo.name = 'luz_ceu'; novo.position.set(0, 10, 0); comandos.push(new AddObjectCommand(editor, novo)); }
	}
	comandos.push(new SetValueCommand(editor, editor.scene, 'userData', userData));
	if (dados?.sombras) editor.config.setKey('project/renderer/shadows', true);
	executar(comandos, 'iluminação', daIA);
	sincronizarLuz();
	return { ...(dados ?? userData.iluminacao ?? { clima: 'nenhuma' }), ...userData.visual };
}

/** Usa (ou, com texto vazio, tira) um céu próprio, só depois de confirmar que o arquivo abre. */
export async function mudarComCeu(mudancas, daIA = true) {
	const textura = mudancas.ceu ? await carregarCeu(mudancas.ceu) : null;
	const resultado = mudarIluminacao(mudancas, daIA);
	const { width, height } = textura?.image ?? {};
	if (width && Math.abs(width / height - 2) > 0.1) return { ...resultado, aviso: `A imagem é ${width}x${height}; um céu 360° tem proporção 2:1, então ela vai aparecer distorcida.` };
	return resultado;
}

const pedidos = new Set();

/** Mantém a vista do editor igual aos dados da fase (usada também ao desfazer). */
export function sincronizarLuz() {
	const { editor } = estado;
	const arquivo = editor.scene.userData.iluminacao?.ceu;
	if (arquivo && !ceuCarregado(arquivo) && !pedidos.has(arquivo)) {
		pedidos.add(arquivo); // ao terminar de carregar, aplica de novo
		carregarCeu(arquivo).then(sincronizarLuz, (e) => avisar(e.message, true)).finally(() => pedidos.delete(arquivo));
	}
	if (!aplicarIluminacao(editor.scene)) return;
	editor.backgroundType = editor.scene.userData.iluminacao ? 'Equirectangular' : editor.scene.background?.isColor ? 'Color' : 'Default';
	editor.signals.sceneGraphChanged.dispatch(); // a aba Scene mostra o céu e a neblina novos
	editor.signals.cameraChanged.dispatch(editor.camera);
}

export default {
	configurar_iluminacao(opcoes) {
		return mudarComCeu(opcoes);
	},
};
