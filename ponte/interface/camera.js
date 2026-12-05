// Painel "Câmera": personagem principal, tipo de câmera e visor ao vivo do que o jogador vai ver.
import * as THREE from 'three';
import { estado, avisar, elemento, botao, aoMudarFases, painelLateral } from '../comum.js';
import { icone } from './tema.js';
import { TIPOS_DE_CAMERA, posar, alvoDaCamera, personagemPrincipal, aplicarVistaFixa } from '../runtime/camera.js';
import { mudarCamera, definirPrincipal } from '../acoes/camera.js';

const ICONE = { vista: 'janela', fixa: 'camera', terceira: 'personagem', primeira: 'olho', cima: 'baixo', lateral: 'direita' };
const CURTO = { vista: 'Do editor', fixa: 'Fixa', terceira: '3ª pessoa', primeira: '1ª pessoa', cima: 'De cima', lateral: 'Lateral' };
let painel, visor, pintor, controles;
let previa = {}; // valores sendo arrastados, ainda não gravados

/** Leva os valores de agora ao jogo que está rodando no editor. */
function aoVivo() {
	if (!estado.jogando) return;
	const cena = estado.editor.scene;
	window.dispatchEvent(new CustomEvent('me-camera', { detail: { cena: cena.uuid, principal: cena.userData.principal, camera: { tipo: 'vista', ...cena.userData.camera, ...previa } } }));
}

function tentar(fn) {
	previa = {};
	try { fn(); } catch (e) { avisar(e.message, true); }
	desenhar();
}

function linha(rotulo, controle) {
	const l = elemento('label', 'me-linha');
	l.append(elemento('span', '', rotulo), controle);
	return l;
}

function deslizante(chave, valor, min, max) {
	const caixa = elemento('span', 'me-deslizante');
	const i = elemento('input'), numero = elemento('b', '', valor);
	Object.assign(i, { type: 'range', min, max, step: 0.25, value: valor });
	// Arrastando: só o visor muda. Ao soltar: grava (um único desfazer).
	i.addEventListener('input', () => { numero.textContent = i.value; previa[chave] = Number(i.value); aoVivo(); });
	i.addEventListener('change', () => tentar(() => mudarCamera({ [chave]: Number(i.value) }, false)));
	caixa.append(i, numero);
	return caixa;
}

/** Desenha a cena como a câmera do jogo vai ver: monta a câmera e chama "desenhar" com ela. */
export function verPelaCameraDoJogo(largura, altura, desenhar, ajustes = {}) {
	const { editor } = estado;
	const cena = editor.scene;
	const d = { tipo: 'vista', ...cena.userData.camera, ...ajustes };
	let camera = editor.viewportCamera.clone();
	const alvo = TIPOS_DE_CAMERA[d.tipo].distancia !== undefined ? alvoDaCamera(cena, d) : null;
	const escondidos = [];
	if (d.tipo === 'fixa') aplicarVistaFixa(camera, d.vista);
	else if (alvo) {
		if (d.tipo !== 'lateral' || !camera.isOrthographicCamera) camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);
		const { posicao, foco, cima } = posar(cena, d, alvo);
		camera.position.copy(posicao);
		if (cima) camera.up.copy(cima);
		camera.lookAt(foco);
		if (d.tipo === 'primeira') alvo.traverse((o) => { if (o.isMesh && !o.userData.particula && o.visible) { o.visible = false; escondidos.push(o); } });
	}
	if (camera.isPerspectiveCamera) camera.aspect = largura / altura;
	else { const meia = (camera.top - camera.bottom) / 2; camera.left = -meia * (largura / altura); camera.right = meia * (largura / altura); }
	camera.updateProjectionMatrix();
	const fundo = cena.background;
	if (fundo === null) cena.background = new THREE.Color('#9aa3b5');
	try { desenhar(cena, camera); } finally {
		cena.background = fundo;
		escondidos.forEach((o) => (o.visible = true));
	}
}

function atualizarVisor() {
	if (painel.hidden) return;
	visor.hidden = estado.jogando; // com o jogo rodando, o ajuste aparece direto nele
	if (estado.jogando || estado.editor.carregando || document.hidden) return;
	const largura = visor.clientWidth || 276, altura = Math.round(largura * 0.6);
	pintor.setSize(largura, altura);
	verPelaCameraDoJogo(largura, altura, (cena, camera) => pintor.render(cena, camera), previa);
}

function desenhar() {
	if (painel.hidden) return;
	const { editor } = estado;
	const d = editor.scene.userData.camera ?? { tipo: 'vista' };
	const principal = personagemPrincipal(editor.scene);
	const candidatos = editor.scene.children.filter((o) => !o.isLight && !o.isCamera && !['TerrenoGeometry', 'PlanetaGeometry'].includes(o.geometry?.type));
	const quem = elemento('select', 'me-campo');
	if (!principal) quem.add(new Option('Escolha...', '', true, true));
	for (const o of candidatos) quem.add(new Option(o.name || o.type, o.uuid, false, o === principal));
	quem.addEventListener('change', () => quem.value && tentar(() => definirPrincipal(editor.scene.getObjectByProperty('uuid', quem.value), false)));
	const grade = elemento('div', 'me-grade-efeitos');
	for (const tipo of Object.keys(TIPOS_DE_CAMERA)) grade.append(botao(CURTO[tipo], () => tentar(() => mudarCamera({ tipo }, false)), { classe: 'me-bloco' + (d.tipo === tipo ? ' me-destaque' : ''), icone: ICONE[tipo] }));
	const itens = [linha('Personagem principal', quem), grade];
	const padrao = TIPOS_DE_CAMERA[d.tipo];
	if (padrao.distancia !== undefined) {
		if (d.tipo !== 'primeira') itens.push(linha('Distância', deslizante('distancia', d.distancia ?? padrao.distancia, 1, 40)));
		itens.push(linha('Altura', deslizante('altura', d.altura ?? padrao.altura, 0, 40)));
	}
	if (d.tipo === 'fixa') itens.push(botao('Salvar a vista de agora', () => tentar(() => mudarCamera({ tipo: 'fixa' }, false)), { classe: 'me-largo', icone: 'camera' }));
	const dica = {
		vista: 'O jogo usa a vista que estiver no editor quando você apertar Jogar.',
		fixa: 'A câmera fica parada na vista salva.',
		terceira: 'Segue por trás. No jogo, arraste com o mouse para girar.',
		primeira: 'Pelos olhos do personagem. Arraste para olhar em volta.',
		cima: 'Acompanha de cima.',
		lateral: 'Acompanha de lado, bom para jogos 2D.',
	}[d.tipo];
	itens.push(elemento('div', 'me-texto', dica));
	controles.replaceChildren(...itens);
}

export function alternarCamera() {
	painel.hidden = !painel.hidden;
	previa = {};
	document.body.classList.toggle('me-camera-aberta', !painel.hidden);
	if (!painel.hidden && !pintor) {
		pintor = new THREE.WebGLRenderer({ antialias: true });
		visor.appendChild(pintor.domElement);
	}
	desenhar();
	atualizarVisor();
}

export function montarCamera() {
	painel = elemento('div', 'me-vidro me-painel me-painel-camera');
	painel.hidden = true;
	const topo = elemento('div', 'me-cabecalho');
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone('camera'), elemento('span', '', 'Câmera do jogo'));
	topo.append(titulo, botao('', alternarCamera, { classe: 'me-quadrado me-mais', icone: 'fechar', titulo: 'Fechar' }));
	visor = elemento('div', 'me-visor');
	const selo = elemento('span', 'me-visor-selo', 'Ao vivo');
	visor.appendChild(selo);
	controles = elemento('div');
	painel.append(topo, visor, controles);
	document.body.appendChild(painel);
	painelLateral(painel, alternarCamera);
	aoMudarFases.ouvir(() => { previa = {}; desenhar(); });
	estado.editor.signals.historyChanged.add(() => { aoVivo(); if (!painel.contains(document.activeElement)) desenhar(); });
	estado.editor.signals.startPlayer.add(() => { if (!painel.hidden) alternarCamera(); });
	setInterval(atualizarVisor, 66);
}
