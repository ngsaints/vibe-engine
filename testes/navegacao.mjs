import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ligarJogo } from '../ponte/runtime/jogo.js';

const app = {};
globalThis.window = {};
let pedidos = 0;
globalThis.fetch = async (url) => {
	pedidos++;
	assert.equal(url.href, new URL('../compartilhado/navegacao.wasm', import.meta.url).href);
	return new Response(await readFile(url));
};
ligarJogo(app, () => ({ id: 'teste' }));
app.novaPartida({});
const calcular = window.jogo.navegacao.calcularRota;
for (const mapa of [[], ['S'], ['SGG'], ['S.', 'G'], ['S?G'], ['S' + '.'.repeat(127) + 'G']]) {
	await assert.rejects(calcular(mapa));
}
assert.equal(pedidos, 0);
const [curta, bloqueada, vertical] = await Promise.all([
	calcular(['SG']), calcular(['S#', '#G']), calcular(['G', '.', 'S']),
]);
assert.deepEqual(curta, [{ x: 0, y: 0 }, { x: 1, y: 0 }]);
assert.deepEqual(bloqueada, []);
assert.deepEqual(vertical, [{ x: 0, y: 2 }, { x: 0, y: 1 }, { x: 0, y: 0 }]);
assert.deepEqual(await calcular(['.S', 'G#']), [{ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }]);
const grande = Array(128).fill('.'.repeat(128));
grande[0] = 'S' + '.'.repeat(127);
grande[127] = '.'.repeat(127) + 'G';
assert.equal((await calcular(grande)).length, 255);
assert.equal(pedidos, 1);
console.log('SDK de navegação OK');
