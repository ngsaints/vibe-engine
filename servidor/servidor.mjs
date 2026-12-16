// Servidor local: rotas HTTP e arquivos. A lógica fica em projeto.mjs, assets.mjs e ia.mjs.
import { createServer } from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { join, resolve, sep, extname } from 'node:path';
import { spawn } from 'node:child_process';
import { RAIZ, THREE_DIR, PROJETO, ASSETS, PORTA, URL_EDITOR } from './config.mjs';
import { publicar, pastaDePublicacao } from './publicar.mjs';
import { gerarInstalador, pastaDoInstalador } from './instalador.mjs';
import { pngDoIcone, iconeDoEditor } from './icone.mjs';
import { prepararProjetos, idAberto, listarProjetos, abrirProjeto, criarProjeto, importarProjeto, renomearProjeto, excluirProjeto } from './projetos.mjs';
import { emFila, carregarProjeto, salvarProjeto, observarScripts } from './projeto.mjs';
import { lerJogo, achar, carregarFase, OPERACOES } from './fases.mjs';
import { listarAssets, adicionarAsset } from './assets.mjs';
import { iaLigada, ligarIa, lerHistorico, editorAtivo, avisarScriptExterno, conectarEditor, receberResposta, executarAcao, trocarProjeto } from './ia.mjs';
import { listarPlugins, ativarPlugin, pastaDoUsuario, arquivoDoPlugin } from './plugins.mjs';
import { resumoDoProjeto, exportarProjeto, conferirPacote, nomeDeArquivo, EXTENSAO } from './pacote.mjs';

const ROTAS = [
	['/ponte/', join(RAIZ, 'ponte')],
	['/compartilhado/', join(RAIZ, 'compartilhado')],
	['/libs/three-gpu-pathtracer/', join(RAIZ, 'node_modules', 'three-gpu-pathtracer', 'build')],
	['/libs/three-mesh-bvh/', join(RAIZ, 'node_modules', 'three-mesh-bvh', 'build')],
	['/libs/rapier/', join(RAIZ, 'node_modules', '@dimforge', 'rapier3d-compat', 'dist')],
	['/assets/', () => ASSETS], // do projeto aberto
	['/editor/', join(THREE_DIR, 'editor')],
	['/build/', join(THREE_DIR, 'build')],
	['/src/', join(THREE_DIR, 'src')],
	['/examples/', join(THREE_DIR, 'examples')],
	['/files/', join(THREE_DIR, 'files')],
];

const TIPOS = {
	'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png',
	'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
	'.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

// Só aceita a própria máquina: bloqueia outros sites abertos no navegador.
function permitido(req) {
	const hosts = [`127.0.0.1:${PORTA}`, `localhost:${PORTA}`];
	if (!hosts.includes(req.headers.host)) return false;
	if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return false;
	if (req.url.startsWith('/api/') && !['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) return false;
	if (req.method === 'POST' && req.headers['x-meu-editor'] !== '1') return false;
	return true;
}

function responder(res, status, dados) {
	res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
	res.end(JSON.stringify(dados));
}

async function corpo(req) {
	const partes = [];
	let total = 0;
	for await (const parte of req) {
		total += parte.length;
		if (total > 400 * 1024 * 1024) throw new Error('Conteúdo grande demais.');
		partes.push(parte);
	}
	return Buffer.concat(partes);
}
const corpoJson = async (req) => JSON.parse((await corpo(req)).toString('utf8') || '{}');

// Só o navegador envia este cabeçalho: a IA e a linha de comando não ligam a própria chave.
const veioDoEditor = (req) => req.headers['sec-fetch-site'] === 'same-origin';
function exigirEditor(req, oQue) {
	if (!veioDoEditor(req)) throw Object.assign(new Error(oQue), { status: 403 });
}

const abrirPasta = (pasta) => { if (process.platform === 'win32') spawn('explorer', [pasta], { detached: true, stdio: 'ignore' }).unref(); };

const API = {
	'GET /api/status': () => emFila(async () => ({ app: 'meu-editor-3d', raiz: RAIZ, editorAberto: !!editorAtivo(), ia: await iaLigada(), projeto: PROJETO, url: URL_EDITOR })),
	'GET /api/projeto': () => emFila(async () => {
		const jogo = await lerJogo();
		const fase = achar(jogo, jogo.atual);
		const projeto = await carregarProjeto(fase.id);
		return { fase, jogo: { id: await idAberto(), nome: jogo.nome ?? 'Meu jogo' }, projeto, exemplo: !projeto && !!jogo.exemplo };
	}),
	'POST /api/projeto': async (req) => {
		const { cliente, jogo: aberto, fase, projeto } = await corpoJson(req);
		if (editorAtivo() && editorAtivo().id !== cliente) throw Object.assign(new Error('Outra aba do editor está ativa.'), { status: 409 });
		await emFila(async () => {
			// Uma aba ainda com outro projeto na memória não pode salvar neste.
			if ((await idAberto()) !== aberto) throw Object.assign(new Error('Outro projeto foi aberto. Recarregue o editor.'), { status: 409 });
			const jogo = await lerJogo();
			if (!jogo.fases.some((f) => f.id === fase)) throw new Error('Fase desconhecida. Recarregue o editor.');
			await salvarProjeto(fase, projeto, avisarScriptExterno);
		});
	},
	'GET /api/fases': () => emFila(lerJogo),
	'GET /api/fase': (_req, url) => emFila(() => carregarFase(url.searchParams.get('id'), { registrar: false })),
	'POST /api/fases': async (req) => {
		const { op, ...args } = await corpoJson(req);
		if (!Object.hasOwn(OPERACOES, op)) throw new Error('Operação desconhecida: ' + op);
		return emFila(() => OPERACOES[op](args));
	},
	'POST /api/resposta': async (req) => receberResposta(await corpoJson(req)),
	'POST /api/acao': async (req) => {
		const { acao, args } = await corpoJson(req);
		return { resultado: await executarAcao(acao, args) };
	},
	'GET /api/ia': async () => ({ ligado: await iaLigada(), historico: await lerHistorico(8), mcp: { mcpServers: { 'vibe-engine': { command: process.execPath, args: [join(RAIZ, 'mcp', 'mcp.mjs')] } } }, pasta: RAIZ }),
	// Arquivo de projeto (.meu3d). A IA usa as ações exportar_projeto e importar_projeto, que respeitam a chave.
	'GET /api/pacote': () => emFila(resumoDoProjeto),
	'POST /api/pacote/exportar': async (req) => {
		const { nome } = await corpoJson(req);
		const pacote = await emFila(() => exportarProjeto(nome));
		return { anexo: pacote.bytes, nomeDoAnexo: nomeDeArquivo(pacote.nome) + EXTENSAO };
	},
	'POST /api/pacote/conferir': async (req) => conferirPacote(await corpo(req)).resumo,
	'POST /api/pacote/importar': async (req) => {
		exigirEditor(req, 'Pela linha de comando, use a ação importar_projeto.');
		const bytes = await corpo(req);
		return trocarProjeto(() => importarProjeto(bytes));
	},
	// Projetos, pela interface. A IA usa as ações do grupo "projeto".
	'GET /api/projetos': async () => ({ projetos: await emFila(listarProjetos) }),
	'POST /api/projetos': async (req) => {
		exigirEditor(req, 'Pela linha de comando, use as ações de projeto.');
		const { op, ...args } = await corpoJson(req);
		if (op === 'abrir') return trocarProjeto(() => abrirProjeto(args.projeto));
		if (op === 'criar') return trocarProjeto(() => criarProjeto(args));
		if (op === 'renomear') return emFila(() => renomearProjeto(args.projeto, args.nome));
		if (op === 'excluir') return emFila(() => excluirProjeto(args.projeto));
		throw new Error('Operação desconhecida: ' + op);
	},
	'POST /api/ia': async (req) => {
		exigirEditor(req, 'A chave da IA só pode ser mudada pelo editor.');
		await ligarIa((await corpoJson(req)).ligado);
	},
	'POST /api/publicar': async (req) => {
		exigirEditor(req, 'Pela linha de comando, use a ação publicar.');
		const { plataforma, qualidade } = await corpoJson(req);
		return emFila(() => publicar(plataforma, qualidade));
	},
	// Só abre a pasta das publicações deste projeto no Explorador de Arquivos.
	'POST /api/publicar/mostrar': async (req) => {
		exigirEditor(req, 'Só o editor abre pastas.');
		abrirPasta(pastaDePublicacao());
	},
	'POST /api/instalador': async (req) => {
		exigirEditor(req, 'O instalador só é gerado pelo editor.');
		const pedido = await corpoJson(req);
		return emFila(() => gerarInstalador(pedido));
	},
	'POST /api/instalador/mostrar': async (req) => {
		exigirEditor(req, 'Só o editor abre pastas.');
		abrirPasta(pastaDoInstalador());
	},
	// Plugins: só o editor liga e desliga (o código deles roda dentro do editor, com os mesmos poderes de um script).
	'GET /api/plugins': async () => ({ plugins: await listarPlugins(), pasta: await pastaDoUsuario() }),
	'POST /api/plugins': async (req) => {
		exigirEditor(req, 'Plugins só podem ser ligados pelo editor.');
		const { id, ativo } = await corpoJson(req);
		return ativarPlugin(id, ativo);
	},
	'POST /api/plugins/pasta': async (req) => {
		exigirEditor(req, 'Só o editor abre pastas.');
		abrirPasta(await pastaDoUsuario());
	},
	'GET /api/assets': async () => ({ assets: await listarAssets() }),
	'POST /api/assets': async (req, url) => ({ nome: await adicionarAsset(url.searchParams.get('nome') ?? '', await corpo(req)) }),
};

// O ícone da aba: nos endereços que o editor original usa, entregamos o nosso (pintado uma vez).
const ICONES = {
	'/favicon.ico': ['image/x-icon', iconeDoEditor],
	'/files/favicon.ico': ['image/x-icon', iconeDoEditor],
	'/files/favicon_white.ico': ['image/x-icon', iconeDoEditor],
	'/editor/images/icon.png': ['image/png', () => pngDoIcone(192)],
};
const pintados = new Map();

async function arquivoEstatico(res, caminho) {
	const icone = ICONES[caminho];
	if (icone) {
		if (!pintados.has(icone[1])) pintados.set(icone[1], icone[1]());
		res.writeHead(200, { 'content-type': icone[0], 'cache-control': 'no-store' });
		return res.end(pintados.get(icone[1]));
	}
	if (caminho === '/' || caminho === '/editor') { res.writeHead(302, { location: '/editor/' }); return res.end(); }
	if (caminho === '/editor/') caminho = '/editor/index.html';
	if (caminho.startsWith('/plugins/')) { // arquivos de plugins ligados (servidor/plugins.mjs confere o caminho)
		const arquivo = await arquivoDoPlugin(caminho.slice('/plugins/'.length));
		if (!arquivo) { res.writeHead(404); return res.end('Não encontrado'); }
		res.writeHead(200, { 'content-type': TIPOS[extname(arquivo).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' });
		return createReadStream(arquivo).pipe(res);
	}
	const rota = ROTAS.find(([prefixo]) => caminho.startsWith(prefixo));
	const base = rota && (typeof rota[1] === 'function' ? rota[1]() : rota[1]);
	const alvo = rota && resolve(base, caminho.slice(rota[0].length));
	const info = alvo && alvo.startsWith(base + sep) && (await stat(alvo).catch(() => null));
	if (!info || !info.isFile()) { res.writeHead(404); return res.end('Não encontrado'); }
	res.writeHead(200, { 'content-type': TIPOS[extname(alvo).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' });
	createReadStream(alvo).pipe(res);
}

function abrirNavegador() {
	if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', URL_EDITOR], { detached: true, stdio: 'ignore' }).unref();
}

const servidor = createServer(async (req, res) => {
	try {
		if (!permitido(req)) { res.writeHead(403); return res.end('Bloqueado'); }
		const url = new URL(req.url, URL_EDITOR);
		if (req.method === 'GET' && url.pathname === '/api/eventos') return conectarEditor(url.searchParams.get('cliente'), req, res);
		if (!url.pathname.startsWith('/api/')) return await arquivoEstatico(res, decodeURIComponent(url.pathname));
		const rota = API[`${req.method} ${url.pathname}`];
		if (!rota) return responder(res, 404, { ok: false, erro: 'Rota desconhecida.' });
		const resultado = await rota(req, url);
		if (resultado?.anexo) {
			res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${resultado.nomeDoAnexo}"`, 'cache-control': 'no-store' });
			return res.end(resultado.anexo);
		}
		responder(res, 200, { ok: true, ...resultado });
	} catch (erro) {
		if (!res.headersSent) responder(res, erro.status ?? 500, { ok: false, erro: erro.message });
		else res.end();
	}
});

const desktop = process.argv.includes('--desktop');
servidor.on('error', async (erro) => {
	if (erro.code !== 'EADDRINUSE') throw erro;
	if (desktop || process.argv.includes('--alternativa')) {
		// Só reutilize o servidor desta instalação. Nunca abra uma página arbitrária na porta ocupada.
		const info = await fetch(new URL('/api/status', URL_EDITOR), {
			redirect: 'error', signal: AbortSignal.timeout(3000),
		}).then((r) => r.json()).catch(() => null);
		if (info?.app !== 'meu-editor-3d' || info.url !== URL_EDITOR || info.raiz !== RAIZ) {
			process.exitCode = 1;
			return;
		}
		if (desktop) console.log('VIBE_READY ' + URL_EDITOR);
		else abrirNavegador();
		return;
	}
	console.log(`O editor já está rodando em ${URL_EDITOR}`);
	if (process.argv.includes('--abrir')) abrirNavegador();
});

if (process.argv.includes('--encerrar-ocioso')) {
	let semEditor = 0;
	setInterval(() => {
		semEditor = editorAtivo() ? 0 : semEditor + 1;
		if (semEditor >= 30) process.exit(0); // 30 minutos sem nenhum editor aberto
	}, 60_000).unref();
}

servidor.listen(PORTA, '127.0.0.1', async () => {
	await emFila(async () => {
		await prepararProjetos();
		await observarScripts(avisarScriptExterno);
	});
	if (desktop) {
		// O pipe é exclusivo do processo Tauri. Drene as gravações ao fechar a janela.
		process.stdin.once('end', () => {
			servidor.close();
			emFila(async () => process.exit(0));
		});
		process.stdin.resume();
		console.log('VIBE_READY ' + URL_EDITOR);
		return;
	}
	console.log(`Editor em ${URL_EDITOR}\nProjeto em ${PROJETO}\nDeixe esta janela aberta enquanto usa o editor.`);
	if (process.argv.includes('--abrir')) abrirNavegador();
});
