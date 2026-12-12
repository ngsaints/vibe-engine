// Ações do grupo "sprites" (registro: compartilhado/acoes.mjs). A animação roda em runtime/sprites.js.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { SetScaleCommand } from '../../editor/js/commands/SetScaleCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, achar, descrever, executar, mesclar, urlAsset } from '../comum.js';
import { aplicarQuadro, primeiroQuadro } from '../runtime/sprites.js';
import { padroes, validar } from '../../compartilhado/sdk.mjs';

function conferir(dados) {
	const erro = validar('sprite', dados);
	if (erro) throw new Error(erro);
	const total = dados.colunas * dados.linhas;
	for (const [nome, par] of Object.entries(dados.animacoes)) {
		if (par.length !== 2 || par[0] > par[1] || par[1] >= total) throw new Error(`Animação "${nome}": use [primeiro, último] entre 0 e ${total - 1}.`);
	}
	if (dados.atual && !dados.animacoes[dados.atual]) throw new Error(`Animação "${dados.atual}" não existe.`);
	return dados;
}

function montarDados(base, mudancas) {
	const padrao = padroes('sprite');
	const dados = { ...padrao, ...base };
	for (const chave of Object.keys(padrao)) if (mudancas[chave] !== undefined) dados[chave] = mudancas[chave];
	if (!dados.animacoes[dados.atual]) dados.atual = Object.keys(dados.animacoes)[0] ?? '';
	return conferir(dados);
}

export async function novoSprite(arquivo, { nome, altura = 1, pixelArt = false, ...mudancas } = {}) {
	const textura = await new THREE.TextureLoader().loadAsync(urlAsset(arquivo));
	textura.colorSpace = THREE.SRGBColorSpace;
	if (pixelArt) { textura.magFilter = THREE.NearestFilter; textura.minFilter = THREE.NearestFilter; textura.generateMipmaps = false; }
	const dados = montarDados({}, mudancas);
	const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textura, transparent: true }));
	sprite.name = nome ?? arquivo.replace(/\.\w+$/, '');
	const proporcao = (textura.image.width / dados.colunas) / (textura.image.height / dados.linhas);
	sprite.scale.set(altura * proporcao, altura, 1);
	sprite.position.y = altura / 2;
	sprite.userData.sprite = dados;
	aplicarQuadro(textura, dados, primeiroQuadro(dados));
	return sprite;
}

/** Usada pela ação e pelo painel de propriedades. */
export function mudarSprite(objeto, mudancas, daIA = true) {
	if (!objeto.isSprite || !objeto.material.map) throw new Error('Esse objeto não é um sprite com imagem.');
	const dados = montarDados(objeto.userData.sprite, mudancas);
	const comandos = [new SetValueCommand(estado.editor, objeto, 'userData', { ...objeto.userData, sprite: dados })];
	// Mudou o recorte: mantém a altura e ajusta a largura à proporção de um quadro.
	if (mudancas.colunas !== undefined || mudancas.linhas !== undefined) {
		const { width, height } = objeto.material.map.image;
		const largura = objeto.scale.y * ((width / dados.colunas) / (height / dados.linhas));
		comandos.push(new SetScaleCommand(estado.editor, objeto, new THREE.Vector3(largura, objeto.scale.y, objeto.scale.z)));
	}
	executar(comandos, `sprite de ${objeto.name}`, daIA);
	aplicarQuadro(objeto.material.map, dados, primeiroQuadro(dados));
	estado.editor.signals.materialChanged.dispatch(objeto.material);
	return dados;
}

export default {
	async criar_sprite({ arquivo, posicao, ...opcoes }) {
		const sprite = await novoSprite(arquivo, opcoes);
		sprite.position.copy(mesclar(sprite.position, posicao));
		executar([new AddObjectCommand(estado.editor, sprite)], `criar sprite ${sprite.name}`);
		return descrever(sprite);
	},

	configurar_sprite({ objeto: ref, ...mudancas }) {
		const objeto = achar(ref);
		return { objeto: objeto.name, sprite: mudarSprite(objeto, mudancas) };
	},
};
