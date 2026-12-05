// Teste de ponta a ponta do MCP com tarefas reais: node testes/mcp.mjs
// Usa um editor próprio (porta e pasta de dados temporárias) num Edge sem janela; os seus projetos não são tocados.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const PORTA = 5191, DEPURACAO = 9341;
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!EDGE) { console.error('Este teste precisa do Microsoft Edge.'); process.exit(1); }

const dados = await mkdtemp(join(tmpdir(), 'vibe-teste-'));
const ambiente = { ...process.env, MEU_EDITOR_PORTA: String(PORTA), MEU_EDITOR_DADOS: dados };
const servidor = spawn(process.execPath, [join(RAIZ, 'servidor', 'servidor.mjs')], { cwd: RAIZ, env: ambiente, stdio: 'ignore' });
let edge, cliente, falhas = 0;

const conferir = (nome, certo, detalhe = '') => { console.log(`${certo ? '✓' : '✗'} ${nome}${detalhe ? `  (${detalhe})` : ''}`); if (!certo) falhas++; };

/** Chama uma ferramenta como uma IA chamaria. */
async function usar(nome, args = {}) {
	const r = await cliente.callTool({ name: nome, arguments: args }, undefined, { timeout: 120000 });
	const texto = r.content.find((c) => c.type === 'text')?.text ?? '';
	let valor;
	try { valor = JSON.parse(texto); } catch { valor = texto; }
	return { valor, texto, erro: !!r.isError, imagem: r.content.some((c) => c.type === 'image') };
}

try {
	for (let i = 0; i < 60; i++) { if (await fetch(`http://127.0.0.1:${PORTA}/api/status`).then((r) => r.ok, () => false)) break; await espera(500); }
	edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${DEPURACAO}`, `--user-data-dir=${join(dados, 'edge')}`, '--window-size=1280,720', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check', `http://127.0.0.1:${PORTA}/editor/`], { stdio: 'ignore' });
	cliente = new Client({ name: 'teste', version: '1' });
	await cliente.connect(new StdioClientTransport({ command: process.execPath, args: [join(RAIZ, 'mcp', 'mcp.mjs')], env: ambiente, cwd: RAIZ }));

	conferir('o servidor entrega um guia para a IA', (cliente.getInstructions() ?? '').includes('executar_lote'));
	const { tools } = await cliente.listTools();
	const leituras = tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name);
	conferir('ações de leitura marcadas', leituras.includes('ver_cena') && !leituras.includes('publicar'), `${leituras.length} de ${tools.length}`);
	conferir('remoções marcadas como destrutivas', tools.filter((t) => t.annotations?.destructiveHint).length === 3);

	let editor = false;
	for (let i = 0; i < 60 && !editor; i++) { await espera(1000); editor = !(await usar('ver_cena')).erro; }
	conferir('o editor respondeu', editor);
	await espera(4000);

	const montar = await usar('executar_lote', { passos: [
		{ acao: 'criar_fase', args: { nome: 'Teste', base: 'vazia' } },
		{ acao: 'criar_terreno', args: { nome: 'terreno', largura: 30, profundidade: 30, relevo: 'colinas' } },
		{ acao: 'configurar_iluminacao', args: { clima: 'entardecer', bloom: 0.6 } },
		{ acao: 'esculpir_terreno', args: { objeto: 'terreno', operacoes: [{ acao: 'descer', x: -6, z: -4, raio: 6, intensidade: 2 }] } },
		{ acao: 'criar_agua', args: { nome: 'lago', posicao: { x: -6, y: -0.8, z: -4 }, largura: 12, profundidade: 12 } },
		{ acao: 'plantar_vegetacao', args: { objeto: 'terreno', modo: 'cobrir' } },
		{ acao: 'adicionar_objeto', args: { tipo: 'cubo', nome: 'heroi', posicao: { x: 0, y: 2, z: 4 } } },
		{ acao: 'configurar_fisica', args: { objeto: 'heroi', tipo: 'personagem', controle: true } },
		{ acao: 'configurar_camera', args: { principal: 'heroi', tipo: 'terceira' } },
		{ acao: 'criar_particulas', args: { tipo: 'fogo', nome: 'fogueira', posicao: { x: 4, y: 0.5, z: 0 } } },
	] });
	conferir('montar uma fase inteira numa chamada', !montar.erro && montar.valor.feitos === 10, montar.erro ? montar.texto.slice(0, 200) : `${montar.valor.feitos} passos, ${montar.texto.length} letras de resposta`);
	await espera(1500);

	const resumo = await usar('ver_cena');
	const completa = await usar('ver_cena', { detalhes: true });
	conferir('ver_cena resumida', !resumo.erro && resumo.valor.objetos?.some((o) => o.tipo === 'agua'), `${resumo.texto.length} letras contra ${completa.texto.length} da completa`);
	const um = await usar('ver_cena', { objeto: 'heroi' });
	conferir('detalhe de um objeto', um.valor?.fisica?.tipo === 'personagem');

	const errado = await usar('criar_terreno', { tamanho: 30 });
	conferir('campo errado dá mensagem útil', errado.erro && errado.texto.includes('Campos aceitos'), errado.texto.slice(0, 90));
	const antes = (await usar('ver_cena')).valor.objetos.length;
	const ruim = await usar('executar_lote', { passos: [{ acao: 'adicionar_objeto', args: { tipo: 'cubo' } }, { acao: 'adicionar_objeto', args: { tipo: 'piramide' } }] });
	conferir('lote com erro não deixa pela metade', ruim.erro && (await usar('ver_cena')).valor.objetos.length === antes);

	const jogo = await usar('testar_jogo', { teclas: ['ArrowUp'], segundos: 2 });
	conferir('testar o jogo', !jogo.erro && jogo.imagem, jogo.erro ? jogo.texto.slice(0, 200) : '');
	const tela = await usar('ver_tela', { largura: 640, altura: 360 });
	conferir('ver a tela', !tela.erro && tela.imagem);
	const desfeito = await usar('desfazer');
	conferir('desfazer a última mudança da IA', !desfeito.erro);
	const publicado = await usar('publicar', { plataforma: 'web' });
	conferir('publicar para a Web', !publicado.erro && publicado.valor.kb > 0, publicado.erro ? publicado.texto.slice(0, 200) : `${publicado.valor.kb} KB`);
} catch (e) {
	conferir('o teste rodou até o fim', false, e.message);
} finally {
	await cliente?.close().catch(() => {});
	const versao = await fetch(`http://127.0.0.1:${DEPURACAO}/json/version`).then((r) => r.json(), () => null);
	if (versao) {
		const ws = new WebSocket(versao.webSocketDebuggerUrl);
		await new Promise((ok) => { ws.onopen = () => { ws.send(JSON.stringify({ id: 1, method: 'Browser.close' })); setTimeout(ok, 800); }; ws.onerror = ok; });
	}
	edge?.kill();
	servidor.kill();
	await espera(500);
	await rm(dados, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
}
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
