// O projeto inteiro num arquivo só (pacote): um ZIP com meu3d.json, jogo.json, fases/ e assets/.
// Ficam de fora o que é desta máquina: backups, histórico e a chave da IA.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { zipSync, unzipSync, strToU8, strFromU8 } from '../vendor/three/examples/jsm/libs/fflate.module.js';
import { FASES, ASSETS } from './config.mjs';
import { lerJogo } from './fases.mjs';
import { FORMATO, EXTENSAO_DE_PACOTE } from '../compartilhado/marca.mjs';

export const EXTENSAO = EXTENSAO_DE_PACOTE;
const VERSAO = 1;
const MANIFESTO = 'meu3d.json';
const LIMITE = 1024 ** 3; // 1 GB descompactado

// Só estes caminhos entram: nada de "..", pastas absolutas ou arquivos fora do projeto.
const NOME = '(?!\\.+(?:/|$))[^/\\\\:*?"<>|\\x00-\\x1f]*[^/\\\\:*?"<>|\\x00-\\x1f. ]';
const PERMITIDOS = [/^jogo\.json$/, /^fases\/[\w-]+\/cena\.json$/, new RegExp(`^fases/[\\w-]+/scripts/${NOME}$`), new RegExp(`^assets/${NOME}$`)];

const arquivosDe = async (pasta) => (await readdir(pasta, { withFileTypes: true }).catch(() => [])).filter((e) => e.isFile() && !e.name.endsWith('.tmp')).map((e) => e.name);
const nomeDoJogo = (valor) => String(valor ?? '').trim().slice(0, 60) || 'Meu jogo';
export const nomeDeArquivo = (nome) => nomeDoJogo(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'meu-jogo';

async function juntar() {
	const jogo = await lerJogo();
	const arquivos = {};
	let scripts = 0;
	for (const { id } of jogo.fases) {
		arquivos[`fases/${id}/cena.json`] = await readFile(join(FASES, id, 'cena.json'));
		for (const nome of await arquivosDe(join(FASES, id, 'scripts'))) {
			arquivos[`fases/${id}/scripts/${nome}`] = await readFile(join(FASES, id, 'scripts', nome));
			scripts++;
		}
	}
	const assets = await arquivosDe(ASSETS);
	for (const nome of assets) arquivos[`assets/${nome}`] = await readFile(join(ASSETS, nome));
	const tamanho = Object.values(arquivos).reduce((soma, a) => soma + a.length, 0);
	return { jogo, arquivos, resumo: { nome: nomeDoJogo(jogo.nome), fases: jogo.fases.map((f) => f.nome), scripts, assets: assets.length, tamanho } };
}

/** O que entraria no arquivo agora. */
export const resumoDoProjeto = async () => (await juntar()).resumo;

/** Devolve { nome, bytes, ... }. "nome" troca só o nome gravado no pacote. */
export async function exportarProjeto(novoNome) {
	const { jogo, arquivos, resumo } = await juntar();
	if (novoNome !== undefined) resumo.nome = nomeDoJogo(novoNome);
	const zip = {
		[MANIFESTO]: strToU8(JSON.stringify({ formato: FORMATO, versao: VERSAO, nome: resumo.nome, criado: new Date().toISOString() }, null, '\t')),
		'jogo.json': strToU8(JSON.stringify({ ...jogo, nome: resumo.nome }, null, '\t')),
	};
	// Imagens e sons já são compactados: guardar sem recompactar é bem mais rápido.
	for (const [caminho, dados] of Object.entries(arquivos)) zip[caminho] = [dados, { level: /\.(png|jpe?g|webp|mp3|ogg)$/i.test(caminho) ? 0 : 6 }];
	return { ...resumo, bytes: zipSync(zip) };
}

function lerJson(dados, oQue) {
	try {
		return JSON.parse(strFromU8(dados));
	} catch {
		throw new Error(`O arquivo de projeto está incompleto ou corrompido (${oQue}).`);
	}
}

/** Abre e confere um pacote sem gravar nada. */
export function conferirPacote(bytes) {
	let arquivos, total = 0, grande = false;
	try {
		arquivos = unzipSync(new Uint8Array(bytes), { filter: (f) => { total += f.originalSize; grande = total > LIMITE; return !grande && !f.name.endsWith('/'); } });
	} catch {
		throw new Error('Esse arquivo não é um projeto válido.');
	}
	if (grande) throw new Error('O projeto passa de 1 GB descompactado.');
	if (!arquivos[MANIFESTO]) throw new Error('Esse arquivo não é um projeto deste editor.');
	const manifesto = lerJson(arquivos[MANIFESTO], MANIFESTO);
	if (manifesto.formato !== FORMATO) throw new Error('Esse arquivo não é um projeto deste editor.');
	if (manifesto.versao > VERSAO) throw new Error('Esse projeto foi feito numa versão mais nova do editor.');
	delete arquivos[MANIFESTO];
	const estranho = Object.keys(arquivos).find((caminho) => !PERMITIDOS.some((p) => p.test(caminho)));
	if (estranho) throw new Error('O projeto tem um arquivo que não deveria estar lá: ' + estranho);

	const jogo = lerJson(arquivos['jogo.json'] ?? new Uint8Array(), 'jogo.json');
	const ids = Array.isArray(jogo.fases) ? jogo.fases.map((f) => f?.id) : [];
	if (!ids.length || new Set(ids).size !== ids.length || !jogo.fases.every((f) => /^[\w-]+$/.test(f.id) && typeof f.nome === 'string')) throw new Error('A lista de fases do projeto é inválida.');
	let scripts = 0;
	for (const id of ids) {
		const cena = lerJson(arquivos[`fases/${id}/cena.json`] ?? new Uint8Array(), `fase ${id}`);
		if (!cena.scene) throw new Error(`A fase "${id}" está sem cena.`);
		for (const { arquivo } of Object.values(cena.scripts ?? {}).flat()) {
			if (!arquivos[`fases/${id}/${arquivo}`]) throw new Error(`Falta o script ${arquivo} da fase "${id}".`);
			scripts++;
		}
	}
	for (const chave of ['inicial', 'atual']) if (!ids.includes(jogo[chave])) jogo[chave] = ids[0];
	const assets = Object.keys(arquivos).filter((c) => c.startsWith('assets/')).length;
	return { jogo, arquivos, resumo: { nome: nomeDoJogo(manifesto.nome), criado: manifesto.criado, fases: jogo.fases.map((f) => f.nome), scripts, assets, tamanho: total } };
}
