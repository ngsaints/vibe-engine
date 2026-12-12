// Ações do grupo "animacao" (registro: compartilhado/acoes.mjs). A janela de animação usa as mesmas funções.
import * as THREE from 'three';
import { Command } from '../../editor/js/Command.js';
import { estado, achar, executar } from '../comum.js';
import { ESTADOS, adivinhar } from '../runtime/animacoes.js';
import { partesDe, temEsqueleto, noDe, lerNome, ler, aplicado, novoClipe, comAjustes, alterarTrilha, PROPRIEDADES } from '../runtime/clipes.js';
import { validar } from '../../compartilhado/sdk.mjs';

/** Quando um clipe toca sozinho, do jeito que aparece para quem usa. */
export const QUANDO = { sempre: 'Sempre (parado)', andando: 'Andando', correndo: 'Correndo', pulando: 'Pulando', script: 'Só por script' };
const estadoDe = (quando) => (quando === 'sempre' ? 'parado' : quando);

export function quandoToca(objeto, nome) {
	const mapa = objeto.userData.animacao ?? {};
	const achado = ESTADOS.find((e) => mapa[e] === nome);
	return achado ? (achado === 'parado' ? 'sempre' : achado) : 'script';
}

/** Troca os clipes e o mapa de estados de um objeto, num passo que se desfaz. */
class AnimacaoCommand extends Command {
	constructor(editor, objeto, animacoes, userData) {
		super(editor);
		this.type = 'AnimacaoCommand';
		this.object = objeto;
		this.antes = { animacoes: objeto.animations, userData: objeto.userData };
		this.depois = { animacoes, userData };
	}
	aplicar({ animacoes, userData }) {
		this.object.animations = animacoes;
		this.object.userData = userData;
		this.editor.signals.objectChanged.dispatch(this.object);
	}
	execute() { this.aplicar(this.depois); }
	undo() { this.aplicar(this.antes); }
}

function mapaDe(objeto, lista) {
	return { ...(objeto.userData.animacao ?? adivinhar(lista.map((c) => c.name))) };
}

/**
 * Guarda um clipe no objeto. antes: nome que ele tinha (para renomear); quando: em que situação toca sozinho.
 * extras: outros comandos do mesmo passo.
 */
export function salvarClipe(objeto, clipe, { antes = clipe.name, quando, daIA = false, extras = [] } = {}) {
	if (clipe.name !== antes && objeto.animations.some((c) => c.name === clipe.name)) throw new Error(`Já existe uma animação "${clipe.name}".`);
	const i = objeto.animations.findIndex((c) => c.name === antes);
	const lista = [...objeto.animations];
	if (i >= 0) lista[i] = clipe;
	else lista.push(clipe);
	const mapa = mapaDe(objeto, objeto.animations);
	for (const chave of [...ESTADOS, 'tocar']) if (mapa[chave] === antes) mapa[chave] = clipe.name;
	if (quando !== undefined) {
		if (!QUANDO[quando]) throw new Error(`quando: use ${Object.keys(QUANDO).join(', ')}.`);
		for (const chave of ESTADOS) if (mapa[chave] === clipe.name) delete mapa[chave];
		if (quando !== 'script') mapa[estadoDe(quando)] = clipe.name;
	}
	const erro = validar('animacao', mapa);
	if (erro) throw new Error(erro);
	executar([...extras, new AnimacaoCommand(estado.editor, objeto, lista, { ...objeto.userData, animacao: mapa })], `animação ${clipe.name}`, daIA);
}

export function removerClipe(objeto, nome, daIA = false) {
	if (!objeto.animations.some((c) => c.name === nome)) throw new Error(`"${objeto.name}" não tem a animação "${nome}".`);
	const lista = objeto.animations.filter((c) => c.name !== nome);
	const userData = { ...objeto.userData, animacao: mapaDe(objeto, objeto.animations) };
	for (const chave of [...ESTADOS, 'tocar']) if (userData.animacao[chave] === nome) delete userData.animacao[chave];
	if (!lista.length) delete userData.animacao;
	else {
		const erro = validar('animacao', userData.animacao);
		if (erro) throw new Error(erro);
	}
	executar([new AnimacaoCommand(estado.editor, objeto, lista, userData)], `excluir a animação ${nome}`, daIA);
}

/** Nome para as trilhas de uma parte. Peça sem nome próprio ganha um, para a animação sobreviver a uma cópia. */
export function alvoDe(objeto, no) {
	if (no === objeto) return '';
	const parte = partesDe(objeto).find((p) => p.no === no);
	if (!parte) throw new Error('Essa parte não pertence ao objeto.');
	if (parte.alvo !== no.uuid || no.isBone) return parte.alvo;
	const usados = new Set();
	objeto.traverse((o) => usados.add(o.name));
	const base = THREE.PropertyBinding.sanitizeNodeName(no.name || 'parte') || 'parte';
	let n = 1;
	while (usados.has(`${base}_${n}`)) n++;
	no.name = `${base}_${n}`;
	estado.editor.signals.objectChanged.dispatch(no);
	estado.editor.signals.sceneGraphChanged.dispatch();
	return no.name;
}

// ---------- a IA ----------

const GRAUS = THREE.MathUtils.degToRad;

function resumo(objeto) {
	const partes = partesDe(objeto);
	const outras = partes.slice(1);
	const r = {
		objeto: objeto.name,
		tipo: objeto.isSprite ? 'sprite' : temEsqueleto(objeto) ? 'com esqueleto' : outras.length ? 'em peças' : 'uma peça só (sem ossos: anima o objeto inteiro)',
		animacoes: objeto.animations.map((c) => ({ nome: c.name, duracao: Math.round(c.duration * 100) / 100, quando: quandoToca(objeto, c.name), partes: [...new Set(c.tracks.map((t) => noDe(objeto, lerNome(t).alvo)?.name ?? lerNome(t).alvo))].slice(0, 12) })),
	};
	if (outras.length) {
		const interessantes = temEsqueleto(objeto) ? outras.filter((p) => p.tipo === 'osso') : outras;
		r.partes = interessantes.slice(0, 80).map((p) => `${'.'.repeat(Math.min(p.nivel - 1, 6))}${p.no.name || p.alvo}`);
		if (interessantes.length > 80) r.maisPartes = interessantes.length - 80;
	}
	if (objeto.userData.sprite) r.quadros = objeto.userData.sprite;
	return r;
}

function acharParte(objeto, ref) {
	if (!ref || ref === objeto.name) return objeto;
	const partes = partesDe(objeto).slice(1);
	const achada = partes.find((p) => p.no.name === ref || p.alvo === ref) ?? partes.find((p) => p.no.name?.toLowerCase().endsWith(String(ref).toLowerCase()));
	if (!achada) throw new Error(`"${objeto.name}" não tem a parte "${ref}". Partes: ${partes.slice(0, 40).map((p) => p.no.name || p.alvo).join(', ') || 'nenhuma (anime o objeto inteiro, sem parte)'}`);
	return achada.no;
}

const vetor = (v, campo) => {
	if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) throw new Error(`${campo}: use [x, y, z].`);
	return v;
};

/** Giros grandes ganham quadros no meio: entre dois quaternions o caminho é sempre o mais curto. */
function semAtalho(chaves) {
	const saida = [];
	chaves.forEach((c, i) => {
		const antes = chaves[i - 1];
		if (antes) {
			const passos = Math.ceil(Math.max(...c.v.map((v, n) => Math.abs(v - antes.v[n]))) / 90);
			for (let p = 1; p < passos; p++) saida.push({ t: antes.t + ((c.t - antes.t) * p) / passos, v: antes.v.map((v, n) => v + ((c.v[n] - v) * p) / passos) });
		}
		saida.push(c);
	});
	return saida;
}

const CAMPOS = { posicao: 'position', rotacao: 'quaternion', escala: 'scale' };

/** chaves da IA: { parte, t, posicao, rotacao (graus), escala }, sempre em relação à pose atual. */
function clipeComChaves(objeto, clipe, chaves) {
	const trilhas = new Map(); // "parte|campo" -> { no, campo, chaves }
	for (const { parte, t, ...valores } of chaves) {
		if (!Number.isFinite(t) || t < 0 || t > 600) throw new Error('Cada chave precisa de t (segundos).');
		const desconhecidos = Object.keys(valores).filter((c) => !CAMPOS[c]);
		if (desconhecidos.length) throw new Error(`Campo de chave desconhecido: ${desconhecidos.join(', ')}. Aceitos: parte, t, ${Object.keys(CAMPOS).join(', ')}.`);
		const no = acharParte(objeto, parte);
		for (const [campo, valor] of Object.entries(valores)) {
			const v = campo === 'escala' && Number.isFinite(valor) ? [valor, valor, valor] : campo === 'rotacao' && Number.isFinite(valor) ? [0, 0, valor] : vetor(valor, campo);
			const id = `${no.uuid}|${campo}`;
			if (!trilhas.has(id)) trilhas.set(id, { no, campo, chaves: [] });
			trilhas.get(id).chaves.push({ t, v });
		}
	}
	let novo = clipe;
	for (const { no, campo, chaves: lista } of trilhas.values()) {
		lista.sort((a, b) => a.t - b.t);
		const raiz = no === objeto;
		const deSprite = raiz && no.isSprite && campo === 'rotacao';
		const propriedade = deSprite ? 'material.rotation' : CAMPOS[campo];
		const prontas = (campo === 'rotacao' ? semAtalho(lista) : lista).map(({ t, v }) => {
			if (deSprite) return { t, v: [GRAUS(v[2])] };
			const d = campo === 'rotacao' ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...v.map(GRAUS))).toArray() : v;
			// O objeto inteiro guarda o afastamento; peças e ossos, o valor final.
			return { t, v: raiz ? d : aplicado(propriedade, ler(no, propriedade), d) };
		});
		if (!PROPRIEDADES[propriedade]) continue;
		novo = alterarTrilha(novo, alvoDe(objeto, no), propriedade, () => prontas);
	}
	return novo;
}

export default {
	editar_animacao({ objeto: ref, nome, duracao, repetir, quando, suave, chaves, remover }) {
		const objeto = achar(ref);
		if (!nome) return resumo(objeto);
		const soltar = estado.semPose?.(); // com a janela de animação aberta, a pose volta ao descanso antes
		try {
			if (remover) {
				removerClipe(objeto, nome, true);
				return resumo(objeto);
			}
			const existente = objeto.animations.find((c) => c.name === nome);
			if (!existente && !chaves?.length) throw new Error(`"${objeto.name}" não tem a animação "${nome}". Para criar, envie chaves.`);
			let clipe = existente ?? novoClipe(nome, duracao ?? 0.01);
			const ajustes = {};
			if (repetir !== undefined || suave !== undefined) ajustes.dados = { ...clipe.userData, ...(repetir !== undefined ? { repetir } : {}), ...(suave !== undefined ? { suave } : {}) };
			if (Object.keys(ajustes).length) clipe = comAjustes(clipe, ajustes);
			if (chaves?.length) clipe = clipeComChaves(objeto, clipe, chaves);
			if (duracao !== undefined) clipe = comAjustes(clipe, { duracao });
			salvarClipe(objeto, clipe, { quando: quando ?? (existente ? undefined : 'sempre'), daIA: true });
			return resumo(objeto);
		} finally {
			soltar?.();
		}
	},
};
