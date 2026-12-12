// Leitura e gravação dos componentes (userData.<nome>) declarados em compartilhado/componentes.mjs.
// Roda no editor, no jogo publicado e no Node. Regras: docs/SDK.md.
import { componente } from './componentes.mjs';

const exigir = (nome) => {
	const c = componente(nome);
	if (!c) throw new Error(`Componente desconhecido: ${nome}.`);
	return c;
};

/** Padrões do componente, já com o perfil escolhido (ex.: as cores do estilo da água). */
export function padroes(nome, dados = {}) {
	const c = exigir(nome);
	if (c.tipo === 'lista') return [];
	const base = {};
	for (const [campo, def] of Object.entries(c.campos)) {
		if (def.padrao !== undefined) base[campo] = typeof def.padrao === 'object' && def.padrao !== null ? structuredClone(def.padrao) : def.padrao;
	}
	const perfil = c.perfilPor ? c.perfis?.[dados?.[c.perfilPor] ?? base[c.perfilPor]] : null;
	return { ...base, ...perfil };
}

/** Leva o dado salvo até a versão atual do componente. Não muda o original. */
function migrado(c, dados) {
	let v = dados.v ?? 1;
	let atual = dados;
	while (v < c.versao) {
		v++;
		const passo = c.migrar?.[v];
		if (!passo) throw new Error(`Falta a migração do componente ${c.nome} para a versão ${v}.`);
		atual = passo(structuredClone(atual));
	}
	return atual;
}

const COR = /^#[0-9a-f]{6}$/i;

/** Confere um valor contra a declaração do campo. Devolve a mensagem de erro, ou null. */
function erroDoCampo(def, valor, caminho) {
	if (valor === undefined) return null;
	switch (def.tipo) {
		case 'numero':
			if (typeof valor !== 'number' || !Number.isFinite(valor)) return `${caminho} precisa ser um número.`;
			if (def.inteiro && !Number.isInteger(valor)) return `${caminho} precisa ser inteiro.`;
			if (def.min !== undefined && valor < def.min) return `${caminho} vai de ${def.min}${def.max !== undefined ? ' a ' + def.max : ' para cima'}.`;
			if (def.max !== undefined && valor > def.max) return `${caminho} vai ${def.min !== undefined ? 'de ' + def.min + ' ' : ''}até ${def.max}.`;
			return null;
		case 'texto': case 'arquivo': case 'ref':
			return typeof valor === 'string' ? null : `${caminho} precisa ser um texto.`;
		case 'sim':
			return typeof valor === 'boolean' ? null : `${caminho} precisa ser true ou false.`;
		case 'cor':
			return typeof valor === 'string' && COR.test(valor) ? null : `${caminho} precisa ser uma cor como #4fb7b0.`;
		case 'opcao':
			return def.opcoes.includes(valor) ? null : `${caminho} precisa ser um destes: ${def.opcoes.join(', ')}.`;
		case 'vetor':
			if (!valor || typeof valor !== 'object') return `${caminho} precisa ser { x, y, z }.`;
			for (const eixo of ['x', 'y', 'z']) if (valor[eixo] !== undefined && typeof valor[eixo] !== 'number') return `${caminho}.${eixo} precisa ser um número.`;
			return null;
		case 'lista':
			if (!Array.isArray(valor)) return `${caminho} precisa ser uma lista.`;
			for (let i = 0; i < valor.length; i++) { const e = erroDoCampo(def.de, valor[i], `${caminho}[${i}]`); if (e) return e; }
			return null;
		case 'objeto':
			if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return `${caminho} precisa ser um objeto.`;
			return erroDosCampos(def.campos, valor, caminho + '.');
		case 'livre':
			return null;
		default:
			return `${caminho}: tipo de campo desconhecido (${def.tipo}).`;
	}
}

function erroDosCampos(campos, dados, prefixo = '') {
	for (const [campo, valor] of Object.entries(dados)) {
		if (campo === 'v' && !prefixo) continue;
		const def = campos[campo];
		if (!def) return `${prefixo}${campo} não existe. Campos: ${Object.keys(campos).join(', ')}.`;
		const erro = erroDoCampo(def, valor, prefixo + campo);
		if (erro) return erro;
	}
	return null;
}

/** Confere dados (parciais ou completos) de um componente. Devolve a mensagem de erro, ou null. */
export function validar(nome, dados) {
	const c = exigir(nome);
	if (c.tipo === 'lista') return erroDoCampo(c, dados, nome);
	if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return `${nome} precisa ser um objeto.`;
	return erroDosCampos(c.campos, dados);
}

/** Se o alvo (objeto, cena ou item da interface) tem o componente. */
export const tem = (alvo, nome) => !!alvo?.userData?.[nome];

/** Dados completos: o que está salvo + padrões, já migrado. Não muda o alvo. Sem o componente: null. */
export function ler(alvo, nome) {
	const c = exigir(nome);
	const salvo = alvo?.userData?.[nome];
	if (!salvo) return null;
	const dados = migrado(c, salvo);
	if (c.tipo === 'lista') {
		if (!Array.isArray(dados)) return [];
		const baseItem = {};
		for (const [campo, def] of Object.entries(c.de?.campos ?? {})) {
			if (def.padrao !== undefined) baseItem[campo] = typeof def.padrao === 'object' && def.padrao !== null ? structuredClone(def.padrao) : def.padrao;
		}
		return dados.map((item) => {
			const perfil = c.perfilPor ? c.perfis?.[item?.[c.perfilPor]] : null;
			return { ...baseItem, ...perfil, ...item };
		});
	}
	const { v, ...resto } = dados;
	return { ...padroes(nome, resto), ...resto };
}

/**
 * Valida e junta ao que já existe (ou cria o componente). Grava só o que foi informado: os padrões não são copiados,
 * para o arquivo ficar pequeno e um padrão melhor no futuro valer para projetos antigos.
 * Campo com valor null é tirado. Devolve os dados completos, como ler().
 */
export function gravar(alvo, nome, parcial) {
	const c = exigir(nome);
	if (c.tipo === 'lista') {
		const erro = validar(nome, parcial);
		if (erro) throw new Error(erro);
		alvo.userData[nome] = structuredClone(parcial);
		return ler(alvo, nome);
	}
	const limpo = Object.fromEntries(Object.entries(parcial ?? {}).filter(([, valor]) => valor !== null));
	const erro = validar(nome, limpo);
	if (erro) throw new Error(erro);
	const antes = alvo.userData[nome] ? migrado(c, alvo.userData[nome]) : {};
	const novo = { ...antes, ...limpo };
	for (const [campo, valor] of Object.entries(parcial ?? {})) if (valor === null) delete novo[campo];
	delete novo.v;
	alvo.userData[nome] = c.versao > 1 ? { ...novo, v: c.versao } : novo;
	return ler(alvo, nome);
}

/** Tira o componente do alvo. */
export function remover(alvo, nome) {
	exigir(nome);
	delete alvo.userData[nome];
}
