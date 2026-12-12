// Câmera do jogo. Dados da fase em cena.userData.camera:
//   { tipo: 'terceira' | 'primeira' | 'cima' | 'lateral' | 'fixa', alvo: uuid, distancia, altura, suavidade, vista }
// Sem dados, o jogo usa a vista do editor no momento do Jogar. Em terceira e primeira pessoa,
// arraste com o mouse para olhar em volta; o controle pronto anda na direção da câmera.
import * as THREE from 'three';
import { planetaDe, cimaEm, tangente, superficie } from './planeta.js';
import { componente } from '../../compartilhado/componentes.mjs';
import { padroes } from '../../compartilhado/sdk.mjs';

const PERFIS = componente('camera').perfis;
const SUAVIDADE_PADRAO = padroes('camera').suavidade;

// As chaves devem bater com compartilhado/componentes.mjs (conferido pelo verificar.mjs).
export const TIPOS_DE_CAMERA = {
	vista: { nome: 'Vista do editor', ...PERFIS.vista },
	fixa: { nome: 'Fixa (vista salva)', ...PERFIS.fixa },
	terceira: { nome: 'Terceira pessoa', ...PERFIS.terceira },
	primeira: { nome: 'Primeira pessoa', ...PERFIS.primeira },
	cima: { nome: 'Vista de cima', ...PERFIS.cima },
	lateral: { nome: 'Lateral (2D)', ...PERFIS.lateral },
};

/** Quem a câmera segue: o escolhido nela, o personagem principal ou o primeiro personagem. */
export function personagemPrincipal(cena) {
	return cena.getObjectByProperty('uuid', cena.userData.principal) ?? cena.children.find((o) => o.userData.fisica?.tipo === 'personagem') ?? null;
}
export const alvoDaCamera = (cena, d) => (d.alvo && cena.getObjectByProperty('uuid', d.alvo)) || personagemPrincipal(cena);

const raio = new THREE.Raycaster(), centro = new THREE.Vector3();

/** A mesma câmera em volta de um planeta: "frente" é a direção deitada no chão para onde ela olha. */
function posarNoPlaneta(d, planeta, alvo, distancia, altura, inclinacao, frente) {
	const lugar = alvo.getWorldPosition(new THREE.Vector3());
	const cima = alvo.userData.cima?.clone() ?? cimaEm(planeta, lugar);
	const adiante = tangente(cima, frente);
	const posicao = lugar.clone(), foco = lugar.clone();
	let topo = cima;
	if (d.tipo === 'primeira') {
		posicao.addScaledVector(cima, altura);
		// Num planeta pequeno o horizonte fica bem abaixo do olhar: a vista já começa inclinada para ele.
		const chao = lugar.distanceTo(planeta.getWorldPosition(new THREE.Vector3()));
		const olhar = inclinacao - Math.acos(chao / (chao + altura)) * 0.8;
		foco.copy(posicao).addScaledVector(adiante, Math.cos(olhar)).addScaledVector(cima, Math.sin(olhar));
		return { posicao, foco, cima: topo };
	}
	if (d.tipo === 'cima') {
		posicao.addScaledVector(cima, altura).addScaledVector(adiante, -distancia);
		topo = adiante;
	} else {
		posicao.addScaledVector(adiante, -distancia * Math.cos(inclinacao * 0.7)).addScaledVector(cima, altura - distancia * Math.sin(inclinacao * 0.7));
		foco.addScaledVector(cima, altura * 0.45);
	}
	// Não deixa a câmera entrar no planeta.
	const meio = planeta.getWorldPosition(new THREE.Vector3());
	const rumo = posicao.clone().sub(meio);
	const minima = superficie(planeta, rumo.clone().normalize()).distanceTo(meio) + 0.5;
	if (rumo.length() < minima) posicao.copy(meio).add(rumo.setLength(minima));
	return { posicao, foco, cima: topo };
}

/** Posição e ponto olhado para uma câmera que segue "alvo". "frente" só vale em planetas. */
export function posar(cena, d, alvo, giro = 0, inclinacao = 0, frente) {
	const padrao = TIPOS_DE_CAMERA[d.tipo];
	const distancia = d.distancia ?? padrao.distancia, altura = d.altura ?? padrao.altura;
	const posicao = new THREE.Vector3(), foco = new THREE.Vector3();
	alvo.getWorldPosition(centro);
	const planeta = planetaDe(cena, centro);
	if (planeta) return posarNoPlaneta(d, planeta, alvo, distancia, altura, inclinacao, frente);
	if (d.tipo === 'primeira') {
		posicao.copy(centro).y += altura;
		foco.set(-Math.sin(giro) * Math.cos(inclinacao), Math.sin(inclinacao), -Math.cos(giro) * Math.cos(inclinacao)).add(posicao);
		return { posicao, foco };
	}
	if (d.tipo === 'terceira') {
		const horizontal = distancia * Math.cos(inclinacao * 0.7);
		posicao.set(Math.sin(giro) * horizontal, altura - distancia * Math.sin(inclinacao * 0.7), Math.cos(giro) * horizontal).add(centro);
		foco.copy(centro).y += altura * 0.45;
	} else {
		posicao.set(0, altura, distancia).add(centro);
		if (d.tipo === 'cima') foco.copy(centro);
		else foco.set(centro.x, centro.y + altura, centro.z);
	}
	// Não deixa a câmera entrar no terreno.
	for (const terreno of cena.children) {
		if (terreno.geometry?.type !== 'TerrenoGeometry') continue;
		raio.set(new THREE.Vector3(posicao.x, 500, posicao.z), new THREE.Vector3(0, -1, 0));
		const chao = raio.intersectObject(terreno, false)[0];
		if (chao) posicao.y = Math.max(posicao.y, chao.point.y + 0.5);
	}
	return { posicao, foco };
}

export function aplicarVistaFixa(camera, vista) {
	camera.position.fromArray(vista.posicao);
	camera.quaternion.fromArray(vista.rotacao);
	if (vista.zoom && camera.isOrthographicCamera) camera.zoom = vista.zoom;
	camera.updateProjectionMatrix();
	camera.updateMatrixWorld();
}

/** Enquanto o jogo roda no editor, o painel Câmera avisa as mudanças pelo evento "me-camera". */
export function criarCamera(cena, camera) {
	if (!camera) return null;
	const inicio = { posicao: camera.position.clone(), rotacao: camera.quaternion.clone(), cima: camera.up.clone() };
	let d = null, alvo = null, frente = null, escondidos = [];
	const cimaAntes = new THREE.Vector3();
	let giro = 0, giroAntes = 0, inclinacao = 0, arrastando = false, primeiroQuadro = true;
	const segue = () => d.tipo !== 'vista' && d.tipo !== 'fixa';

	/** Adota uma configuração. Trocar o tipo ou quem é seguido recomeça o olhar. */
	function usar(dados) {
		const quem = dados.tipo === 'vista' || dados.tipo === 'fixa' ? null : alvoDaCamera(cena, dados);
		const trocou = !d || d.tipo !== dados.tipo || alvo !== quem;
		const tinha = d?.tipo;
		d = dados;
		if (!trocou) return;
		alvo = quem;
		for (const o of escondidos) o.visible = true;
		escondidos = [];
		giro = giroAntes = inclinacao = 0;
		primeiroQuadro = true;
		frente = null;
		delete cena.userData.frenteDaCamera;
		cena.userData.giroDaCamera = 0;
		if (tinha && tinha !== 'vista' && d.tipo === 'vista') {
			camera.position.copy(inicio.posicao);
			camera.quaternion.copy(inicio.rotacao);
			camera.up.copy(inicio.cima);
		}
		if (!segue()) return;
		if (!alvo) return console.warn('Câmera: defina o personagem principal desta fase.');
		if (d.tipo === 'primeira') alvo.traverse((o) => { if (o.isMesh && !o.userData.particula && o.visible) { o.visible = false; escondidos.push(o); } });
		// Em planetas, a direção "para frente" anda junto com o personagem em volta da bola.
		const planeta = planetaDe(cena, alvo.position);
		if (!planeta) return;
		cimaAntes.copy(cimaEm(planeta, alvo.position));
		frente = tangente(cimaAntes);
		cena.userData.frenteDaCamera = frente;
	}

	function acompanhar() {
		const cima = alvo.userData.cima?.clone() ?? cimaEm(planetaDe(cena, alvo.position), alvo.position);
		frente.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(cimaAntes, cima));
		frente.applyAxisAngle(cima, giro - giroAntes);
		frente.copy(tangente(cima, frente));
		cimaAntes.copy(cima);
		giroAntes = giro;
	}

	function atualizar(dt) {
		if (d.tipo === 'fixa') return aplicarVistaFixa(camera, d.vista);
		if (!segue() || !alvo) return;
		cena.userData.giroDaCamera = giro; // lido pelo controle pronto
		if (frente) acompanhar();
		const { posicao, foco, cima } = posar(cena, d, alvo, giro, inclinacao, frente ?? undefined);
		const suave = primeiroQuadro || d.tipo === 'primeira' ? 1 : 1 - Math.exp(-dt * (d.suavidade ?? SUAVIDADE_PADRAO));
		if (cima) camera.up.lerp(cima, primeiroQuadro ? 1 : suave).normalize();
		else camera.up.copy(inicio.cima);
		primeiroQuadro = false;
		camera.position.lerp(posicao, suave);
		// Lateral olha sempre de frente, sem inclinar enquanto alcança o alvo.
		if (d.tipo === 'lateral' && !cima) camera.lookAt(camera.position.x, camera.position.y, foco.z);
		else camera.lookAt(foco);
		camera.updateMatrixWorld();
	}

	// Arrastar gira a vista; só vale sobre o jogo, não sobre os painéis do editor.
	const descer = (e) => { if (e.button === 0 && e.target.tagName === 'CANVAS') arrastando = true; };
	const subir = () => (arrastando = false);
	const mover = (e) => {
		if (!arrastando || !(e.buttons & 1) || (d.tipo !== 'terceira' && d.tipo !== 'primeira')) return;
		giro -= e.movementX * 0.005;
		inclinacao = THREE.MathUtils.clamp(inclinacao - e.movementY * 0.004, -0.9, 0.9);
	};
	const ajustar = ({ detail }) => {
		if (detail.cena !== cena.uuid) return; // o jogo já passou para outra fase
		cena.userData.principal = detail.principal;
		usar(structuredClone(detail.camera));
		atualizar(0);
	};
	const ouvintes = [['pointerdown', descer], ['pointerup', subir], ['pointermove', mover], ['me-camera', ajustar]];
	for (const [tipo, fn] of ouvintes) window.addEventListener(tipo, fn);

	usar(cena.userData.camera ?? { tipo: 'vista' });
	atualizar(0);
	return {
		atualizar,
		parar() { for (const [tipo, fn] of ouvintes) window.removeEventListener(tipo, fn); },
	};
}
