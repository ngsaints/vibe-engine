// Prévia da vegetação dentro do editor (no jogo quem desenha é runtime/vegetacao.js).
// Fica entre os auxiliares da vista, para não entrar no arquivo da fase; por isso leva cópias das luzes.
import * as THREE from 'three';
import { estado } from '../comum.js';
import { criarVegetacao } from '../runtime/vegetacao.js';
import { luzesDaCena } from '../runtime/iluminacao.js';

const LIMITE_ANIMADO = 25000; // acima disso a prévia fica parada, para o editor não pesar

export function montarVegetacao() {
	const { editor } = estado;
	const vivas = new Map(); // uuid do terreno -> { vegetacao, chave, desde }
	const sol = new THREE.DirectionalLight(), ceu = new THREE.HemisphereLight();
	const inicio = performance.now();
	let comLuzes = false, mudouImagem = false;
	window.addEventListener('me-textura', () => (mudouImagem = true));

	setInterval(() => {
		const presentes = new Set();
		let mudou = mudouImagem, total = 0;
		mudouImagem = false;
		if (!estado.jogando && !document.hidden) {
			for (const terreno of editor.scene.children) {
				const dados = terreno.userData.vegetacao;
				if (!dados || !terreno.visible || terreno.geometry?.type !== 'TerrenoGeometry') continue;
				presentes.add(terreno.uuid);
				const chave = terreno.geometry.uuid + terreno.geometry.attributes.position.version + JSON.stringify(dados);
				let viva = vivas.get(terreno.uuid);
				if (viva?.chave !== chave && performance.now() - (viva?.desde ?? 0) > 110) {
					viva?.vegetacao.descartar();
					viva = { vegetacao: criarVegetacao(terreno.geometry, dados), chave, desde: performance.now() };
					viva.vegetacao.grupo.matrixAutoUpdate = false;
					editor.sceneHelpers.add(viva.vegetacao.grupo);
					vivas.set(terreno.uuid, viva);
					mudou = true;
				}
				if (!viva) continue;
				terreno.updateWorldMatrix(true, false);
				viva.vegetacao.grupo.matrix.copy(terreno.matrixWorld);
				viva.vegetacao.grupo.matrixWorldNeedsUpdate = true;
				total += viva.vegetacao.total;
				viva.vegetacao.atualizar((performance.now() - inicio) / 1000);
			}
		}
		for (const id of [...vivas.keys()].filter((i) => !presentes.has(i))) { vivas.get(id).vegetacao.descartar(); vivas.delete(id); mudou = true; }

		if (vivas.size) {
			if (!comLuzes) { editor.sceneHelpers.add(sol, sol.target, ceu); comLuzes = true; }
			const fase = luzesDaCena(editor.scene);
			sol.visible = !!fase.sol;
			ceu.visible = !!fase.ambiente;
			if (fase.sol) { sol.color.copy(fase.sol.color); sol.intensity = fase.sol.intensity; fase.sol.getWorldPosition(sol.position); fase.sol.target.getWorldPosition(sol.target.position); sol.target.updateMatrixWorld(); }
			if (fase.ambiente) { ceu.color.copy(fase.ambiente.color); ceu.groundColor.copy(fase.ambiente.groundColor); ceu.intensity = fase.ambiente.intensity; fase.ambiente.getWorldPosition(ceu.position); }
		} else if (comLuzes) {
			editor.sceneHelpers.remove(sol, sol.target, ceu);
			comLuzes = false;
		}
		if (mudou || (total && total <= LIMITE_ANIMADO)) editor.signals.cameraChanged.dispatch(editor.camera);
	}, 45);
}
