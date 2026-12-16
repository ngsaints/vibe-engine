import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import R from '@dimforge/rapier3d-compat';
import { montarMalhas, simplificarPlaneta } from '../ponte/runtime/colisoes.js';

registerHooks({
	resolve(specifier, contexto, normal) {
		if (specifier === 'three') return { shortCircuit: true, url: new URL('../vendor/three/build/three.module.js', import.meta.url).href };
		return normal(specifier, contexto);
	},
});
const { PlanetaGeometry } = await import('../ponte/runtime/planeta.js');
const { scene } = JSON.parse(await readFile(new URL('../exemplos/primeiro-jogo/fases/planeta/cena.json', import.meta.url)));
const planetas = scene.geometries.filter(g => g.type === 'PlanetaGeometry');
assert.ok(planetas.length);
await R.init();
for (const dados of planetas) {
	const g = PlanetaGeometry.fromJSON(dados);
	const v = g.attributes.position.array, faces = simplificarPlaneta(v, g.index.array);
	assert.ok(faces.length < g.index.count);
	// A emenda da textura tem vértices duplicados. Una-os por posição antes
	// de verificar se cada aresta pertence a duas faces com sentidos opostos.
	const pontos = new Map();
	const ids = Array.from({ length: v.length / 3 }, (_, i) => {
		const chave = v.subarray(3 * i, 3 * i + 3).join(',');
		if (!pontos.has(chave)) pontos.set(chave, pontos.size);
		return pontos.get(chave);
	});
	const arestas = new Set();
	for (let i = 0; i < faces.length; i += 3) {
		for (let k = 0; k < 3; k++) {
			const a = ids[faces[i+k]], b = ids[faces[i+(k+1)%3]];
			assert.notEqual(a,b);
			const chave = a * ids.length + b;
			assert.ok(!arestas.has(chave));
			if (!arestas.delete(b * ids.length + a)) arestas.add(chave);
		}
	}
	assert.equal(arestas.size, 0);
	const mundo = montarMalhas(R, { x: 0, y: -9.81, z: 0 }, [{
		vertices: v.slice(), indices: g.index.array, escala: [1,1,1],
		posicao: [0,0,0], rotacao: [0,0,0,1], atrito: 0.8, planeta: true,
	}]);
	const copia = R.World.restoreSnapshot(mundo.takeSnapshot());
	mundo.free();
	const corpo = copia.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, dados.raio + 4, 0));
	copia.createCollider(R.ColliderDesc.ball(0.3), corpo);
	for (let i = 0; i < 180; i++) copia.step();
	assert.ok(corpo.translation().y > dados.raio * 0.7 && Math.abs(corpo.linvel().y) < 0.5);
	copia.free();
	console.log(dados.raio, g.index.count / 3, '->', faces.length / 3, 'triângulos');
}
