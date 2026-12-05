// Lista de fases do jogo (o arquivo do projeto, em JOGO). A ordem da lista é a ordem do jogo.
import { mkdir, rename, cp, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { PROJETO, JOGO, FASES, BACKUPS } from './config.mjs';
import { FORMATO } from '../compartilhado/marca.mjs';
import { lerSeExiste, gravar, carimbo, pastaDaFase, carregarProjeto, salvarProjeto } from './projeto.mjs';

const existe = (caminho) => stat(caminho).then(() => true, () => false);

export async function lerJogo() {
	const texto = await lerSeExiste(JOGO);
	if (texto === undefined) throw new Error('Arquivo do projeto não encontrado.');
	return JSON.parse(texto);
}
const gravarJogo = (jogo) => gravar(JOGO, JSON.stringify(jogo, null, '\t'));

/** Cria o jogo.json. Um projeto antigo, de cena única, vira a "Fase 1" (com cópia de segurança antes). */
export async function prepararJogo() {
	if ((await lerSeExiste(JOGO)) !== undefined) return;
	const cenaAntiga = join(PROJETO, 'cena.json');
	const scriptsAntigos = join(PROJETO, 'scripts');
	const destino = pastaDaFase('fase-1');
	await mkdir(destino, { recursive: true });
	if (await existe(cenaAntiga)) {
		const copia = join(BACKUPS, 'antes-das-fases-' + carimbo());
		await mkdir(copia, { recursive: true });
		await cp(cenaAntiga, join(copia, 'cena.json'));
		if (await existe(scriptsAntigos)) await cp(scriptsAntigos, join(copia, 'scripts'), { recursive: true });
		if (await existe(scriptsAntigos)) await rename(scriptsAntigos, join(destino, 'scripts'));
		await rename(cenaAntiga, join(destino, 'cena.json'));
	}
	await gravarJogo({ formato: FORMATO, versao: 1, nome: 'Meu jogo', inicial: 'fase-1', atual: 'fase-1', fases: [{ id: 'fase-1', nome: 'Fase 1', pasta: '' }] });
}

/** Aceita o id ou o nome da fase. */
export function achar(jogo, ref) {
	const porId = jogo.fases.find((f) => f.id === ref);
	if (porId) return porId;
	const iguais = jogo.fases.filter((f) => f.nome.toLowerCase() === String(ref).toLowerCase());
	if (iguais.length === 1) return iguais[0];
	if (iguais.length > 1) throw new Error(`Há várias fases chamadas "${ref}". Use o id: ${iguais.map((f) => f.id).join(', ')}`);
	throw new Error(`Fase "${ref}" não encontrada. Existem: ${jogo.fases.map((f) => f.id).join(', ')}`);
}

const texto = (valor, rotulo) => {
	const limpo = String(valor ?? '').trim().slice(0, 60);
	if (!limpo && rotulo) throw new Error(`Informe ${rotulo}.`);
	return limpo;
};

function novoId(jogo, nome) {
	const base = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'fase';
	let id = base;
	for (let n = 2; jogo.fases.some((f) => f.id === id); n++) id = `${base}-${n}`;
	return id;
}

// Fases da mesma pasta ficam juntas na lista.
function inserir(jogo, fase, antesDe) {
	let posicao = antesDe ? jogo.fases.indexOf(achar(jogo, antesDe)) : -1;
	if (posicao < 0) {
		const ultima = jogo.fases.map((f) => f.pasta).lastIndexOf(fase.pasta);
		posicao = ultima < 0 ? jogo.fases.length : ultima + 1;
	}
	jogo.fases.splice(posicao, 0, fase);
}

export async function carregarFase(ref, opcoes) {
	const jogo = await lerJogo();
	const fase = achar(jogo, ref);
	return { fase, projeto: await carregarProjeto(fase.id, opcoes) };
}

export const OPERACOES = {
	async abrir({ fase: ref }) {
		const dados = await carregarFase(ref);
		if (!dados.projeto) throw new Error('Essa fase está sem o arquivo cena.json.');
		const jogo = await lerJogo();
		jogo.atual = dados.fase.id;
		await gravarJogo(jogo);
		return dados;
	},

	/** copiarDe: duplica outra fase; senão grava o projeto enviado pelo editor. */
	async criar({ nome, pasta, copiarDe, projeto }) {
		const jogo = await lerJogo();
		const origem = copiarDe ? achar(jogo, copiarDe) : null;
		const fase = { id: '', nome: texto(nome, 'o nome da fase'), pasta: texto(pasta ?? origem?.pasta) };
		fase.id = novoId(jogo, fase.nome);
		// Uma pasta deixada para trás com o mesmo id não é reaproveitada.
		while (await existe(pastaDaFase(fase.id))) fase.id += '-nova';
		if (origem) await cp(pastaDaFase(origem.id), pastaDaFase(fase.id), { recursive: true });
		else if (projeto) await salvarProjeto(fase.id, projeto);
		else throw new Error('Fase sem conteúdo.');
		inserir(jogo, fase);
		await gravarJogo(jogo);
		return { fase };
	},

	async organizar({ fase: ref, nome, pasta, antesDe, inicial }) {
		const jogo = await lerJogo();
		const fase = achar(jogo, ref);
		if (nome !== undefined) fase.nome = texto(nome, 'o nome da fase');
		if (pasta !== undefined || antesDe !== undefined) {
			const alvo = antesDe ? achar(jogo, antesDe) : null;
			if (alvo !== fase) {
				fase.pasta = pasta !== undefined ? texto(pasta) : alvo.pasta;
				jogo.fases.splice(jogo.fases.indexOf(fase), 1);
				inserir(jogo, fase, alvo?.id);
			}
		}
		if (inicial) jogo.inicial = fase.id;
		await gravarJogo(jogo);
		return { fase };
	},

	/** Nunca apaga: a pasta da fase vai para os backups. */
	async remover({ fase: ref }) {
		const jogo = await lerJogo();
		const fase = achar(jogo, ref);
		if (jogo.fases.length === 1) throw new Error('O jogo precisa de pelo menos uma fase.');
		if (jogo.atual === fase.id) throw new Error('Abra outra fase antes de excluir esta.');
		const destino = join(BACKUPS, 'fases-removidas', `${carimbo()}-${fase.id}`);
		await mkdir(join(BACKUPS, 'fases-removidas'), { recursive: true });
		if (await existe(pastaDaFase(fase.id))) await rename(pastaDaFase(fase.id), destino);
		jogo.fases.splice(jogo.fases.indexOf(fase), 1);
		if (jogo.inicial === fase.id) jogo.inicial = jogo.fases[0].id;
		await gravarJogo(jogo);
		return { removida: fase.nome, copiaEm: destino };
	},
};
