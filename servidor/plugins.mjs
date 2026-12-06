// Plugins do editor: pastas em plugins/<id>/ com um plugin.json e um arquivo JavaScript.
// Quem liga e desliga é o usuário, pelo painel Plugins (só o editor pode: a IA e a linha de comando não chegam aqui).
import { readdir, readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, resolve, sep, extname } from 'node:path';
import { RAIZ, CASA } from './config.mjs';

export const VERSAO_DA_API = 1;
export const PASTA_DE_PLUGINS = join(CASA, 'plugins'); // onde o usuário coloca os dele
const PASTAS = [...new Set([PASTA_DE_PLUGINS, join(RAIZ, 'plugins')])]; // o segundo traz os que vêm com a engine (iguais, em instalação normal)
const ESTADO = join(CASA, 'plugins.json'); // { ativos: [id, ...] }
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

async function lerEstado() {
	try { return { ativos: [], ...JSON.parse(await readFile(ESTADO, 'utf8')) }; } catch { return { ativos: [] }; }
}

function texto(valor, limite) { return typeof valor === 'string' ? valor.trim().slice(0, limite) : ''; }

/** Confere o plugin.json; devolve o que o painel mostra e, se algo estiver errado, o motivo em "erro". */
function ler(id, manifesto) {
	const info = { id, nome: texto(manifesto.nome, 60) || id, versao: texto(manifesto.versao, 20), descricao: texto(manifesto.descricao, 240), autor: texto(manifesto.autor, 60), principal: texto(manifesto.principal, 100) || 'plugin.js' };
	if (manifesto.api !== VERSAO_DA_API) info.erro = `Feito para a API ${manifesto.api ?? '?'}; este editor usa a ${VERSAO_DA_API}.`;
	else if (!/^[\w.-]+(\/[\w.-]+)*\.m?js$/.test(info.principal) || info.principal.includes('..')) info.erro = 'O campo "principal" do plugin.json precisa ser um arquivo .js dentro da pasta.';
	return info;
}

export async function listarPlugins() {
	const { ativos } = await lerEstado();
	const lista = [], vistos = new Set();
	for (const pasta of PASTAS) {
		for (const dirent of await readdir(pasta, { withFileTypes: true }).catch(() => [])) {
			const id = dirent.name;
			if (!dirent.isDirectory() || vistos.has(id)) continue;
			vistos.add(id);
			let info;
			if (!ID.test(id)) info = { id, nome: id, erro: 'O nome da pasta deve ter só letras minúsculas, números e hífen.' };
			else {
				try { info = ler(id, JSON.parse(await readFile(join(pasta, id, 'plugin.json'), 'utf8'))); } catch { info = { id, nome: id, erro: 'Falta o plugin.json (ou ele não é um JSON válido).' }; }
			}
			lista.push({ ...info, ativo: !info.erro && ativos.includes(id) });
		}
	}
	return lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export async function ativarPlugin(id, ativo) {
	const lista = await listarPlugins();
	const plugin = lista.find((p) => p.id === id);
	if (!plugin) throw new Error('Plugin não encontrado: ' + id);
	if (ativo && plugin.erro) throw new Error(plugin.erro);
	const { ativos } = await lerEstado();
	const novos = ativo ? [...new Set([...ativos, id])] : ativos.filter((a) => a !== id);
	await writeFile(ESTADO, JSON.stringify({ ativos: novos }, null, '\t'));
	return { id, ativo: !!ativo };
}

/** Cria a pasta dos plugins do usuário, se ainda não existe, e devolve o caminho. */
export async function pastaDoUsuario() {
	await mkdir(PASTA_DE_PLUGINS, { recursive: true });
	return PASTA_DE_PLUGINS;
}

const TIPOS_SERVIDOS = new Set(['.js', '.mjs', '.json', '.css', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.txt', '.md']);

/** Caminho no disco de /plugins/<id>/<arquivo>, só dentro da pasta do plugin, e só de plugin ligado. */
export async function arquivoDoPlugin(relativo) {
	const [id, ...resto] = relativo.split('/');
	if (!ID.test(id) || !resto.length || !TIPOS_SERVIDOS.has(extname(relativo).toLowerCase())) return null;
	if (!(await lerEstado()).ativos.includes(id)) return null;
	for (const pasta of PASTAS) {
		const base = join(pasta, id);
		const alvo = resolve(base, ...resto);
		if (!alvo.startsWith(base + sep)) return null;
		if ((await stat(alvo).catch(() => null))?.isFile()) return alvo;
	}
	return null;
}
