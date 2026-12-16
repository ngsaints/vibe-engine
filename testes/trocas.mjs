// Mede o Player em modo manual no Edge. Não representa FPS de uma GPU específica.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';

const edge = ['C:/Program Files (x86)', 'C:/Program Files'].map(p => p + '/Microsoft/Edge/Application/msedge.exe').find(existsSync);
assert.ok(edge, 'O teste requer o Edge.');
const dados = await mkdtemp(join(tmpdir(), 'vibe-trocas-'));
const url = 'http://127.0.0.1:5197/editor/';
const servidor = spawn(process.execPath, ['servidor/servidor.mjs'], {
	env: { ...process.env, MEU_EDITOR_DADOS: dados, MEU_EDITOR_PORTA: '5197' }, stdio: 'ignore',
});
let navegador, ws, id = 0;
async function aguardar(ler) {
	for (let i = 0; i < 120; i++) {
		const valor = await ler();
		if (valor) return valor;
		await esperar(500);
	}
	throw new Error('Tempo excedido ao abrir o exemplo');
}
async function avaliar(funcao, argumento) {
	const expression = '(' + funcao.toString() + ')(' + (JSON.stringify(argumento) ?? '') + ')';
	const resposta = await new Promise((resolve, reject) => {
		const prazo = setTimeout(() => reject(new Error('Player não respondeu')), 90000);
		ws.onmessage = e => {
			const msg = JSON.parse(e.data);
			if (msg.id !== id) return;
			clearTimeout(prazo);
			if (msg.error || msg.result.exceptionDetails) reject(new Error(msg.error?.message ?? msg.result.exceptionDetails.exception?.description));
			else resolve(msg.result.result.value);
		};
		ws.send(JSON.stringify({ id: ++id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
	});
	return resposta;
}

async function abrir() {
	const { APP } = await import('/editor/js/libs/app.js');
	const { ligarJogo } = await import('/ponte/runtime/jogo.js');
	const { criarSistemas } = await import('/ponte/runtime/sistemas.js');
	window.THREE = await import('three');
	const dados = await (await fetch('/api/projeto')).json();
	ligarJogo(APP, () => dados.fase);
	APP.criarSistemas = (c, cam, r, troca) => {
		window.medicao = r.info.memory;
		return criarSistemas(c, cam, r, troca);
	};
	window.colisoes = 0;
	window.Worker = class extends Worker {
		constructor(url, opcoes) {
			super(url, opcoes);
			if (String(url).endsWith('/fisica-worker.js')) this.addEventListener('message', e => {
				if (e.data.byteLength) window.colisoes++;
			});
		}
	};
	window.playerTeste = new APP.Player();
	await playerTeste.load(dados.projeto);
	playerTeste.setSize(320, 200);
	playerTeste.play(true);
	playerTeste.render(0);
}

async function trocar(fase) {
	const inicio = performance.now();
	let anterior = inicio, pausa = 0;
	const medir = () => {
		const agora = performance.now();
		pausa = Math.max(pausa, agora - anterior);
		anterior = agora;
	};
	const timer = setInterval(medir, 12);
	try {
		jogo.irPara(fase);
		playerTeste.passo(16, 16);
		await playerTeste.troca;
		medir();
		const pronta = Math.round(anterior - inicio);
		playerTeste.render(0);
		medir();
		return { fase: jogo.fase, pronta, pausa: Math.round(pausa), total: Math.round(anterior - inicio),
			geometrias: medicao.geometries, texturas: medicao.textures, colisoes };
	} finally { clearInterval(timer); }
}

try {
	await aguardar(() => fetch(new URL('/api/status', url)).then(r => r.json()).then(s => s.projeto?.startsWith(dados)).catch(() => false));
	navegador = spawn(edge, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + join(dados, 'edge'),
		'--window-size=640,420', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check', url], { stdio: 'ignore' });
	const { readFile } = await import('node:fs/promises');
	const porta = await aguardar(() => readFile(join(dados, 'edge', 'DevToolsActivePort'), 'utf8').then(s => parseInt(s)).catch(() => null));
	const aba = await aguardar(() => fetch('http://127.0.0.1:' + porta + '/json/list').then(r => r.json()).then(a => a.find(t => t.url.startsWith(url))));
	ws = new WebSocket(aba.webSocketDebuggerUrl);
	await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
	await aguardar(() => avaliar(() => !!window.editor?.scene.getObjectByName('terreno')));
	await avaliar(abrir);
	const referencia = new Map();
	for (let i = 0; i < 20; i++) {
		const fase = i % 2 ? 'fase-1' : 'planeta';
		const r = await avaliar(trocar, fase);
		console.log(JSON.stringify(r));
		assert.equal(r.fase, fase);
		assert.equal(r.colisoes, 2);
		const atual = [r.geometrias, r.texturas];
		if (!referencia.has(fase)) referencia.set(fase, atual);
		else assert.deepEqual(atual, referencia.get(fase));
	}
	await avaliar(() => { playerTeste.stop(); playerTeste.dispose(); });
} finally {
	// Browser.close encerra todos os processos do Edge; kill() só o primeiro, e os outros seguram a pasta.
	if (ws) ws.onmessage = null; // a resposta do fechamento não interessa
	if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' }));
	await esperar(1500);
	ws?.close();
	navegador?.kill();
	servidor.kill();
	await rm(dados, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}
