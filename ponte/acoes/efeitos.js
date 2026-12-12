// Ações do grupo "efeitos": animações, movimentos prontos e partículas. A interface usa as mesmas funções.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, achar, descrever, executar, definirDado, mesclar } from '../comum.js';
import { ESTADOS, adivinhar } from '../runtime/animacoes.js';
import { carregarModelo } from './assets.js';
import { validar } from '../../compartilhado/sdk.mjs';

const conferir = (nome, dados) => {
	const erro = validar(nome, dados);
	if (erro) throw new Error(erro);
	return dados;
};

export function mudarAnimacao(objeto, mudancas, daIA = true) {
	const nomes = objeto.animations.map((a) => a.name);
	const dados = { ...(objeto.userData.animacao ?? adivinhar(nomes)) };
	for (const chave of [...ESTADOS, 'tocar']) {
		if (mudancas[chave] === undefined) continue;
		if (mudancas[chave] && !nomes.includes(mudancas[chave])) throw new Error(`"${objeto.name}" não tem a animação "${mudancas[chave]}". Tem: ${nomes.join(', ') || 'nenhuma'}`);
		if (mudancas[chave]) dados[chave] = mudancas[chave];
		else delete dados[chave];
	}
	definirDado(objeto, 'animacao', conferir('animacao', dados), daIA);
	return dados;
}

/** "No lugar": tira o deslocamento horizontal do quadril, para o jogo controlar a posição. */
function fixarNoLugar(clipe) {
	for (const trilha of clipe.tracks) {
		if (!/hips\.position$/i.test(trilha.name)) continue;
		for (let i = 3; i < trilha.values.length; i += 3) { trilha.values[i] = trilha.values[0]; trilha.values[i + 2] = trilha.values[2]; }
	}
}

/** Junta ao personagem as animações de outro arquivo (ex.: Mixamo "Without Skin"). */
export async function juntarAnimacoes(objeto, arquivo, { nome, noLugar = true, daIA = true } = {}) {
	const fonte = await carregarModelo(arquivo);
	if (!fonte.animations.length) throw new Error(`${arquivo} não tem animação.`);
	const base = nome ?? arquivo.replace(/\.\w+$/, '');
	const novas = fonte.animations.map((original, i) => {
		const clipe = original.clone();
		clipe.name = fonte.animations.length === 1 ? base : `${base} ${clipe.name}`;
		const casam = clipe.tracks.filter((t) => objeto.getObjectByName(THREE.PropertyBinding.parseTrackName(t.name).nodeName)).length;
		if (casam < clipe.tracks.length * 0.5) throw new Error(`O esqueleto de ${arquivo} não combina com "${objeto.name}". No Mixamo, baixe a animação usando o mesmo personagem.`);
		if (noLugar) fixarNoLugar(clipe);
		return clipe;
	});
	const lista = [...objeto.animations.filter((a) => !novas.some((n) => n.name === a.name)), ...novas];
	const mapa = conferir('animacao', { ...adivinhar(lista.map((a) => a.name)), ...objeto.userData.animacao });
	executar([
		new SetValueCommand(estado.editor, objeto, 'animations', lista),
		new SetValueCommand(estado.editor, objeto, 'userData', { ...objeto.userData, animacao: mapa }),
	], `animações em ${objeto.name}`, daIA);
	return { objeto: objeto.name, animacoes: lista.map((a) => a.name), estados: mapa };
}

export function mudarMovimento(objeto, efeitos, daIA = true) {
	conferir('movimento', efeitos);
	definirDado(objeto, 'movimento', efeitos.length ? efeitos : undefined, daIA);
	return efeitos;
}

export function criarParticulasNaCena({ tipo = 'magia', nome, posicao, ...ajustes }, daIA = true) {
	const dados = conferir('particulas', limpar({ tipo, ...ajustes }));
	const { editor } = estado;
	const emissor = new THREE.Group();
	emissor.name = nome ?? tipo;
	emissor.position.copy(mesclar(editor.controls.center.clone().setY(Math.max(editor.controls.center.y, 0) + 1), posicao));
	if ((tipo === 'chuva' || tipo === 'neve') && posicao?.y === undefined) emissor.position.y = 8;
	emissor.userData.particulas = dados;
	executar([new AddObjectCommand(editor, emissor)], `partículas ${emissor.name}`, daIA);
	return emissor;
}

const limpar = (dados) => Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== undefined && v !== ''));

export function mudarParticulas(objeto, mudancas, daIA = true) {
	const dados = limpar({ ...objeto.userData.particulas, ...mudancas });
	dados.tipo ??= 'magia';
	conferir('particulas', dados);
	definirDado(objeto, 'particulas', dados, daIA);
	return dados;
}

export default {
	configurar_animacao({ objeto: ref, ...mudancas }) {
		const objeto = achar(ref);
		if (!objeto.animations.length) throw new Error('Esse objeto não tem animações.');
		return { objeto: objeto.name, disponiveis: objeto.animations.map((a) => a.name), estados: mudarAnimacao(objeto, mudancas) };
	},

	async adicionar_animacoes({ objeto, arquivo, nome, noLugar }) {
		return juntarAnimacoes(achar(objeto), arquivo, { nome, noLugar });
	},

	configurar_movimento({ objeto: ref, efeitos }) {
		const objeto = achar(ref);
		return { objeto: objeto.name, movimento: mudarMovimento(objeto, efeitos) };
	},

	criar_particulas({ objeto: ref, posicao, nome, ...opcoes }) {
		if (ref) {
			const objeto = achar(ref);
			return { objeto: objeto.name, particulas: mudarParticulas(objeto, opcoes) };
		}
		return descrever(criarParticulasNaCena({ ...opcoes, nome, posicao }));
	},
};
