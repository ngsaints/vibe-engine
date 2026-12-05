// Os projetos (um jogo cada): listar, abrir, criar, importar, renomear e excluir.
// Cada um mora em projetos/<pasta>/ e é descrito pelo arquivo <pasta> + EXTENSAO_DE_PROJETO (lista de fases).
import { readdir, readFile, writeFile, mkdir, rm, cp, rename, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { RAIZ, CASA, PROJETOS, EDITOR, EXTENSAO_DE_PROJETO, ASSETS, PROJETO, usarPasta } from './config.mjs';
import { gravar, carimbo, salvarProjeto, esquecerSincronia, reobservarScripts, lerSeExiste } from './projeto.mjs';
import { conferirPacote } from './pacote.mjs';
import { FORMATO, EXTENSOES_ANTIGAS_DE_PROJETO } from '../compartilhado/marca.mjs';
import { prepararJogo } from './fases.mjs';
import { migrarModelos } from './assets.mjs';

const LIXEIRA = '.lixeira';

const existe = (caminho) => stat(caminho).then(() => true, () => false);
const modificadoEm = (caminho) => stat(caminho).then((s) => s.mtimeMs, () => 0);
const nomeValido = (valor) => {
	const nome = String(valor ?? '').trim().slice(0, 60);
	if (!nome) throw new Error('Informe o nome do projeto.');
	return nome;
};
const apelido = (nome) => nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'projeto';
const descrever = (nome, jogo) => ({ formato: FORMATO, versao: 1, ...jogo, nome });

// ---------- o que vale para o editor todo ----------

export async function lerEditor() {
	const texto = await lerSeExiste(EDITOR);
	return texto === undefined ? {} : JSON.parse(texto);
}
export const gravarEditor = async (mudancas) => gravar(EDITOR, JSON.stringify({ ...(await lerEditor()), ...mudancas }, null, '\t'));

// ---------- no disco ----------

const arquivoDoProjeto = async (pasta) => (await readdir(pasta).catch(() => [])).find((n) => n.endsWith(EXTENSAO_DE_PROJETO));
const pastas = async () => (await readdir(PROJETOS, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name);

async function pastaNova(nome) {
	const base = apelido(nome);
	let id = base;
	for (let n = 2; await existe(join(PROJETOS, id)); n++) id = `${base}-${n}`;
	return id;
}

/** Projetos de versões anteriores: a pasta única "projeto" e o arquivo "jogo.json". Nada é apagado. */
async function migrar() {
	const unica = join(CASA, 'projeto');
	if ((await existe(join(unica, 'jogo.json'))) || (await existe(join(unica, 'cena.json')))) {
		const jogo = JSON.parse((await lerSeExiste(join(unica, 'jogo.json'))) ?? '{}');
		const id = await pastaNova(jogo.nome ?? 'Meu jogo');
		await rename(unica, join(PROJETOS, id)).catch(() => cp(unica, join(PROJETOS, id), { recursive: true })); // pasta em uso: copia
		const ajustes = await lerSeExiste(join(PROJETOS, id, 'ajustes.json'));
		await gravarEditor({ aberto: id, ...(ajustes === undefined ? {} : { ia: JSON.parse(ajustes).ia !== false }) });
		console.log(`O projeto foi para ${join(PROJETOS, id)}`);
	}
	for (const id of await pastas()) {
		const pasta = join(PROJETOS, id);
		for (const antiga of EXTENSOES_ANTIGAS_DE_PROJETO) {
			const velho = (await readdir(pasta)).find((n) => n.endsWith(antiga));
			if (velho && !(await arquivoDoProjeto(pasta))) await rename(join(pasta, velho), join(pasta, id + EXTENSAO_DE_PROJETO));
		}
		if ((await arquivoDoProjeto(pasta)) || !(await existe(join(pasta, 'jogo.json')))) continue;
		const { geracao, ...jogo } = JSON.parse(await readFile(join(pasta, 'jogo.json'), 'utf8'));
		await mkdir(join(pasta, 'backups'), { recursive: true });
		await cp(join(pasta, 'jogo.json'), join(pasta, 'backups', `jogo-${carimbo()}.json`));
		await gravar(join(pasta, id + EXTENSAO_DE_PROJETO), JSON.stringify(descrever(jogo.nome ?? 'Meu jogo', jogo), null, '\t'));
		await rm(join(pasta, 'jogo.json'));
	}
}

/** Liga os caminhos do servidor à pasta do projeto e deixa tudo pronto para uso. */
async function ligar(id) {
	const pasta = join(PROJETOS, id);
	usarPasta(pasta, (await arquivoDoProjeto(pasta)) ?? id + EXTENSAO_DE_PROJETO);
	esquecerSincronia();
	await prepararJogo();
	await migrarModelos();
	await mkdir(ASSETS, { recursive: true });
	await reobservarScripts();
}

/** Ao ligar o servidor: migra o que for antigo e abre o último projeto usado. */
export async function prepararProjetos() {
	await mkdir(PROJETOS, { recursive: true });
	await migrar();
	const lista = await pastas();
	const { aberto } = await lerEditor();
	let id = lista.includes(aberto) ? aberto : lista[0];
	if (!id) {
		// Instalação nova: nasce com uma cópia do jogo de demonstração, para a pessoa mexer à vontade.
		id = 'primeiro-jogo';
		const demonstracao = join(RAIZ, 'exemplos', id);
		if (await existe(demonstracao)) await cp(demonstracao, join(PROJETOS, id), { recursive: true });
		else {
			// sem a pasta de exemplos, o editor monta um exemplo simples ao abrir
			await mkdir(join(PROJETOS, id), { recursive: true });
			const jogo = descrever('Primeiro jogo', { inicial: 'fase-1', atual: 'fase-1', exemplo: true, fases: [{ id: 'fase-1', nome: 'Vale', pasta: '' }] });
			await gravar(join(PROJETOS, id, id + EXTENSAO_DE_PROJETO), JSON.stringify(jogo, null, '\t'));
		}
	}
	await ligar(id);
	await gravarEditor({ aberto: id });
}

export const idAberto = async () => (await lerEditor()).aberto;

export async function listarProjetos() {
	const aberto = await idAberto();
	const lista = [];
	for (const id of await pastas()) {
		const pasta = join(PROJETOS, id);
		const arquivo = await arquivoDoProjeto(pasta);
		if (!arquivo) continue;
		const jogo = JSON.parse(await readFile(join(pasta, arquivo), 'utf8'));
		const datas = await Promise.all([join(pasta, arquivo), ...jogo.fases.map((f) => join(pasta, 'fases', f.id, 'cena.json'))].map(modificadoEm));
		lista.push({ id, nome: jogo.nome ?? id, fases: jogo.fases.length, modificado: new Date(Math.max(...datas)).toISOString(), arquivo: join(pasta, arquivo), aberto: id === aberto });
	}
	return lista.sort((a, b) => b.modificado.localeCompare(a.modificado));
}

/** Aceita a pasta (id) ou o nome. */
async function achar(ref) {
	const lista = await listarProjetos();
	const porId = lista.find((p) => p.id === ref);
	if (porId) return porId;
	const iguais = lista.filter((p) => p.nome.toLowerCase() === String(ref).toLowerCase());
	if (iguais.length === 1) return iguais[0];
	if (iguais.length > 1) throw new Error(`Há vários projetos chamados "${ref}". Use o id: ${iguais.map((p) => p.id).join(', ')}`);
	throw new Error(`Projeto "${ref}" não encontrado. Existem: ${lista.map((p) => p.id).join(', ')}`);
}

const resumo = (p) => ({ id: p.id, nome: p.nome });

export async function abrirProjeto(ref) {
	const alvo = await achar(ref);
	await ligar(alvo.id);
	await gravarEditor({ aberto: alvo.id });
	return resumo(alvo);
}

/** Cria a pasta, deixa "preencher" escrever o conteúdo e abre. Se algo falhar, volta ao projeto anterior. */
async function montar(nome, preencher) {
	const anterior = await idAberto();
	const id = await pastaNova(nome);
	const pasta = join(PROJETOS, id);
	try {
		await mkdir(pasta, { recursive: true });
		await preencher(pasta, id + EXTENSAO_DE_PROJETO);
		await ligar(id);
	} catch (e) {
		await ligar(anterior);
		await rm(pasta, { recursive: true, force: true }); // só o que esta tentativa criou
		throw e;
	}
	await gravarEditor({ aberto: id });
	return { id, nome };
}

/** projeto: cena inicial montada pelo editor. copiarArquivos: leva o Conteúdo do projeto aberto. */
export async function criarProjeto({ nome: pedido, projeto, copiarArquivos }) {
	const nome = nomeValido(pedido);
	if (!projeto?.scene) throw new Error('Projeto novo sem cena.');
	const assetsDeAntes = ASSETS;
	return montar(nome, async (pasta, arquivo) => {
		if (copiarArquivos && (await existe(assetsDeAntes))) await cp(assetsDeAntes, join(pasta, 'assets'), { recursive: true });
		const jogo = descrever(nome, { inicial: 'fase-1', atual: 'fase-1', fases: [{ id: 'fase-1', nome: 'Fase 1', pasta: '' }] });
		await gravar(join(pasta, arquivo), JSON.stringify(jogo, null, '\t'));
		usarPasta(pasta, arquivo);
		esquecerSincronia();
		await salvarProjeto('fase-1', projeto);
	});
}

/** Um .meu3d vira sempre um projeto novo: nada do que existe é alterado. */
export async function importarProjeto(bytes) {
	const { jogo, arquivos, resumo: dados } = conferirPacote(bytes);
	const { geracao, ...limpo } = jogo;
	const criado = await montar(dados.nome, async (pasta, arquivo) => {
		for (const [caminho, conteudo] of Object.entries(arquivos)) {
			if (caminho === 'jogo.json') continue;
			await mkdir(dirname(join(pasta, caminho)), { recursive: true });
			await writeFile(join(pasta, caminho), conteudo);
		}
		await gravar(join(pasta, arquivo), JSON.stringify(descrever(dados.nome, limpo), null, '\t'));
	});
	return { ...criado, fases: dados.fases, scripts: dados.scripts, assets: dados.assets };
}

export async function renomearProjeto(ref, novo) {
	const alvo = await achar(ref);
	const jogo = JSON.parse(await readFile(alvo.arquivo, 'utf8'));
	jogo.nome = nomeValido(novo);
	await gravar(alvo.arquivo, JSON.stringify(jogo, null, '\t'));
	return { id: alvo.id, nome: jogo.nome };
}

/** Nunca apaga: a pasta vai para projetos/.lixeira. */
export async function excluirProjeto(ref) {
	const alvo = await achar(ref);
	if (alvo.aberto) throw new Error('Abra outro projeto antes de excluir este.');
	const destino = join(PROJETOS, LIXEIRA, `${carimbo()}-${alvo.id}`);
	await mkdir(dirname(destino), { recursive: true });
	await rename(join(PROJETOS, alvo.id), destino);
	return { excluido: alvo.nome, copiaEm: destino, aberto: PROJETO };
}
