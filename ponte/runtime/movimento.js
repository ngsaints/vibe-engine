// Movimentos prontos (animação sem esqueleto, 2D ou 3D). Dados em objeto.userData.movimento = [efeito, ...]
//   { tipo: 'girar', eixo: 'y', velocidade: 90 }          graus por segundo
//   { tipo: 'flutuar', distancia: 0.3, velocidade: 1 }    sobe e desce (ciclos por segundo * 2π)
//   { tipo: 'vaivem', eixo: 'x', distancia: 4, velocidade: 1 }
//   { tipo: 'pulsar', distancia: 0.15, velocidade: 4 }    aumenta e diminui
import * as THREE from 'three';
import { ehPlaneta, planetaDe, cimaEm } from './planeta.js';

export const EFEITOS = {
	girar: { eixo: 'y', velocidade: 90 },
	flutuar: { distancia: 0.3, velocidade: 2 },
	vaivem: { eixo: 'x', distancia: 4, velocidade: 1 },
	pulsar: { distancia: 0.15, velocidade: 4 },
};

export function criarMovimento(cena) {
	const itens = [];
	cena.traverse((o) => {
		if (!o.userData.movimento?.length) return;
		// Em volta de um planeta, flutuar sobe a partir do chão e girar usa os eixos do próprio objeto.
		const planeta = o.parent === cena && !ehPlaneta(o) && planetaDe(cena, o.position);
		itens.push({ objeto: o, posicao: o.position.clone(), escala: o.scale.clone(), cima: planeta ? cimaEm(planeta, o.position) : null });
	});
	if (!itens.length) return null;
	let tempo = 0;
	return {
		atualizar(dt) {
			tempo += dt;
			for (const { objeto, posicao, escala, cima } of itens) {
				for (const efeito of objeto.userData.movimento) {
					const e = { ...EFEITOS[efeito.tipo], ...efeito };
					if (e.tipo === 'girar' && cima) objeto.rotateOnAxis(new THREE.Vector3().setComponent('xyz'.indexOf(e.eixo), 1), THREE.MathUtils.degToRad(e.velocidade) * dt);
					else if (e.tipo === 'girar') objeto.rotation[e.eixo] += THREE.MathUtils.degToRad(e.velocidade) * dt;
					else if (e.tipo === 'flutuar' && cima) objeto.position.copy(posicao).addScaledVector(cima, Math.sin(tempo * e.velocidade) * e.distancia);
					else if (e.tipo === 'flutuar') objeto.position.y = posicao.y + Math.sin(tempo * e.velocidade) * e.distancia;
					else if (e.tipo === 'vaivem') objeto.position[e.eixo] = posicao[e.eixo] + (Math.sin(tempo * e.velocidade) * e.distancia) / 2;
					else if (e.tipo === 'pulsar') objeto.scale.copy(escala).multiplyScalar(1 + Math.sin(tempo * e.velocidade) * e.distancia);
				}
			}
		},
	};
}
