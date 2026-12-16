// Gera o instalador do editor para outro computador: um .exe com o editor, as bibliotecas e o próprio Node.
// Nada é baixado: tudo sai desta máquina. Os projetos só vão junto se for pedido (e só o aberto).
import { readdir, readFile, writeFile, mkdir, rm, stat } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { zipSync, strToU8 } from '../vendor/three/examples/jsm/libs/fflate.module.js';
import { RAIZ, PROJETO, JOGO } from './config.mjs';
import { compilador } from './publicar.mjs';
import { iconeDoEditor } from './icone.mjs';
import { nomeDeArquivo } from './pacote.mjs';
import { NOME_DO_EDITOR } from '../compartilhado/marca.mjs';

const ARQUIVOS = ['Abrir Editor.bat', 'CLAUDE.md', 'LEIA-ME.md', 'MAPA.md', 'PLANO.md', 'LICENSE', 'cli.mjs', 'verificar.mjs', 'package.json', 'package-lock.json', 'docs/SCRIPTS.md', 'docs/PLUGINS.md', 'vendor/three/LICENSE', 'vendor/three/package.json'];
const PASTAS = ['exemplos', 'plugins', 'tipos', 'compartilhado', 'lib', 'mcp', 'ponte', 'servidor', 'testes','vendor/three/build', 'vendor/three/editor', 'vendor/three/examples/jsm', 'vendor/three/examples/fonts', 'vendor/three/files', 'node_modules'];
// node_modules/three veio só como dependência de outras: o editor usa o de vendor/.
const IGNORAR = new Set(['node_modules/three', 'node_modules/.cache', '.git']);

const AVISO_DO_NODE = `Esta pasta traz o programa Node.js (node.exe), distribuído sob a licença MIT.
Licença completa e código-fonte: https://github.com/nodejs/node
`;

async function juntar(zip, relativo, absoluto = join(RAIZ, relativo)) {
	if (IGNORAR.has(relativo) || IGNORAR.has(basename(relativo))) return;
	const info = await stat(absoluto).catch(() => null);
	if (!info) return;
	if (info.isFile()) {
		if (!relativo.endsWith('.tmp')) zip[relativo] = [await readFile(absoluto), { level: /\.(png|jpe?g|webp|mp3|ogg)$/i.test(relativo) ? 0 : 6 }];
		return;
	}
	for (const nome of await readdir(absoluto)) await juntar(zip, `${relativo}/${nome}`, join(absoluto, nome));
}

export const pastaDoInstalador = () => join(RAIZ, 'instalador');

export async function gerarInstalador({ levarProjeto = false } = {}) {
	const csc = compilador();
	await stat(csc).catch(() => { throw new Error('Não achei o compilador do Windows (.NET Framework 4).'); });
	const zip = {};
	await juntar(zip, 'VibeEngine.exe');
	if (zip['VibeEngine.exe']) await juntar(zip, 'WebView2Loader.dll');
	for (const arquivo of ARQUIVOS) await juntar(zip, arquivo);
	for (const pasta of PASTAS) await juntar(zip, pasta);
	zip['node/node.exe'] = await readFile(process.execPath);
	zip['node/LEIA-ME.txt'] = strToU8(AVISO_DO_NODE);
	const icone = iconeDoEditor();
	zip['editor.ico'] = icone;
	if (levarProjeto) {
		// Só o que é do jogo: sem backups, histórico, publicações e pacotes exportados.
		const id = basename(PROJETO);
		await juntar(zip, `projetos/${id}/${basename(JOGO)}`, JOGO);
		for (const pasta of ['fases', 'assets']) await juntar(zip, `projetos/${id}/${pasta}`, join(PROJETO, pasta));
	}

	const saida = pastaDoInstalador();
	const obra = join(saida, '.obra');
	await mkdir(obra, { recursive: true });
	try {
		const fonte = (await readFile(join(RAIZ, 'servidor', 'instalador.cs'), 'utf8'))
			.replaceAll('@TITULO@', NOME_DO_EDITOR)
			.replaceAll('@PASTA@', NOME_DO_EDITOR.replace(/[^\p{L}\p{N}]+/gu, ''));
		await writeFile(join(obra, 'instalador.cs'), '﻿' + fonte);
		await writeFile(join(obra, 'editor.ico'), icone);
		await writeFile(join(obra, 'editor.zip'), zipSync(zip));
		const exe = join(saida, `${nomeDeArquivo(NOME_DO_EDITOR)}-instalar.exe`);
		const referencias = ['System.IO.Compression', 'System.Windows.Forms', 'System.Drawing'].map((r) => `/reference:${r}.dll`);
		await promisify(execFile)(csc, ['/nologo', '/target:winexe', '/optimize+', `/out:${exe}`, '/win32icon:editor.ico', '/resource:editor.zip,editor.zip', ...referencias, 'instalador.cs'], { cwd: obra, windowsHide: true })
			.catch((e) => { throw new Error('Não consegui gerar o instalador: ' + String(e.stdout || e.message).trim().slice(0, 400)); });
		return { arquivo: exe, kb: Math.round((await stat(exe)).size / 1024), levouProjeto: levarProjeto };
	} finally {
		await rm(obra, { recursive: true, force: true });
	}
}
