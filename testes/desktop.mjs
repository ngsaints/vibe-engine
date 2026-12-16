import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const dados = await mkdtemp(join(tmpdir(), 'vibe-desktop-'));
const outro = createServer((req, res) => res.end('{}'));
outro.listen(0, '127.0.0.1');
await once(outro, 'listening');
const porta = outro.address().port;
const url = 'http://127.0.0.1:' + porta;
const filhos = [];
function iniciar() {
	const filho = spawn(process.execPath, ['servidor/servidor.mjs', '--desktop'], {
		env: { ...process.env, MEU_EDITOR_DADOS: dados, MEU_EDITOR_PORTA: String(porta) },
		stdio: ['pipe', 'pipe', 'inherit'], timeout: 20000, windowsHide: true,
	});
	filhos.push(filho);
	filho.fim = once(filho, 'exit');
	return filho;
}
try {
	const ocupado = iniciar();
	assert.equal((await ocupado.fim)[0], 1);
	await new Promise((ok) => outro.close(ok));
	const dono = iniciar();
	const pronto = 'VIBE_READY ' + url + '/editor/';
	assert.equal(String((await once(dono.stdout, 'data'))[0]).trim(), pronto);
	const segundo = iniciar();
	assert.equal(String((await once(segundo.stdout, 'data'))[0]).trim(), pronto);
	assert.equal((await segundo.fim)[0], 0);
	assert.equal((await fetch(url + '/editor/')).status, 200);
	dono.stdin.end();
	assert.equal((await dono.fim)[0], 0);
	console.log('Desktop OK: porta ocupada, reutilização e fechamento.');
} finally {
	outro.close();
	for (const filho of filhos) if (filho.exitCode === null) filho.kill();
	await rm(dados, { recursive: true, force: true, maxRetries: 5 });
}
