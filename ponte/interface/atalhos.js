// Câmera e atalhos no estilo Unreal. A lista exibida na ajuda fica em LISTA.
import * as THREE from 'three';
import { estado, avisar, elemento, botaoFechar, painelLateral } from '../comum.js';
import { duplicar } from '../acoes/cena.js';
import { alternarJogo } from './barra.js';
import { alternarNavegador } from './navegador-assets.js';
import { salvarAgora } from '../ponte.js';
import { ehPlaneta, planetaDe, cimaEm, emPeNoPlaneta } from '../runtime/planeta.js';
import { executar } from '../comum.js';
import { SetPositionCommand } from '../../editor/js/commands/SetPositionCommand.js';
import { SetRotationCommand } from '../../editor/js/commands/SetRotationCommand.js';

export const LISTA = [
	['Botão direito + mouse', 'Olhar ao redor'],
	['Botão direito + W A S D', 'Voar'],
	['Botão direito + E / Q', 'Subir / descer'],
	['Botão direito + roda', 'Mudar a velocidade do voo'],
	['Shift enquanto voa', 'Voar mais rápido'],
	['Botão esquerdo (arrastar)', 'Girar em volta'],
	['Roda', 'Aproximar / afastar'],
	['W / E / R', 'Mover / girar / escalar'],
	['Espaço', 'Alternar mover, girar, escalar'],
	['F', 'Focar no selecionado'],
	['End', 'Assentar no chão'],
	['Ctrl+D', 'Duplicar'],
	['Delete', 'Apagar'],
	['Ctrl+Z / Ctrl+Shift+Z', 'Desfazer / refazer'],
	['Ctrl+S', 'Salvar agora'],
	['Ctrl+Espaço', 'Abrir ou fechar o Conteúdo'],
	['Alt+P / Esc', 'Jogar / parar'],
	['Alt+G / H / J / K', 'Perspectiva / frente (2D) / topo / lado'],
];

let ajuda;
export function alternarAjuda() {
	ajuda.hidden = !ajuda.hidden;
}

export function assentar(objeto) {
	const { editor } = estado;
	const planeta = !ehPlaneta(objeto) && planetaDe(editor.scene, objeto.position);
	if (planeta) {
		const lugar = emPeNoPlaneta(objeto, planeta, cimaEm(planeta, objeto.position));
		return executar([new SetPositionCommand(editor, objeto, lugar.posicao), new SetRotationCommand(editor, objeto, new THREE.Euler().setFromQuaternion(lugar.rotacao, objeto.rotation.order))], `assentar ${objeto.name}`, false);
	}
	const caixa = new THREE.Box3().setFromObject(objeto);
	if (caixa.isEmpty()) return;
	const centro = caixa.getCenter(new THREE.Vector3());
	const raio = new THREE.Raycaster(new THREE.Vector3(centro.x, caixa.max.y, centro.z), new THREE.Vector3(0, -1, 0));
	raio.camera = editor.camera;
	const outros = editor.scene.children.filter((o) => o !== objeto && !o.isSprite);
	const apoio = raio.intersectObjects(outros, true).find((i) => i.object.isMesh);
	const nova = objeto.position.clone();
	nova.y += (apoio ? apoio.point.y : 0) - caixa.min.y;
	editor.execute(new SetPositionCommand(editor, objeto, nova));
}

function vista(direcao) {
	const { editor } = estado;
	const centro = editor.controls.center;
	const distancia = Math.max(editor.camera.position.distanceTo(centro), 5);
	if (direcao) editor.camera.position.copy(centro).addScaledVector(direcao, distancia);
	else editor.camera.position.copy(centro).add(new THREE.Vector3(0, 0.5, 1).normalize().multiplyScalar(distancia));
	editor.camera.lookAt(centro);
	editor.signals.cameraChanged.dispatch(editor.camera);
}

function montarVoo() {
	const { editor } = estado;
	const area = document.getElementById('viewport');
	const teclas = new Set();
	let voando = false, velocidade = 6, distancia = 10, anterior = 0;
	const giro = new THREE.Euler(0, 0, 0, 'YXZ');
	const mudou = () => editor.signals.cameraChanged.dispatch(editor.camera);

	function passo(agora) {
		if (!voando) return;
		const dt = Math.min((agora - anterior) / 1000, 0.1);
		anterior = agora;
		const eixo = (mais, menos) => (teclas.has(mais) ? 1 : 0) - (teclas.has(menos) ? 1 : 0);
		const mover = new THREE.Vector3(eixo('KeyD', 'KeyA'), 0, eixo('KeyS', 'KeyW')).applyQuaternion(editor.camera.quaternion);
		mover.y += eixo('KeyE', 'KeyQ');
		if (mover.lengthSq() > 0) {
			const rapido = teclas.has('ShiftLeft') || teclas.has('ShiftRight') ? 3 : 1;
			editor.camera.position.addScaledVector(mover.normalize(), velocidade * rapido * dt);
			mudou();
		}
		requestAnimationFrame(passo);
	}

	function parar() {
		if (!voando) return;
		voando = false;
		teclas.clear();
		// Mantém a órbita coerente: o centro fica à frente da nova posição.
		editor.controls.center.set(0, 0, -distancia).applyQuaternion(editor.camera.quaternion).add(editor.camera.position);
	}

	// Captura antes dos controles originais, que usavam o botão direito para arrastar a vista.
	area.addEventListener('pointerdown', (e) => {
		if (e.button !== 2 || estado.jogando || e.target.tagName !== 'CANVAS' || editor.viewportCamera !== editor.camera) return;
		if (editor.camera.isOrthographicCamera) return; // em 2D o botão direito arrasta a vista
		e.stopPropagation();
		e.preventDefault();
		e.target.setPointerCapture(e.pointerId);
		distancia = Math.max(editor.camera.position.distanceTo(editor.controls.center), 1);
		voando = true;
		anterior = performance.now();
		requestAnimationFrame(passo);
	}, true);
	area.addEventListener('pointermove', (e) => {
		if (!voando) return;
		if (!(e.buttons & 2)) return parar();
		giro.setFromQuaternion(editor.camera.quaternion);
		giro.y -= e.movementX * 0.003;
		giro.x = THREE.MathUtils.clamp(giro.x - e.movementY * 0.003, -1.55, 1.55);
		editor.camera.quaternion.setFromEuler(giro);
		mudou();
	}, true);
	window.addEventListener('pointerup', (e) => { if (e.button === 2) parar(); }, true);
	window.addEventListener('blur', parar);
	area.addEventListener('wheel', (e) => {
		if (!voando) return;
		e.stopPropagation();
		e.preventDefault();
		velocidade = THREE.MathUtils.clamp(velocidade * (e.deltaY > 0 ? 0.8 : 1.25), 0.5, 200);
		avisar(`Velocidade do voo: ${velocidade.toFixed(1)}`);
	}, { capture: true, passive: false });

	return {
		tecla(e, apertada) {
			if (!voando) return false;
			apertada ? teclas.add(e.code) : teclas.delete(e.code);
			return true;
		},
	};
}

export function montarAtalhos() {
	const { editor } = estado;
	const voo = montarVoo();

	ajuda = elemento('div', 'me-vidro me-painel me-painel-ajuda');
	ajuda.hidden = true;
	const tabela = elemento('table', 'me-tabela');
	for (const [tecla, efeito] of LISTA) {
		const linha = tabela.insertRow();
		linha.insertCell().append(elemento('span', 'me-tecla', tecla));
		linha.insertCell().textContent = efeito;
	}
	const topo = elemento('div', 'me-cabecalho');
	topo.append(elemento('div', 'me-titulo', 'Atalhos (estilo Unreal)'), botaoFechar(alternarAjuda));
	ajuda.append(topo, tabela);
	document.body.appendChild(ajuda);
	painelLateral(ajuda, alternarAjuda);

	const digitando = (alvo) => alvo instanceof HTMLElement && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName));
	const consumir = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };

	// Em "window" na fase de captura: roda antes dos atalhos originais do editor.
	window.addEventListener('keydown', (e) => {
		if (!e.isTrusted) return; // teclas simuladas pelo teste de jogo
		if (e.altKey && e.code === 'KeyP') { consumir(e); return alternarJogo(); }
		if (estado.jogando) {
			if (e.code === 'Escape') { consumir(e); alternarJogo(); return; }
			return;
		}
		if (voo.tecla(e, true)) return consumir(e);
		if (digitando(e.target)) return;
		const ctrl = e.ctrlKey || e.metaKey;
		const selecionado = editor.selected;
		if (ctrl && e.code === 'Space') { consumir(e); alternarNavegador(); }
		else if (ctrl && e.code === 'KeyS') { consumir(e); salvarAgora(); }
		else if (ctrl && e.code === 'KeyD') {
			consumir(e);
			if (!selecionado) return;
			try { duplicar(selecionado, { daIA: false }); } catch (erro) { avisar(erro.message, true); }
		} else if (e.code === 'Space') {
			consumir(e);
			const ordem = ['translate', 'rotate', 'scale'];
			editor.modoAtual = ordem[(ordem.indexOf(editor.modoAtual ?? 'translate') + 1) % 3];
			editor.signals.transformModeChanged.dispatch(editor.modoAtual);
		} else if (e.code === 'End' && selecionado?.parent) { consumir(e); assentar(selecionado); }
		else if (e.altKey && e.code === 'KeyG') { consumir(e); vista(null); }
		else if (e.altKey && e.code === 'KeyH') { consumir(e); vista(new THREE.Vector3(0, 0, 1)); }
		else if (e.altKey && e.code === 'KeyJ') { consumir(e); vista(new THREE.Vector3(0, 1, 0.001).normalize()); }
		else if (e.altKey && e.code === 'KeyK') { consumir(e); vista(new THREE.Vector3(1, 0, 0)); }
	}, true);
	window.addEventListener('keyup', (e) => { if (e.isTrusted) voo.tecla(e, false); }, true);
	editor.signals.transformModeChanged.add((modo) => (editor.modoAtual = modo));
}
