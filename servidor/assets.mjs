// Arquivos do navegador de conteúdo (assets do projeto aberto).
import { readdir, mkdir, stat, writeFile, rename, rmdir } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { ASSETS, PROJETO } from './config.mjs';

export const TIPOS_DE_ASSET = {
	'.glb': 'modelo', '.gltf': 'modelo', '.fbx': 'modelo',
	'.png': 'imagem', '.jpg': 'imagem', '.jpeg': 'imagem', '.webp': 'imagem',
	'.hdr': 'ceu', '.exr': 'ceu',
	'.ttf': 'fonte', '.otf': 'fonte', '.woff': 'fonte', '.woff2': 'fonte',
	'.mp3': 'som', '.ogg': 'som', '.wav': 'som',
};

export async function listarAssets() {
	await mkdir(ASSETS, { recursive: true });
	const lista = [];
	for (const nome of await readdir(ASSETS)) {
		const tipo = TIPOS_DE_ASSET[extname(nome).toLowerCase()];
		const info = tipo && (await stat(join(ASSETS, nome)));
		if (info?.isFile()) lista.push({ nome, tipo, tamanho: info.size });
	}
	return lista;
}

/** Grava um arquivo enviado pela interface, sem nunca sobrescrever outro. */
export async function adicionarAsset(nomeOriginal, bytes) {
	const extensao = extname(nomeOriginal).toLowerCase();
	if (!TIPOS_DE_ASSET[extensao]) throw new Error('Formato não aceito: ' + (extensao || nomeOriginal));
	const base = basename(nomeOriginal, extname(nomeOriginal)).replace(/[^\p{L}\p{N} ._-]+/gu, '_').slice(0, 60) || 'arquivo';
	await mkdir(ASSETS, { recursive: true });
	for (let n = 1; ; n++) {
		const nome = (n === 1 ? base : `${base}_${n}`) + extensao;
		try {
			await writeFile(join(ASSETS, nome), bytes, { flag: 'wx' });
			return nome;
		} catch (e) {
			if (e.code !== 'EEXIST') throw e;
		}
	}
}

/** A primeira versão guardava os modelos em projeto/modelos. */
export async function migrarModelos() {
	const antiga = join(PROJETO, 'modelos');
	const nomes = await readdir(antiga).catch(() => null);
	if (!nomes) return;
	await mkdir(ASSETS, { recursive: true });
	for (const nome of nomes) {
		const destino = join(ASSETS, nome);
		if (!(await stat(destino).catch(() => null))) await rename(join(antiga, nome), destino);
	}
	await rmdir(antiga).catch(() => {});
}
