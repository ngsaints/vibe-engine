// Modo 2D: câmera de frente, sem girar, com grade no plano XY. O modo é guardado na fase (cena.userData.modo).
import * as THREE from 'three';
import { estado, avisar, aoMudarFases, executar, definirBotao } from '../comum.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';

let grade, aplicado = '3d', vista3d = null, botaoModo = null;

export const modoAtual = () => (estado.editor.scene.userData.modo === '2d' ? '2d' : '3d');

/** trocouDeFase: a câmera salva na fase que entrou vale mais que a lembrança da anterior. */
function aplicar(modo, trocouDeFase = false) {
	const { editor } = estado;
	if (botaoModo) definirBotao(botaoModo, modo === '2d' ? '2D' : '3D', 'modo');
	grade.visible = modo === '2d';
	editor.controls.rotationSpeed = modo === '2d' ? 0 : 0.005;
	if (modo === '2d') {
		if (aplicado !== '2d' && editor.camera.isPerspectiveCamera) vista3d = { posicao: editor.camera.position.clone(), centro: editor.controls.center.clone() };
		editor.setCameraType('orthographic');
		const camera = editor.camera;
		// Ao reabrir uma fase 2D, mantém o enquadramento salvo se ele já olha de frente.
		const deFrente = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).z < -0.999;
		if (!deFrente) {
			editor.controls.center.set(0, 3, 0);
			camera.position.set(0, 3, 50);
			camera.quaternion.identity();
			camera.zoom = (camera.top - camera.bottom) / 14;
			camera.updateProjectionMatrix();
		}
	} else if (editor.camera.isOrthographicCamera || (aplicado === '2d' && !trocouDeFase)) {
		editor.setCameraType('perspective');
		editor.controls.center.copy(vista3d?.centro ?? new THREE.Vector3());
		editor.camera.position.copy(vista3d?.posicao ?? new THREE.Vector3(0, 5, 10));
		editor.camera.lookAt(editor.controls.center);
	}
	aplicado = modo;
	editor.signals.windowResize.dispatch();
	editor.signals.cameraChanged.dispatch(editor.camera);
}

export function mudarModo(modo, daIA = false) {
	if (estado.jogando) throw new Error('Pare o jogo antes de mudar o modo.');
	const { editor } = estado;
	executar([new SetValueCommand(editor, editor.scene, 'userData', { ...editor.scene.userData, modo })], `modo ${modo.toUpperCase()}`, daIA);
	aplicar(modo);
}

export function alternarModo() {
	try { mudarModo(modoAtual() === '2d' ? '3d' : '2d'); } catch (e) { avisar(e.message, true); }
}

export function montarVista(botao) {
	const { editor } = estado;
	botaoModo = botao;
	grade = new THREE.GridHelper(60, 60, '#6b78d8', '#b9bfdd');
	grade.rotation.x = Math.PI / 2;
	grade.position.z = -0.5;
	grade.visible = false;
	editor.sceneHelpers.add(grade);
	aoMudarFases.ouvir(() => aplicar(modoAtual(), true));
	editor.signals.historyChanged.add(() => { if (estado.ativo && modoAtual() !== aplicado) aplicar(modoAtual()); });
}
