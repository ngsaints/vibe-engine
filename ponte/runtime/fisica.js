// Física e colisão (Rapier) durante o jogo. Dados em objeto.userData.fisica, só em objetos da raiz da cena.
import * as THREE from 'three';
import RAPIER from '/libs/rapier/rapier.mjs';
import { ehTerreno } from './terreno.js';
import { ehPlaneta, temPlaneta, planetaDe, cimaEm } from './planeta.js';
import { padroes } from '../../compartilhado/sdk.mjs';

const PASSO = 1 / 60;
const EIXO_Y = new THREE.Vector3(0, 1, 0);
let pronto;

/** O terreno colide com a própria malha. */
function colisorDeTerreno(objeto) {
	const posicoes = objeto.geometry.attributes.position.array.slice();
	for (let i = 0; i < posicoes.length; i += 3) {
		posicoes[i] *= objeto.scale.x;
		posicoes[i + 1] *= objeto.scale.y;
		posicoes[i + 2] *= objeto.scale.z;
	}
	return RAPIER.ColliderDesc.trimesh(posicoes, new Uint32Array(objeto.geometry.index.array));
}

/** Caixa do objeto sem a rotação, relativa à posição dele. */
function medir(objeto) {
	const rotacao = objeto.quaternion.clone();
	objeto.quaternion.identity();
	objeto.updateMatrixWorld(true);
	objeto.traverse((o) => { if (o.isSkinnedMesh) o.computeBoundingBox(); });
	const caixa = new THREE.Box3().setFromObject(objeto);
	objeto.quaternion.copy(rotacao);
	objeto.updateMatrixWorld(true);
	if (caixa.isEmpty()) return null;
	const meio = caixa.getSize(new THREE.Vector3()).multiplyScalar(0.5);
	const centro = caixa.getCenter(new THREE.Vector3()).sub(objeto.position);
	// Superfícies sem espessura (planos) ganham espessura para baixo.
	for (const e of ['x', 'y', 'z']) if (meio[e] < 0.05) { if (e === 'y') centro.y -= 0.05 - meio.y; meio[e] = 0.05; }
	return { meio, centro };
}

function colisor(forma, { x, y, z }) {
	if (forma === 'esfera') return RAPIER.ColliderDesc.ball(Math.max(x, y, z));
	if (forma === 'capsula') {
		const raio = Math.min(x, y, z);
		return RAPIER.ColliderDesc.capsule(Math.max(y - raio, 0.01), raio);
	}
	return RAPIER.ColliderDesc.cuboid(x, y, z);
}

export async function criarFisica(cena) {
	const alvos = cena.children.filter((o) => o.userData.fisica?.tipo);
	if (!alvos.length) return null;
	pronto ??= RAPIER.init();
	await pronto;
	// Gravidade da fase (cena) e modo 2D (nada sai do plano XY).
	const gravidade = cena.userData.gravidade ?? 9.81;
	const doisD = cena.userData.modo === '2d';
	const redondo = temPlaneta(cena); // a gravidade puxa para o centro do planeta mais próximo
	const mundo = new RAPIER.World({ x: 0, y: redondo ? 0 : -gravidade, z: 0 });
	mundo.timestep = PASSO;
	const dinamicos = [], personagens = [], moveis = [];

	for (const objeto of alvos) {
		const f = objeto.userData.fisica;
		if (ehTerreno(objeto) || ehPlaneta(objeto)) {
			const base = mundo.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(objeto.position.x, objeto.position.y, objeto.position.z).setRotation(objeto.quaternion));
			mundo.createCollider(colisorDeTerreno(objeto).setFriction(f.atrito ?? 0.8), base);
			continue;
		}
		const medida = medir(objeto);
		if (!medida) { console.warn('Física ignorada, objeto sem volume:', objeto.name); continue; }
		if (f.largura) { medida.meio.x *= f.largura; medida.meio.z *= f.largura; } // copas e telhados não precisam colidir
		const d = { ...padroes('fisica', f), ...f };
		const personagem = f.tipo === 'personagem';
		// plataforma ou porta que se move: pelos movimentos prontos ou por uma animação do objeto inteiro
		const movel = f.tipo === 'fixo' && (!!objeto.userData.movimento?.length || objeto.animations.some((c) => c.userData?.relativo && c.tracks.some((t) => t.name.startsWith('.'))));
		const descricao = personagem || movel ? RAPIER.RigidBodyDesc.kinematicPositionBased()
			: f.tipo === 'dinamico' ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed();
		descricao.setTranslation(objeto.position.x, objeto.position.y, objeto.position.z);
		// A cápsula do personagem fica sempre em pé; no planeta, em pé em relação ao chão.
		const emPe = new THREE.Quaternion();
		if (!personagem) descricao.setRotation(objeto.quaternion);
		else if (redondo) descricao.setRotation(emPe.setFromUnitVectors(EIXO_Y, cimaEm(planetaDe(cena, objeto.position), objeto.position)));
		const corpo = mundo.createRigidBody(descricao);
		const forma = colisor(d.forma, medida.meio)
			.setTranslation(medida.centro.x, medida.centro.y, medida.centro.z)
			.setFriction(d.atrito)
			.setRestitution(d.quique);
		if (f.tipo === 'dinamico') forma.setMass(d.massa);
		const c = mundo.createCollider(forma, corpo);
		if (f.tipo === 'dinamico') {
			corpo.setGravityScale(d.gravidade, true);
			if (doisD) { corpo.setEnabledTranslations(true, true, false, true); corpo.setEnabledRotations(false, false, true, true); }
		}
		if (movel) moveis.push({ objeto, corpo });
		if (f.tipo === 'dinamico') dinamicos.push({ objeto, corpo });
		if (personagem) {
			const controle = mundo.createCharacterController(0.02);
			controle.enableAutostep(0.35, 0.1, true);
			controle.enableSnapToGround(0.2);
			controle.setApplyImpulsesToDynamicBodies(true);
			controle.setCharacterMass(d.massa);
			f.noChao = false;
			f.pular = 0;
			const cima = redondo ? cimaEm(planetaDe(cena, objeto.position), objeto.position) : EIXO_Y.clone();
			if (redondo) { controle.setUp(cima); objeto.userData.cima = cima; }
			personagens.push({ objeto, corpo, colisor: c, controle, anterior: objeto.position.clone(), vy: 0, cima, emPe });
		}
	}

	/** O "para cima" do personagem acompanha o planeta (sem trancos ao passar de um para outro). */
	function virarPara(p, h) {
		const alvo = cimaEm(planetaDe(cena, p.anterior), p.anterior);
		const angulo = p.cima.angleTo(alvo);
		const antes = p.cima.clone();
		p.cima.lerp(alvo, Math.min(1, (6 * h) / Math.max(angulo, 1e-6))).normalize();
		p.emPe.premultiply(new THREE.Quaternion().setFromUnitVectors(antes, p.cima));
		p.controle.setUp(p.cima);
		p.corpo.setNextKinematicRotation(p.emPe);
	}

	function endireitar(objeto, cima) {
		const eixo = EIXO_Y.clone().applyQuaternion(objeto.quaternion);
		objeto.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(eixo, cima));
	}

	function atrair(objeto, corpo, h) {
		const onde = new THREE.Vector3().copy(corpo.translation());
		const puxao = cimaEm(planetaDe(cena, onde), onde).multiplyScalar(-gravidade * (objeto.userData.fisica.gravidade ?? 1) * corpo.mass() * h);
		corpo.applyImpulse(puxao, true);
	}

	return {
		atualizar(dt) {
			const passos = Math.max(1, Math.ceil(Math.min(dt, 0.1) / PASSO));
			const h = Math.min(dt, 0.1) / passos;
			mundo.timestep = h;
			// O que o script moveu neste quadro vira a intenção de movimento do personagem.
			const intencoes = personagens.map((p) => {
				const intencao = p.objeto.position.clone().sub(p.anterior).divideScalar(passos);
				if (doisD) intencao.z = 0;
				return intencao;
			});
			for (const { objeto, corpo } of moveis) {
				corpo.setNextKinematicTranslation(objeto.position);
				corpo.setNextKinematicRotation(objeto.quaternion);
			}
			for (let i = 0; i < passos; i++) {
				personagens.forEach((p, n) => {
					const f = p.objeto.userData.fisica;
					if (f.pular > 0 && f.noChao) { p.vy = f.pular; p.controle.disableSnapToGround(); }
					f.pular = 0;
					if (redondo) virarPara(p, h);
					p.vy -= gravidade * (f.gravidade ?? 1) * h;
					const desejado = intencoes[n].clone().addScaledVector(p.cima, p.vy * h);
					p.controle.computeColliderMovement(p.colisor, desejado);
					const movimento = new THREE.Vector3().copy(p.controle.computedMovement());
					f.noChao = p.controle.computedGrounded() && p.vy <= 0;
					if (f.noChao) { p.vy = 0; p.controle.enableSnapToGround(0.2); }
					else if (p.vy > 0 && movimento.dot(p.cima) < desejado.dot(p.cima) * 0.5) p.vy = 0; // bateu a cabeça
					p.anterior.add(movimento);
					p.corpo.setNextKinematicTranslation(p.anterior);
				});
				if (redondo) for (const { objeto, corpo } of dinamicos) atrair(objeto, corpo, h);
				mundo.step();
			}
			for (const p of personagens) {
				p.objeto.position.copy(p.anterior);
				if (redondo) endireitar(p.objeto, p.cima);
			}
			for (const { objeto, corpo } of dinamicos) {
				objeto.position.copy(corpo.translation());
				objeto.quaternion.copy(corpo.rotation());
			}
		},
		parar() {
			for (const p of personagens) mundo.removeCharacterController(p.controle);
			personagens.length = 0;
			dinamicos.length = 0;
		},
	};
}
