// Prévia animada da água dentro do editor (no jogo quem desenha é runtime/agua.js).
import { estado } from '../comum.js';
import { criarAguaDe } from '../runtime/agua.js';

export function montarAgua() {
	const { editor } = estado;
	const vivas = new Map(); // uuid -> { superficie, chave }
	const inicio = performance.now();
	setInterval(() => {
		const agora = (performance.now() - inicio) / 1000; // o mesmo instante para todas as águas
		const presentes = new Set();
		if (!estado.jogando && !document.hidden) {
			editor.scene.traverse((objeto) => {
				const dados = objeto.userData.agua;
				if (!dados || !objeto.visible) return;
				presentes.add(objeto.uuid);
				// o traço do pincel muda só a máscara (ou as pinceladas): a superfície é aproveitada
				const chave = JSON.stringify({ ...dados, pintada: !!dados.pintada, pocas: undefined }) + (objeto.geometry ? objeto.geometry.uuid : '');
				let viva = vivas.get(objeto.uuid);
				if (viva?.chave !== chave) {
					viva?.superficie.descartar();
					viva = { superficie: criarAguaDe(objeto), chave };
					viva.superficie.malha.matrixAutoUpdate = false;
					editor.sceneHelpers.add(viva.superficie.malha);
					vivas.set(objeto.uuid, viva);
				}
				const retrato = dados.pintada?.dados ?? JSON.stringify(dados.pocas ?? null);
				if (viva.retrato !== undefined && viva.retrato !== retrato) viva.superficie.repintar?.(dados.pintada ?? dados.pocas);
				viva.retrato = retrato;
				objeto.updateWorldMatrix(true, false);
				viva.superficie.malha.matrix.copy(objeto.matrixWorld);
				viva.superficie.malha.matrixWorldNeedsUpdate = true;
				viva.superficie.atualizar(editor.scene, objeto.matrixWorld, agora);
			});
		}
		const sumiram = [...vivas.keys()].filter((id) => !presentes.has(id));
		for (const id of sumiram) { vivas.get(id).superficie.descartar(); vivas.delete(id); }
		if (vivas.size || sumiram.length) editor.signals.cameraChanged.dispatch(editor.camera); // redesenha a vista
	}, 40);
}
