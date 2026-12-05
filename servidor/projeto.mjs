// Salvamento e leitura de uma fase em pasta (cena.json + scripts/*.js + backups).
import { readFile, writeFile, mkdir, rename, readdir, rm, copyFile } from 'node:fs/promises';
import { watch } from 'node:fs';
import { join, resolve, sep, dirname } from 'node:path';
import { FASES, BACKUPS } from './config.mjs';

const conhecidos = new Map(); // "fase/arquivo" -> último conteúdo sincronizado com o editor
const indices = new Map(); // fase -> Map(arquivo -> { uuid, nome })
let fila = Promise.resolve();

export const emFila = (tarefa) => (fila = fila.then(tarefa, tarefa));
export const lerSeExiste = (arquivo) => readFile(arquivo, 'utf8').catch((e) => { if (e.code === 'ENOENT') return undefined; throw e; });
const limpar = (texto) => String(texto || 'sem-nome').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').slice(0, 40) || 'sem-nome';
export const carimbo = () => new Date().toISOString().replace(/[:.]/g, '-');

export async function gravar(arquivo, conteudo) {
	await mkdir(dirname(arquivo), { recursive: true });
	await writeFile(arquivo + '.tmp', conteudo);
	await rename(arquivo + '.tmp', arquivo);
}

export const pastaDaFase = (fase) => join(FASES, fase);

/** Depois de trocar o projeto inteiro, o que se sabia dos arquivos antigos não vale mais. */
export const esquecerSincronia = () => { conhecidos.clear(); indices.clear(); ultimoBackup.clear(); };

const ultimoBackup = new Map();
async function backupCena(fase, arquivo) {
	if (Date.now() - (ultimoBackup.get(fase) ?? 0) < 60_000 || (await lerSeExiste(arquivo)) === undefined) return;
	ultimoBackup.set(fase, Date.now());
	await mkdir(BACKUPS, { recursive: true });
	const prefixo = `cena-${fase}-`;
	await copyFile(arquivo, join(BACKUPS, `${prefixo}${carimbo()}.json`));
	const antigos = (await readdir(BACKUPS)).filter((n) => n.startsWith(prefixo)).sort();
	for (const nome of antigos.slice(0, -20)) await rm(join(BACKUPS, nome));
}

function caminhoScript(fase, relativo) {
	const alvo = resolve(pastaDaFase(fase), relativo);
	if (!alvo.startsWith(join(pastaDaFase(fase), 'scripts') + sep)) throw new Error('Caminho de script inválido: ' + relativo);
	return alvo;
}

/** registrar: false para só ler (o jogo trocando de fase), sem mexer na sincronização com o editor. */
export async function carregarProjeto(fase, { registrar = true } = {}) {
	const texto = await lerSeExiste(join(pastaDaFase(fase), 'cena.json'));
	if (texto === undefined) return null;
	const projeto = JSON.parse(texto);
	const indice = new Map();
	for (const [uuid, lista] of Object.entries(projeto.scripts ?? {})) {
		projeto.scripts[uuid] = await Promise.all(lista.map(async ({ name, arquivo }) => {
			const source = await lerSeExiste(caminhoScript(fase, arquivo));
			if (source === undefined) throw new Error('Script não encontrado: ' + arquivo);
			if (registrar) conhecidos.set(`${fase}/${arquivo}`, source);
			indice.set(arquivo, { uuid, nome: name });
			return { name, source };
		}));
	}
	if (registrar) indices.set(fase, indice);
	return projeto;
}

function nomesDosObjetos(no, mapa = new Map()) {
	if (!no) return mapa;
	mapa.set(no.uuid, no.name || no.type);
	for (const filho of no.children ?? []) nomesDosObjetos(filho, mapa);
	return mapa;
}

/** avisarEditor é chamado quando um script mudou no disco e o editor não o tinha alterado. */
export async function salvarProjeto(fase, projeto, avisarEditor = () => false) {
	delete projeto.history;
	const pasta = pastaDaFase(fase);
	const nomes = nomesDosObjetos(projeto.scene?.object);
	const anterior = indices.get(fase) ?? new Map();
	const novo = new Map();
	const scripts = {};
	for (const [uuid, lista] of Object.entries(projeto.scripts ?? {})) {
		scripts[uuid] = [];
		for (const { name, source } of lista) {
			const base = `scripts/${limpar(nomes.get(uuid))}__${uuid.slice(0, 8)}__${limpar(name)}`;
			let arquivo = [...anterior].find(([a, i]) => i.uuid === uuid && i.nome === name && !novo.has(a))?.[0] ?? base + '.js';
			for (let n = 2; novo.has(arquivo); n++) arquivo = `${base}_${n}.js`;
			const alvo = caminhoScript(fase, arquivo);
			const chave = `${fase}/${arquivo}`;
			const noDisco = await lerSeExiste(alvo);
			const conhecido = conhecidos.get(chave);
			if (noDisco !== undefined && noDisco !== conhecido && source === conhecido) {
				avisarEditor({ fase, uuid, nome: name, codigo: noDisco }); // o arquivo vence
				conhecidos.set(chave, noDisco);
			} else if (noDisco !== source) {
				if (noDisco !== undefined) await gravar(join(BACKUPS, 'scripts', `${carimbo()}__${fase}__${arquivo.slice(8)}`), noDisco);
				conhecidos.set(chave, source);
				await gravar(alvo, source);
			} else {
				conhecidos.set(chave, source);
			}
			novo.set(arquivo, { uuid, nome: name });
			scripts[uuid].push({ name, arquivo });
		}
	}
	// Scripts removidos no editor vão para backups; arquivos criados por fora são preservados.
	for (const arquivo of anterior.keys()) {
		if (novo.has(arquivo)) continue;
		const alvo = caminhoScript(fase, arquivo);
		if ((await lerSeExiste(alvo)) !== undefined) {
			await mkdir(join(BACKUPS, 'scripts'), { recursive: true });
			await rename(alvo, join(BACKUPS, 'scripts', `${carimbo()}__${fase}__removido__${arquivo.slice(8)}`));
		}
		conhecidos.delete(`${fase}/${arquivo}`);
	}
	indices.set(fase, novo);
	const cena = join(pasta, 'cena.json');
	await backupCena(fase, cena);
	await gravar(cena, JSON.stringify({ ...projeto, scripts }, null, '\t'));
}

let vigia, avisador;

/** Edições feitas direto nos arquivos de script (por você ou por outra IA) chegam ao editor. */
export async function observarScripts(avisarEditor) {
	avisador = avisarEditor;
	await reobservarScripts();
}

/** Passa a vigiar a pasta do projeto aberto (também depois de trocar de projeto). */
export async function reobservarScripts() {
	vigia?.close();
	vigia = undefined;
	if (!avisador) return;
	const avisarEditor = avisador;
	await mkdir(FASES, { recursive: true });
	const esperas = new Map();
	vigia = watch(FASES, { recursive: true }, (_tipo, caminho) => {
		const [fase, pasta, nome] = String(caminho ?? '').split(/[\\/]/);
		if (pasta !== 'scripts' || !nome?.endsWith('.js')) return;
		clearTimeout(esperas.get(caminho));
		esperas.set(caminho, setTimeout(() => emFila(async () => {
			const arquivo = 'scripts/' + nome;
			const dono = indices.get(fase)?.get(arquivo);
			if (!dono) return;
			const codigo = await lerSeExiste(caminhoScript(fase, arquivo));
			const chave = `${fase}/${arquivo}`;
			if (codigo === undefined || codigo === conhecidos.get(chave)) return;
			if (await avisarEditor({ fase, uuid: dono.uuid, nome: dono.nome, codigo })) conhecidos.set(chave, codigo);
		}).catch((e) => console.error(e.message)), 300));
	});
}
