// O formato dos campos de cada ação, igual para o MCP, a linha de comando, o lote e a verificação.
import { z } from 'zod';
import { ACOES, DICAS } from '../compartilhado/acoes.mjs';

z.config(z.locales.pt()); // mensagens de campo inválido em português

const campos = (acao) => acao.params?.(z) ?? {};

/** Confere os argumentos antes de enviar: campo errado vira uma mensagem que diz o que é aceito. */
export function validar(nome, args = {}) {
	const acao = ACOES.find((a) => a.nome === nome);
	if (!acao) throw new Error(`Ação desconhecida: ${nome}.`);
	const esperados = campos(acao);
	const r = z.object(esperados).strict().safeParse(args ?? {});
	if (r.success) return r.data;
	const problemas = r.error.issues.map((p) => {
		if (p.code === 'unrecognized_keys') return `campo desconhecido: ${p.keys.join(', ')}`;
		return `${p.path.join('.') || 'argumentos'}: ${p.message}`;
	});
	throw new Error(`${nome}: ${problemas.join('; ')}. Campos aceitos: ${Object.keys(esperados).join(', ') || 'nenhum'}.`);
}

const SEM_LIMITE = Number.MAX_SAFE_INTEGER;

/** Tira o que só gasta tokens e acrescenta as dicas dos campos que não se explicam sozinhos. */
function limpar(no, nomeDaAcao) {
	if (Array.isArray(no)) return no.forEach((n) => limpar(n, nomeDaAcao));
	if (!no || typeof no !== 'object') return;
	delete no.$schema;
	if (no.additionalProperties === false) delete no.additionalProperties;
	// Ruído que não ensina nada à IA: mapas livres e o tipo de quem já lista os valores.
	if (no.additionalProperties && !Object.keys(no.additionalProperties).length) { delete no.additionalProperties; delete no.propertyNames; }
	if (no.enum && no.type === 'string') delete no.type;
	if (no.maximum === SEM_LIMITE) delete no.maximum;
	if (no.minimum === -SEM_LIMITE) delete no.minimum;
	for (const [campo, esquema] of Object.entries(no.properties ?? {})) {
		const dica = DICAS[`${nomeDaAcao}.${campo}`] ?? DICAS[campo];
		if (dica && !esquema.description) esquema.description = dica;
	}
	for (const filho of Object.values(no)) limpar(filho, nomeDaAcao);
}

export function esquemaDe(acao) {
	const esquema = z.toJSONSchema(z.object(campos(acao)), { io: 'input', unrepresentable: 'any' });
	limpar(esquema, acao.nome);
	return esquema;
}

/** A lista de ferramentas como o MCP a entrega. */
export const ferramentas = () => ACOES.map((a) => ({
	name: a.nome,
	description: a.descricao,
	inputSchema: esquemaDe(a),
	annotations: { readOnlyHint: !!a.leitura && !a.grava, destructiveHint: !!a.apaga, openWorldHint: false },
}));
