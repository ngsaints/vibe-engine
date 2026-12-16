// Publicar o jogo para quem vai jogar: versão Web (pasta e ZIP) e programa .exe para Windows.
// Tudo com o que já existe na máquina: o .exe é compilado pelo csc que vem no Windows.
import { readdir, readFile, writeFile, mkdir, rm, stat } from 'node:fs/promises';
import { join, dirname, posix } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { zipSync, strToU8 } from '../vendor/three/examples/jsm/libs/fflate.module.js';
import { RAIZ, THREE_DIR, PROJETO, ASSETS } from './config.mjs';
import { carregarProjeto } from './projeto.mjs';
import { lerJogo } from './fases.mjs';
import { nomeDeArquivo } from './pacote.mjs';
import { enxugarFase, enxugarCodigo, separarFisica, assetsUsados } from './otimizar.mjs';

export const PLATAFORMAS = ['web', 'windows', 'android', 'ios'];
export const QUALIDADES = ['automatica', 'alta', 'celular'];

// Os mesmos endereços que o servidor do editor usa; no jogo publicado ficam dentro de "motor/".
const ORIGEM = [
	['/ponte/', join(RAIZ, 'ponte')],
	['/compartilhado/', join(RAIZ, 'compartilhado')],
	['/editor/', join(THREE_DIR, 'editor')],
	['/build/', join(THREE_DIR, 'build')],
	['/examples/', join(THREE_DIR, 'examples')],
	['/libs/rapier/', join(RAIZ, 'node_modules', '@dimforge', 'rapier3d-compat', 'dist')],
];
const MAPA = { three: '/build/three.module.js', 'three/webgpu': '/build/three.webgpu.js', 'three/addons/': '/examples/jsm/', 'three/tsl': '/build/three.tsl.js' };
const IMPORTACOES = /(?:^|\n)[ \t]*(?:import|export)\b(?:[^'"();]*?\bfrom)?[ \t]*['"]([^'"\n]+)['"]/g;

function resolver(especificador, de) {
	if (especificador.startsWith('.')) return posix.normalize(posix.join(posix.dirname(de), especificador));
	if (especificador.startsWith('/')) return especificador;
	if (MAPA[especificador]) return MAPA[especificador];
	if (especificador.startsWith('three/addons/')) return MAPA['three/addons/'] + especificador.slice('three/addons/'.length);
	return null;
}

/** Só os arquivos do motor que o jogo realmente importa, a partir de ponte/publicado.js. */
async function motor(extras = []) {
	const arquivos = new Map();
	const fila = ['/ponte/publicado.js', ...extras];
	while (fila.length) {
		const url = fila.pop();
		if (arquivos.has(url)) continue;
		const origem = ORIGEM.find(([prefixo]) => url.startsWith(prefixo));
		if (!origem) throw new Error('Arquivo do motor fora das pastas conhecidas: ' + url);
		const dados = await readFile(join(origem[1], url.slice(origem[0].length)));
		arquivos.set(url, dados);
		for (const [, especificador] of dados.toString('utf8').matchAll(IMPORTACOES)) {
			const proximo = resolver(especificador, url);
			if (proximo) fila.push(proximo);
		}
	}
	return arquivos;
}

const escapar = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const pagina = (titulo) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
	<title>${escapar(titulo)}</title>
	<style>
		html, body { margin: 0; height: 100%; overflow: hidden; background: #0b0d1c; font-family: "Segoe UI", system-ui, sans-serif; }
		#carregando { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; color: #eef0ff; font-size: 18px; letter-spacing: 0.02em; }
		#jogo canvas { display: block; outline: none; }
	</style>
	<script type="importmap">
		{ "imports": { "three": "./motor/build/three.module.js", "three/webgpu": "./motor/build/three.webgpu.js", "three/tsl": "./motor/build/three.tsl.js", "three/addons/": "./motor/examples/jsm/", "/libs/rapier/rapier.mjs": "./motor/libs/rapier/rapier.mjs" } }
	</script>
</head>
<body>
	<div id="jogo"></div>
	<div id="carregando">Carregando ${escapar(titulo)}...</div>
	<script type="module" src="./motor/ponte/publicado.js"></script>
</body>
</html>
`;

/** Todos os arquivos do jogo publicado, na memória. */
async function montar(qualidade = 'automatica') {
	const jogo = await lerJogo();
	const nome = jogo.nome ?? 'Meu jogo';
	const arquivos = {};
	let webgpu = false;
	const projetos = [];
	for (const fase of jogo.fases) {
		const projeto = await carregarProjeto(fase.id, { registrar: false });
		if (!projeto) throw new Error(`A fase "${fase.nome}" está vazia.`);
		webgpu ||= projeto.project?.renderer === 'WebGPURenderer';
		delete projeto.history;
		projetos.push(projeto);
		arquivos[`fases/${fase.id}.json`] = strToU8(JSON.stringify(enxugarFase(projeto)));
	}
	arquivos['jogo.json'] = strToU8(JSON.stringify({ nome, inicial: jogo.inicial, fases: jogo.fases, ...(qualidade !== 'automatica' ? { qualidade } : {}) }));
	arquivos['index.html'] = strToU8(pagina(nome));
	const extras = webgpu ? ['/build/three.webgpu.js'] : [];
	extras.push('/ponte/runtime/ceu-worker.js'); // aberto por endereço, não por import
	if (usaFisica(projetos)) extras.push('/libs/rapier/rapier.mjs', '/ponte/runtime/fisica-worker.js');
	if (projetos.some((p) => Object.values(p.scripts ?? {}).flat().some((s) => /navegacao|calcularRota/.test(s.source)))) {
		arquivos['motor/compartilhado/navegacao.wasm'] = await readFile(join(RAIZ, 'compartilhado/navegacao.wasm'));
	}
	for (const [url, dados] of await motor(extras)) arquivos['motor' + url] = /\.m?js$/.test(url) ? Buffer.from(enxugarCodigo(dados.toString('utf8'))) : dados;
	separarFisica(arquivos);
	// fotos do terreno e do planeta: só vão se alguma fase tiver relevo
	if (projetos.some((p) => p.scene?.geometries?.some((g) => g.type === 'TerrenoGeometry' || g.type === 'PlanetaGeometry'))) {
		const pasta = join(RAIZ, 'ponte', 'texturas');
		for (const nome of await readdir(pasta)) arquivos['motor/ponte/texturas/' + nome] = await readFile(join(pasta, nome));
	}
	const conteudo = (await readdir(ASSETS, { withFileTypes: true }).catch(() => [])).filter((e) => e.isFile()).map((e) => e.name);
	const usados = assetsUsados(conteudo, projetos);
	for (const arquivo of usados) arquivos['assets/' + arquivo] = await readFile(join(ASSETS, arquivo));
	return { nome, arquivos, semUso: conteudo.filter((c) => !usados.includes(c)) };
}

export function usaFisica(projetos) {
	return projetos.some((p) => p.scene?.object?.children?.some((o) => o.userData?.fisica?.tipo));
}

const zipar = (arquivos) => zipSync(Object.fromEntries(Object.entries(arquivos).map(([c, d]) => [c, [d, { level: /\.(png|jpe?g|webp|mp3|ogg)$/i.test(c) ? 0 : 9 }]])));

export function pacoteMovel({ nome, arquivos }, plataforma) {
	const json = (dados) => strToU8(JSON.stringify(dados, null, 2));
	const pacote = {
		'package.json': json({
			name: 'vibe-game', private: true, version: '1.0.0',
			dependencies: { '@capacitor/core': '^8.0.0', ['@capacitor/' + plataforma]: '^8.0.0' },
			devDependencies: { '@capacitor/cli': '^8.0.0' },
			scripts: { preparar: 'cap add ' + plataforma, sincronizar: 'cap sync ' + plataforma, abrir: 'cap open ' + plataforma },
		}),
		'capacitor.config.json': json({ appId: 'com.exemplo.meujogo', appName: nome, webDir: 'www' }),
		'LEIA-ME.txt': strToU8(`Projeto Capacitor para ${plataforma}. O jogo usa WebView.
Instale Node.js 22+ e ${plataforma === 'ios' ? 'Xcode no macOS' : 'Android Studio com Android SDK'}.
Escolha um appId próprio em capacitor.config.json antes de preparar.
Na pasta extraída, execute em ordem:
  npm install
  npm run preparar
  npm run sincronizar
  npm run abrir
Compile e assine na IDE. Para atualizar, substitua www e repita sincronizar.
https://capacitorjs.com/docs/getting-started`),
	};
	for (const [caminho, dados] of Object.entries(arquivos)) pacote['www/' + caminho] = dados;
	return zipar(pacote);
}

async function web({ nome, arquivos }, saida) {
	const pasta = join(saida, 'web');
	await rm(pasta, { recursive: true, force: true, maxRetries: 5 }); // só a pasta que a própria publicação cria
	for (const [caminho, dados] of Object.entries(arquivos)) {
		await mkdir(dirname(join(pasta, caminho)), { recursive: true });
		await writeFile(join(pasta, caminho), dados);
	}
	const zip = join(saida, `${nomeDeArquivo(nome)}-web.zip`);
	await writeFile(zip, zipar(arquivos));
	return { arquivo: zip, pasta, kb: Math.round((await stat(zip)).size / 1024) };
}

export function compilador() {
	if (process.platform !== 'win32') throw new Error('O .exe só pode ser gerado no Windows.');
	return join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
}

async function windows({ nome, arquivos }, saida) {
	const csc = compilador();
	await stat(csc).catch(() => { throw new Error('Não achei o compilador do Windows (.NET Framework 4).'); });
	const obra = join(saida, '.obra');
	await mkdir(obra, { recursive: true });
	try {
		// O título entra no código-fonte: sem aspas, barras invertidas ou quebras de linha.
		const titulo = nome.replace(/["\\\r\n]/g, ' ');
		const fonte = (await readFile(join(RAIZ, 'servidor', 'lancador.cs'), 'utf8')).replaceAll('@TITULO@', titulo).replaceAll('@PERFIL@', nomeDeArquivo(nome));
		await writeFile(join(obra, 'lancador.cs'), '﻿' + fonte);
		await writeFile(join(obra, 'jogo.zip'), zipar(arquivos));
		const exe = join(saida, `${nomeDeArquivo(nome)}.exe`);
		await promisify(execFile)(csc, ['/nologo', '/target:winexe', '/optimize+', `/out:${exe}`, '/resource:jogo.zip,jogo.zip', '/reference:System.IO.Compression.dll', 'lancador.cs'], { cwd: obra, windowsHide: true })
			.catch((e) => { throw new Error('Não consegui gerar o .exe: ' + String(e.stdout || e.message).trim().slice(0, 400) + ' (feche o jogo se ele estiver aberto)'); });
		return { arquivo: exe, kb: Math.round((await stat(exe)).size / 1024) };
	} finally {
		await rm(obra, { recursive: true, force: true });
	}
}

export const pastaDePublicacao = () => join(PROJETO, 'publicado');

export async function publicar(plataforma, qualidade = 'automatica') {
	if (!PLATAFORMAS.includes(plataforma)) throw new Error(`Plataforma desconhecida. Existem: ${PLATAFORMAS.join(', ')}.`);
	if (!QUALIDADES.includes(qualidade)) throw new Error(`Qualidade desconhecida. Existem: ${QUALIDADES.join(', ')}.`);
	const jogo = await montar(qualidade);
	const saida = pastaDePublicacao();
	await mkdir(saida, { recursive: true });
	let resultado;
	if (plataforma === 'android' || plataforma === 'ios') {
		const arquivo = join(saida, nomeDeArquivo(jogo.nome) + '-' + plataforma + '.zip');
		const pacote = pacoteMovel(jogo, plataforma);
		await writeFile(arquivo, pacote);
		resultado = { arquivo, kb: Math.round(pacote.length / 1024), projetoCapacitor: true };
	} else resultado = await (plataforma === 'web' ? web : windows)(jogo, saida);
	return { plataforma, jogo: jogo.nome, ...resultado, ...(jogo.semUso.length ? { semUso: jogo.semUso } : {}) };
}
