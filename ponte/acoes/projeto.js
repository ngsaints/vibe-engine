// Ações do grupo "projeto" que dependem do editor (as demais ficam em servidor/ia.mjs). A interface usa a mesma função.
import { estado, chamar } from '../comum.js';
import { projetoNovo } from './fases.js';
import { salvarAgora } from '../ponte.js';

/** Troca de projeto sem deixar a cena do anterior ser salva no novo. O editor recarrega em seguida. */
export async function trocarDeProjeto(pedido) {
	if (!(await salvarAgora())) throw new Error('A fase aberta não pôde ser salva, então nada foi feito.');
	estado.ativo = false;
	try {
		return await pedido();
	} catch (e) {
		estado.ativo = true;
		throw e;
	}
}

export function criarProjeto({ nome, base = 'basica', copiarArquivos = false }) {
	if (estado.jogando) throw new Error('Pare o jogo antes de criar um projeto.');
	return trocarDeProjeto(() => chamar('/api/projetos', { op: 'criar', nome, projeto: projetoNovo(base), copiarArquivos }));
}

export default {
	async criar_projeto(opcoes) {
		const { id, nome } = await criarProjeto(opcoes);
		return { id, nome, aviso: 'Projeto criado e aberto; o editor está recarregando.' };
	},
};
