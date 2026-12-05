// Ações do grupo "assets" (registro: compartilhado/acoes.mjs). listar_assets fica no servidor.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { estado, descrever, executar, mesclar, urlAsset } from '../comum.js';
import { juntarAnimacoes } from './efeitos.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { novoSprite } from './sprites.js';
import { adivinhar } from '../runtime/animacoes.js';
import { cimaEm, emPeNoPlaneta } from '../runtime/planeta.js';

/** FBX (formato do Mixamo): espera as texturas, ajusta a escala em centímetros e dá nome às animações. */
async function carregarFbx(arquivo) {
	const gerente = new THREE.LoadingManager();
	const tudo = new Promise((ok) => { gerente.onLoad = ok; setTimeout(ok, 15000); });
	const modelo = await new FBXLoader(gerente).loadAsync(urlAsset(arquivo));
	await tudo;
	const base = arquivo.replace(/\.\w+$/, '');
	modelo.animations.forEach((clipe, i) => {
		if (/^(mixamo\.com|take 001)$/i.test(clipe.name)) clipe.name = i ? `${base} ${i + 1}` : base;
	});
	modelo.updateMatrixWorld(true);
	const altura = new THREE.Box3().setFromObject(modelo).getSize(new THREE.Vector3()).y;
	if (altura > 20) modelo.scale.multiplyScalar(0.01);
	return modelo;
}

export function carregarModelo(arquivo) {
	if (/\.fbx$/i.test(arquivo)) return carregarFbx(arquivo);
	const loader = new GLTFLoader();
	loader.setDRACOLoader(new DRACOLoader().setDecoderPath('/examples/jsm/libs/draco/gltf/'));
	return loader.loadAsync(urlAsset(arquivo)).then((gltf) => {
		gltf.scene.animations.push(...gltf.animations);
		return gltf.scene;
	});
}

function pousar(objeto, planeta, ponto) {
	const lugar = emPeNoPlaneta(objeto, planeta, cimaEm(planeta, mesclar(new THREE.Vector3(), ponto)));
	objeto.position.copy(lugar.posicao);
	objeto.quaternion.copy(lugar.rotacao);
}

/** apoiar: coloca a base do objeto no ponto (usado ao arrastar para a cena). planeta: fica em pé nele. */
export async function colocarAsset(arquivo, { nome, posicao, apoiar = false, planeta, daIA = true } = {}) {
	if (/\.(png|jpe?g|webp)$/i.test(arquivo)) {
		const sprite = await novoSprite(arquivo, { nome });
		sprite.position.copy(mesclar(sprite.position, posicao));
		if (planeta) pousar(sprite, planeta, posicao);
		else if (apoiar) sprite.position.y += sprite.scale.y / 2;
		executar([new AddObjectCommand(estado.editor, sprite)], `colocar ${arquivo}`, daIA);
		return sprite;
	}
	if (/\.(hdr|exr)$/i.test(arquivo)) throw new Error('Esse arquivo é um céu: use configurar_iluminacao com ceu.');
	if (!/\.(glb|gltf|fbx)$/i.test(arquivo)) throw new Error('Esse tipo de arquivo ainda não vai para a cena.');
	const modelo = await carregarModelo(arquivo);
	let temMalha = false;
	modelo.traverse((o) => { if (o.isMesh) temMalha = true; });
	if (!temMalha) {
		const alvo = estado.editor.selected;
		if (!alvo?.animations.length && !alvo?.getObjectByProperty('isSkinnedMesh', true)) throw new Error(`${arquivo} só tem animação. Selecione o personagem e arraste de novo.`);
		await juntarAnimacoes(alvo, arquivo, { daIA });
		return alvo;
	}
	const mapa = adivinhar(modelo.animations.map((a) => a.name));
	if (mapa.parado || mapa.andando) modelo.userData.animacao = mapa; // anima sozinho conforme o movimento
	modelo.name = nome ?? arquivo.replace(/\.\w+$/, '');
	modelo.position.copy(mesclar(modelo.position, posicao));
	if (planeta) pousar(modelo, planeta, posicao);
	else if (apoiar) {
		const caixa = new THREE.Box3().setFromObject(modelo);
		if (!caixa.isEmpty()) modelo.position.y += (posicao?.y ?? 0) - caixa.min.y;
	}
	executar([new AddObjectCommand(estado.editor, modelo)], `importar ${arquivo}`, daIA);
	return modelo;
}

export default {
	async importar_asset({ arquivo, nome, posicao }) {
		return descrever(await colocarAsset(arquivo, { nome, posicao }), 1);
	},
};
