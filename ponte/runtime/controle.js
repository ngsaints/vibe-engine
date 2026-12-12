// Controle pronto, sem escrever script. Dados em objeto.userData.controle = { velocidade, pulo }.
// Setas ou WASD andam, Shift corre, Espaço pula. Em fases 2D anda só para os lados. Em planetas, anda em volta.
import * as THREE from 'three';
import { planetaDe, cimaEm, tangente } from './planeta.js';
import { padroes } from '../../compartilhado/sdk.mjs';

const PADRAO = padroes('controle');

/** x = para a direita, z = para trás; "frente" é para onde a câmera olha, deitada no chão do planeta. */
function andarNoPlaneta(cena, planeta, objeto, x, z, passo) {
	const cima = objeto.userData.cima?.clone() ?? cimaEm(planeta, objeto.position);
	const frente = tangente(cima, cena.userData.frenteDaCamera);
	const direcao = new THREE.Vector3().crossVectors(frente, cima).multiplyScalar(x).addScaledVector(frente, -z);
	objeto.position.addScaledVector(direcao, passo);
	direcao.normalize();
	objeto.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(cima, direcao), cima, direcao));
}

export function criarControle(cena) {
	const itens = [];
	cena.traverse((o) => { if (o.userData.controle) itens.push(o); });
	if (!itens.length) return null;
	const teclas = {};
	const apertar = (e) => (teclas[e.code] = true);
	const soltar = (e) => (teclas[e.code] = false);
	window.addEventListener('keydown', apertar);
	window.addEventListener('keyup', soltar);
	const doisD = cena.userData.modo === '2d';

	return {
		atualizar(dt) {
			const tempo = Math.min(dt, 0.1);
			const eixo = (a, b, c, d) => (teclas[a] || teclas[b] ? 1 : 0) - (teclas[c] || teclas[d] ? 1 : 0);
			const x = eixo('ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA');
			const z = doisD ? 0 : eixo('ArrowDown', 'KeyS', 'ArrowUp', 'KeyW');
			const correndo = teclas.ShiftLeft || teclas.ShiftRight;
			for (const objeto of itens) {
				const c = objeto.userData.controle;
				const fisica = objeto.userData.fisica;
				const pular = teclas.Space || (doisD && (teclas.KeyW || teclas.ArrowUp));
				if (fisica && pular) fisica.pular = c.pulo ?? PADRAO.pulo;
				if (!x && !z) continue;
				const passo = ((c.velocidade ?? PADRAO.velocidade) * (correndo ? 1.8 : 1) * tempo) / Math.hypot(x, z);
				const planeta = !doisD && planetaDe(cena, objeto.position);
				if (planeta) {
					andarNoPlaneta(cena, planeta, objeto, x, z, passo);
					continue;
				}
				// "Para frente" é para onde a câmera olha.
				const giro = doisD ? 0 : cena.userData.giroDaCamera ?? 0;
				const dx = x * Math.cos(giro) + z * Math.sin(giro), dz = z * Math.cos(giro) - x * Math.sin(giro);
				objeto.position.x += dx * passo;
				objeto.position.z += dz * passo;
				// Modelos olham para onde andam; caixas e sprites 2D não precisam girar.
				if (objeto.animations.length) objeto.rotation.y = Math.atan2(dx, dz);
			}
		},
		parar() {
			window.removeEventListener('keydown', apertar);
			window.removeEventListener('keyup', soltar);
		},
	};
}
