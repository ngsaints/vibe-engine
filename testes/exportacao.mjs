import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { usarPasta } from '../servidor/config.mjs';
import { publicar } from '../servidor/publicar.mjs';
import { unzipSync, strFromU8 } from '../vendor/three/examples/jsm/libs/fflate.module.js';

const raiz = await mkdtemp(join(tmpdir(), 'vibe-export-'));
try {
	usarPasta(raiz, 'jogo.json');
	const fases = [{ id: 'inicio', nome: 'Início' }, { id: 'fim', nome: 'Fim' }];
	await writeFile(join(raiz, 'jogo.json'), JSON.stringify({ nome: 'Teste', inicial: 'inicio', fases }));
	async function fase(id, children, navegacao = false) {
		const pasta = join(raiz, 'fases', id);
		await mkdir(pasta, { recursive: true });
		const scripts = {};
		if (navegacao) {
			await mkdir(join(pasta, 'scripts'), { recursive: true });
			await writeFile(join(pasta, 'scripts', 'npc.js'), 'jogo.navegacao.calcularRota(["SG"]);');
			scripts.npc = [{ name: 'NPC', arquivo: 'scripts/npc.js' }];
		}
		await writeFile(join(pasta, 'cena.json'), JSON.stringify({ scripts, scene: { object: { children } } }));
	}
	await fase('inicio', []);
	for (const [fisica, navegacao] of [[false, false], [true, false], [false, true], [true, true]]) for (const plataforma of ['android', 'ios']) {
		await fase('fim', fisica ? [{ userData: { fisica: { tipo: 'fixo' } } }] : [], navegacao);
		const resultado = await publicar(plataforma, 'celular');
		const zip = unzipSync(await readFile(resultado.arquivo));
		const json = (nome) => JSON.parse(strFromU8(zip[nome]));
		assert.ok(json('package.json').dependencies['@capacitor/' + plataforma]);
		assert.equal(json('capacitor.config.json').webDir, 'www');
		assert.equal(json('www/jogo.json').qualidade, 'celular');
		assert.ok(zip['www/index.html'] && zip['www/motor/ponte/runtime/monitor.js']);
		assert.ok(zip['www/motor/compartilhado/navegacao.mjs']);
		const modulo = zip['www/motor/compartilhado/navegacao.wasm'];
		assert.equal(!!modulo, navegacao);
		if (modulo) assert.ok(WebAssembly.validate(modulo));
		const rapier = 'www/motor/libs/rapier/rapier';
		assert.equal(!!zip['www/motor/ponte/runtime/fisica-worker.js'], fisica);
		assert.ok(zip['www/motor/ponte/runtime/ceu-worker.js'] && zip['www/motor/ponte/runtime/ceu-pixels.js']);
		assert.equal(!!zip[rapier + '.mjs'], fisica);
		assert.equal(!!zip[rapier + '.wasm'], fisica);
		if (fisica) assert.ok(WebAssembly.validate(zip[rapier + '.wasm']));
		console.log(plataforma, resultado.kb, 'KiB', { fisica, navegacao });
	}
} finally {
	await rm(raiz, { recursive: true, force: true });
}
