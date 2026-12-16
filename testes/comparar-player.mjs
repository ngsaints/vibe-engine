import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { promisify } from 'node:util';

const executar = promisify(execFile);
const edge = ['C:/Program Files (x86)', 'C:/Program Files'].map(p =>
	p + '/Microsoft/Edge/Application/msedge.exe').find(existsSync);
assert(edge && globalThis.WebSocket, 'Requer Windows, Edge e Node com WebSocket.');
const pasta = 'player/target/comparacao';
const arquivos = new Map([
	['/', 'testes/player-web/index.html'],
	['/vale.js', 'testes/player-web/vale.js'],
	['/three.module.js', 'vendor/three/build/three.module.js'],
	['/three.core.js', 'vendor/three/build/three.core.js'],
	['/cena.json', 'exemplos/primeiro-jogo/fases/fase-1/cena.json'],
]);
let recursos, cancelar = false;
process.on('SIGINT', () => { cancelar = true; });
const servidor = createServer(async (req, res) => {
	try {
		const rota = req.url.split('?')[0];
		res.setHeader('Cache-Control', 'no-store');
		if (recursos && ['/inicio', '/fim'].includes(rota)) {
			res.end(JSON.stringify(await recursos(rota)));
		} else if (arquivos.has(rota)) {
			res.setHeader('Content-Type', rota === '/' ? 'text/html' : rota.endsWith('.js') ? 'text/javascript' : 'application/json');
			res.end(await readFile(arquivos.get(rota)));
		} else res.writeHead(404).end();
	} catch (e) {
		console.error(e.message);
		res.writeHead(500).end();
	}
});

async function aguardar(ler) {
	for (let i = 0; i < 600; i++) {
		assert(!cancelar, 'Comparação interrompida');
		const v = await ler();
		if (v) return v;
		await esperar(150);
	}
	throw Error('Tempo excedido ao aguardar o Edge');
}

function conectar(ws) {
	let id = 0;
	const pendentes = new Map();
	ws.onmessage = e => {
		const m = JSON.parse(e.data);
		pendentes.get(m.id)?.(m);
	};
	return (method, params = {}, sessionId) => new Promise((ok, erro) => {
		const chave = ++id;
		const prazo = setTimeout(() => erro(Error('Sem resposta CDP: ' + method)), 10000);
		pendentes.set(chave, m => {
			clearTimeout(prazo);
			pendentes.delete(chave);
			const falha = m.error?.message || m.result?.exceptionDetails?.exception?.description;
			if (falha) erro(Error(falha));
			else ok(m.result);
		});
		ws.send(JSON.stringify({ method, params, sessionId, id: chave }));
	});
}

function amostrador(cdp) {
	let antes;
	return async rota => {
		const { processInfo } = await cdp('SystemInfo.getProcessInfo');
		if (rota === '/inicio') {
			antes = new Map(processInfo.map(p => [p.id, p.cpuTime]));
			return {};
		}
		const cpu = processInfo.reduce((s, p) => s + p.cpuTime - (antes.get(p.id) ?? 0), 0);
		const ids = processInfo.map(p => p.id);
		assert(ids.length && ids.every(Number.isSafeInteger));
		const { stdout } = await executar('powershell.exe', ['-NoProfile', '-Command',
			"(Get-Process -ErrorAction SilentlyContinue -Id " + ids.join(',') + ' | Measure-Object WorkingSet64 -Sum).Sum']);
		const memoriaMiB = Number(stdout.trim()) / 1048576;
		assert(memoriaMiB > 0 && cpu > 0, 'Falha nos contadores do Edge');
		return { cpuMs: cpu * 1000 / 600, memoriaMiB };
	};
}

async function web(largura, png) {
	const perfil = await mkdtemp(join(tmpdir(), 'vibe-player-'));
	const navegador = spawn(edge, ['--user-data-dir=' + perfil, '--remote-debugging-port=0',
		'--disable-frame-rate-limit', '--disable-gpu-vsync', '--no-first-run', '--no-default-browser-check',
		'--disable-background-mode', '--disable-backgrounding-occluded-windows',
		'--disable-features=CalculateNativeWinOcclusion', '--new-window', '--window-size=960,540', 'about:blank'], { stdio: 'ignore' });
	let ws, falha;
	navegador.on('error', e => { falha = e; });
	try {
		const [porta, caminho] = await aguardar(async () => {
			if (falha) throw falha;
			// O Edge pode se relançar: o primeiro processo sair não quer dizer que ele fechou.
			const texto = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8').catch(() => '');
			const linhas = texto.trim().split(/\r?\n/);
			return linhas[1] && linhas;
		});
		ws = new WebSocket('ws://127.0.0.1:' + porta + caminho);
		await once(ws, 'open', { signal: AbortSignal.timeout(10000) });
		const cdp = conectar(ws);
		recursos = amostrador(cdp);
		const aba = await aguardar(async () => (await cdp('Target.getTargets')).targetInfos
			.find(t => t.type === 'page' && t.url === 'about:blank'));
		const { sessionId } = await cdp('Target.attachToTarget', { targetId: aba.targetId, flatten: true });
		const avaliar = async expression => (await cdp('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
		await cdp('Page.bringToFront', {}, sessionId);
		await cdp('Page.navigate', { url: 'http://127.0.0.1:' + servidor.address().port + '/?' + largura }, sessionId);
		const resultado = await aguardar(() => avaliar('window.__erro || window.__resultado'));
		if (typeof resultado === 'string') throw Error(resultado);
		if (png) {
			const imagem = await avaliar('window.__capturar()');
			await writeFile(png, Buffer.from(imagem.split(',')[1], 'base64'));
		}
		return resultado;
	} finally {
		recursos = null;
		try {
			if (ws?.readyState === WebSocket.OPEN) {
				const fechado = once(ws, 'close').catch(() => {});
				ws.send(JSON.stringify({ id: 1000000, method: 'Browser.close' }));
				await Promise.race([fechado, esperar(5000)]);
			}
			if (navegador.pid && navegador.exitCode === null && !navegador.signalCode)
				await executar('taskkill.exe', ['/PID', String(navegador.pid), '/T', '/F']);
		} finally {
			ws?.close();
			await rm(perfil, { recursive: true, force: true, maxRetries: 20, retryDelay: 150 });
		}
	}
}

async function rust(largura, png, fixo) {
	const env = { ...process.env };
	if (png) env.VIBE_CAPTURA = png;
	else delete env.VIBE_CAPTURA;
	const { stdout } = await executar('player/target/release/vibe-player.exe',
		['--medir', largura + 'x' + largura * 9 / 16, ...(fixo ? ['--fixo'] : [])], { timeout: 90000, env });
	return JSON.parse(stdout);
}

function modelo(nome) {
	assert(nome && !/software|swiftshader|llvmpipe|softpipe|basic render|warp|gdi generic/i.test(nome),
		'GPU desconhecida ou renderização por software: ' + nome);
	return nome.toLowerCase().replace(/^angle \([^,]+,\s*/, '').replace(/direct3d.*|\/pcie.*|\/sse.*|,\s*(?:opengl|d3d).*/, '')
		.replace(/\(0x[\da-f]+\)|\(r\)|\(tm\)|nvidia|amd|intel|corporation|graphics processor/g, '').replace(/[^a-z0-9]/g, '');
}

// Rust fixo: terreno guardado na placa, como o WebGL faz. Rust: o protótipo, que reenvia a cada quadro.
const motores = ['Rust fixo', 'WebGL', 'Rust'];
const metricas = ['fps', 'medianaMs', 'p95Ms', 'p99Ms', 'cpuMs', 'primeiroMs', 'memoriaMiB'];
const resultados = [];
function tabela(largura) {
	const linhas = [];
	for (const motor of motores) {
		const grupo = resultados.filter(r => r.motor === motor && r.largura === largura);
		for (const metrica of metricas) {
			const v = grupo.map(r => r[metrica]).sort((a, b) => a - b);
			linhas.push({ motor, metrica, mediana: v[2].toFixed(3), minimo: v[0].toFixed(3), maximo: v[4].toFixed(3) });
		}
	}
	console.log(largura + 'x' + largura * 9 / 16);
	console.table(linhas);
}

await executar('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'player/compilar.ps1']);
await mkdir(pasta, { recursive: true });
servidor.listen(0, '127.0.0.1');
try {
	await once(servidor, 'listening');
	for (const largura of [1920, 3840]) {
		for (let i = 0; i < 5; i++) {
			for (const motor of (i % 2 ? motores.toReversed() : motores)) {
				assert(!cancelar, 'Comparação interrompida');
				console.log(largura, i + 1, motor);
				const png = i ? undefined : join(pasta, motor.replace(' ', '-') + '-' + largura + '.png');
				const r = await (motor === 'WebGL' ? web(largura, png) : rust(largura, png, motor === 'Rust fixo'));
				assert(r.largura === largura && r.altura === largura * 9 / 16, 'Framebuffer incorreto');
				assert(metricas.every(k => Number.isFinite(r[k]) && r[k] > 0), 'Métrica inválida');
				const base = resultados[0] ?? r;
				console.log(r.gpu);
				assert(modelo(r.gpu) && modelo(base.gpu) === modelo(r.gpu), 'GPUs diferentes ou não reconhecidas: ' + base.gpu + ' / ' + r.gpu);
				assert(r.posicao.every((v, j) => Math.abs(v - base.posicao[j]) < 0.0001), 'Trajetos diferentes');
				resultados.push({ motor, rodada: i + 1, ...r });
			}
		}
		tabela(largura);
	}
	await writeFile(join(pasta, 'resultados.json'), JSON.stringify(resultados, null, 2));
} finally {
	servidor.close();
	servidor.closeAllConnections();
}
