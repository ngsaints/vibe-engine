// Câmera e atalhos no estilo Unreal. A lista exibida na ajuda fica em LISTA.
import * as THREE from 'three';
import { estado, avisar, elemento, botao, botaoFechar, painelLateral } from '../comum.js';
import { duplicar } from '../acoes/cena.js';
import { alternarJogo } from './barra.js';
import { alternarNavegador } from './navegador-assets.js';
import { salvarAgora } from '../ponte.js';
import { ehPlaneta, planetaDe, cimaEm, emPeNoPlaneta } from '../runtime/planeta.js';
import { executar } from '../comum.js';
import { SetPositionCommand } from '../../editor/js/commands/SetPositionCommand.js';
import { SetRotationCommand } from '../../editor/js/commands/SetRotationCommand.js';
import { montarSelecao } from './selecao.js';

export const LISTA = [
	['Shift + arrastar', 'Caixa de seleção (esquerda para a direita: só o que cabe dentro; direita para a esquerda: tudo o que toca)'],
	['Shift + clique', 'Somar ou tirar um objeto da seleção'],
	['Ctrl+G / Ctrl+Shift+G', 'Agrupar / desagrupar os objetos escolhidos'],
	['Ctrl+A', 'Escolher todos os objetos'],
	['Alt+C', 'Copiar as informações do objeto para a IA'],
	['Botão direito + mouse', 'Olhar ao redor'],
	['Botão direito + W A S D', 'Voar'],
	['Botão direito + E / Q', 'Subir / descer'],
	['Botão direito + roda', 'Mudar a velocidade do voo (também no controle Velocidade, no canto da vista)'],
	['V (ou o botão Modo livre)', 'Voar sem segurar o mouse; arraste para olhar'],
	['Controle (joystick)', 'Analógico esquerdo anda, direito olha, gatilhos sobem e descem, LB/RB velocidade'],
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
	let voando = false, livre = false, arrastando = false, distancia = 10, anterior = 0;
	const MINIMA = 0.5, MAXIMA = 5000; // metros por segundo
	let manual = null; // null: automática
	try { manual = Number(localStorage.getItem('me-voo-velocidade')) || null; } catch { /* sem armazenamento */ }
	let cenario = { centro: new THREE.Vector3(), raio: 0, quando: 0 };

	/** Esfera que envolve a fase (sem luzes, câmeras e auxiliares), refeita de vez em quando. */
	function medirCenario() {
		const agora = performance.now();
		if (agora - cenario.quando < 1500) return cenario;
		const caixa = new THREE.Box3(), parte = new THREE.Box3();
		for (const o of editor.scene.children) {
			if (o.isLight || o.isCamera || o.userData.particula || !o.visible) continue;
			parte.setFromObject(o);
			if (!parte.isEmpty() && Number.isFinite(parte.min.x + parte.max.x)) caixa.union(parte);
		}
		cenario = caixa.isEmpty() ? { centro: new THREE.Vector3(), raio: 0, quando: agora } : { centro: caixa.getCenter(new THREE.Vector3()), raio: caixa.getSize(new THREE.Vector3()).length() / 2, quando: agora };
		return cenario;
	}

	/** Automática: devagar para ajustar de perto, cada vez mais rápida quanto mais longe do cenário. */
	function automatica() {
		const { centro, raio } = medirCenario();
		const fora = Math.max(editor.camera.position.distanceTo(centro) - raio, 0);
		return THREE.MathUtils.clamp(4 + fora * 0.6 + raio * 0.05, 4, 3000);
	}
	const velocidadeAgora = () => manual ?? automatica();
	let botaoLivre = null;
	const giro = new THREE.Euler(0, 0, 0, 'YXZ');
	const mudou = () => editor.signals.cameraChanged.dispatch(editor.camera);

	const olhar = (dx, dy) => {
		giro.setFromQuaternion(editor.camera.quaternion);
		giro.y -= dx;
		giro.x = THREE.MathUtils.clamp(giro.x - dy, -1.55, 1.55);
		editor.camera.quaternion.setFromEuler(giro);
	};
	/** Mantém a órbita coerente: o centro fica à frente da nova posição. */
	const recentrar = () => editor.controls.center.set(0, 0, -distancia).applyQuaternion(editor.camera.quaternion).add(editor.camera.position);
	let mostrarVelocidade = () => {};
	function definirVelocidade(valor) {
		manual = valor === null ? null : THREE.MathUtils.clamp(valor, MINIMA, MAXIMA);
		try { if (manual === null) localStorage.removeItem('me-voo-velocidade'); else localStorage.setItem('me-voo-velocidade', String(manual)); } catch { /* sem armazenamento */ }
		mostrarVelocidade();
	}
	const mudarVelocidade = (vezes) => definirVelocidade(velocidadeAgora() * vezes);

	function passo(agora) {
		if (!voando && !livre) return;
		const dt = Math.min((agora - anterior) / 1000, 0.1);
		anterior = agora;
		const eixo = (mais, menos) => (teclas.has(mais) ? 1 : 0) - (teclas.has(menos) ? 1 : 0);
		const mover = new THREE.Vector3(eixo('KeyD', 'KeyA'), 0, eixo('KeyS', 'KeyW')).applyQuaternion(editor.camera.quaternion);
		mover.y += eixo('KeyE', 'KeyQ');
		if (mover.lengthSq() > 0) {
			const rapido = teclas.has('ShiftLeft') || teclas.has('ShiftRight') ? 3 : 1;
			editor.camera.position.addScaledVector(mover.normalize(), velocidadeAgora() * rapido * dt);
			mudou();
		}
		requestAnimationFrame(passo);
	}

	function parar() {
		arrastando = false;
		if (!voando) return;
		voando = false;
		if (!livre) teclas.clear();
		recentrar();
	}

	const comecar = () => {
		distancia = Math.max(editor.camera.position.distanceTo(editor.controls.center), 1);
		anterior = performance.now();
	};

	/** Modo livre: as teclas voam sem segurar o mouse; arrastar com qualquer botão olha em volta. */
	function modoLivre(ligar = !livre) {
		if (ligar && (estado.jogando || !editor.camera.isPerspectiveCamera || editor.viewportCamera !== editor.camera)) return avisar('O modo livre vale na vista 3D do editor.', true);
		if (ligar === livre) return;
		livre = ligar;
		botaoLivre?.classList.toggle('me-destaque', livre);
		teclas.clear();
		if (livre) {
			editor.deselect();
			comecar();
			if (!voando) requestAnimationFrame(passo);
			avisar('Modo livre: W A S D voam, E/Q sobem e descem, arraste para olhar. V ou Esc sai.');
		} else recentrar();
	}

	// Controle (joystick): vale sempre que o jogo não está rodando, sem precisar ligar nada.
	let anteriorDoControle = performance.now(), movendo = false, apertados = '';
	function controle(agora) {
		requestAnimationFrame(controle);
		const dt = Math.min((agora - anteriorDoControle) / 1000, 0.1);
		anteriorDoControle = agora;
		if (estado.jogando || document.hidden) return;
		const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
		if (!pad) return;
		const eixo = (n) => (Math.abs(pad.axes[n] ?? 0) < 0.16 ? 0 : pad.axes[n]);
		const valor = (n) => pad.buttons[n]?.value ?? 0;
		const andar = [eixo(0), eixo(1)], virar = [eixo(2), eixo(3)], subir = valor(7) - valor(6);
		const ombros = `${valor(4) > 0.5}${valor(5) > 0.5}`;
		if (ombros !== apertados) {
			if (valor(5) > 0.5) mudarVelocidade(1.25);
			else if (valor(4) > 0.5) mudarVelocidade(0.8);
			apertados = ombros;
		}
		if (!andar[0] && !andar[1] && !virar[0] && !virar[1] && !subir) {
			if (movendo) { movendo = false; recentrar(); }
			return;
		}
		const camera = editor.camera;
		if (!movendo) { movendo = true; distancia = Math.max(camera.position.distanceTo(editor.controls.center), 1); }
		if (camera.isOrthographicCamera) {
			// no 2D: o analógico arrasta a vista e os gatilhos aproximam
			camera.position.x += andar[0] * velocidadeAgora() * 2 * dt;
			camera.position.y -= andar[1] * velocidadeAgora() * 2 * dt;
			editor.controls.center.x = camera.position.x;
			editor.controls.center.y = camera.position.y;
			camera.zoom *= 1 + subir * dt;
			camera.updateProjectionMatrix();
		} else {
			olhar(virar[0] * 2.2 * dt, virar[1] * 1.8 * dt);
			const mover = new THREE.Vector3(andar[0], 0, andar[1]).applyQuaternion(camera.quaternion);
			mover.y += subir;
			camera.position.addScaledVector(mover, velocidadeAgora() * (valor(10) > 0.5 ? 3 : 1) * dt);
			recentrar();
		}
		mudou();
	}
	requestAnimationFrame(controle);

	// Captura antes dos controles originais, que usavam o botão direito para arrastar a vista.
	area.addEventListener('pointerdown', (e) => {
		if (estado.jogando || e.target.tagName !== 'CANVAS' || editor.viewportCamera !== editor.camera) return;
		if (editor.camera.isOrthographicCamera) return; // em 2D o botão direito arrasta a vista
		if (e.button !== 2 && !livre) return;
		e.stopPropagation();
		e.preventDefault();
		e.target.setPointerCapture(e.pointerId);
		if (livre) { arrastando = true; return; }
		comecar();
		voando = true;
		requestAnimationFrame(passo);
	}, true);
	area.addEventListener('pointermove', (e) => {
		if (!voando && !arrastando) return;
		if (voando && !(e.buttons & 2)) return parar();
		if (arrastando && !e.buttons) { arrastando = false; return; }
		e.stopPropagation();
		olhar(e.movementX * 0.003, e.movementY * 0.003);
		mudou();
	}, true);
	window.addEventListener('pointerup', (e) => { if (livre) { arrastando = false; recentrar(); } else if (e.button === 2) parar(); }, true);
	window.addEventListener('blur', parar);
	area.addEventListener('wheel', (e) => {
		if (!voando && !livre) return;
		e.stopPropagation();
		e.preventDefault();
		mudarVelocidade(e.deltaY > 0 ? 0.8 : 1.25);
	}, { capture: true, passive: false });

	botaoLivre = botao('Modo livre', () => modoLivre(), { icone: 'camera', titulo: 'Voar pela fase com W A S D (V)' });
	botaoLivre.classList.add('me-vidro');

	// Velocidade de voo (e de andar pela vista 2D): sempre à vista, em escala logarítmica, de 0,5 a 5000 m/s.
	const controleDeVelocidade = elemento('div', 'me-vidro me-velocidade');
	const barra = elemento('input');
	Object.assign(barra, { type: 'range', min: 0, max: 1000, step: 1 });
	barra.setAttribute('aria-label', 'Velocidade do voo');
	const numero = elemento('b', 'me-velocidade-valor');
	const automatico = botao('Auto', () => definirVelocidade(null), { titulo: 'Velocidade automática: aumenta quanto mais longe do cenário' });
	const logaritmo = Math.log(MAXIMA / MINIMA);
	const formatar = (v) => (v >= 100 ? Math.round(v) : v >= 10 ? v.toFixed(0) : v.toFixed(1)).toString().replace('.', ',');
	mostrarVelocidade = () => {
		const v = velocidadeAgora();
		numero.textContent = formatar(v) + ' m/s';
		automatico.classList.toggle('me-destaque', manual === null);
		if (document.activeElement !== barra) barra.value = String(Math.round((Math.log(v / MINIMA) / logaritmo) * 1000));
	};
	barra.addEventListener('input', () => definirVelocidade(MINIMA * Math.exp((Number(barra.value) / 1000) * logaritmo)));
	controleDeVelocidade.append(elemento('span', 'me-velocidade-rotulo', 'Velocidade'), barra, numero, automatico);
	const canto = elemento('div', 'me-canto-da-vista');
	canto.append(controleDeVelocidade, botaoLivre);
	area.appendChild(canto);
	setInterval(() => { if (!canto.hidden && !document.hidden) mostrarVelocidade(); }, 250);
	mostrarVelocidade();
	editor.signals.startPlayer.add(() => { modoLivre(false); canto.hidden = true; });
	editor.signals.stopPlayer.add(() => (canto.hidden = false));

	return {
		modoLivre,
		get livre() { return livre; },
		tecla(e, apertada) {
			if (!voando && !livre) return false;
			if (livre && (e.ctrlKey || e.metaKey || e.altKey)) return false; // atalhos como Ctrl+S seguem valendo
			apertada ? teclas.add(e.code) : teclas.delete(e.code);
			return true;
		},
	};
}

export function montarAtalhos() {
	const { editor } = estado;
	const voo = montarVoo();
	montarSelecao(voo);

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
		if (!digitando(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyV' || (voo.livre && e.code === 'Escape'))) { consumir(e); return voo.modoLivre(); }
		if (!digitando(e.target) && voo.tecla(e, true)) return consumir(e);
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
