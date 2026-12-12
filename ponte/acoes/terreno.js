// Ações do grupo "terreno" (registro: compartilhado/acoes.mjs). A interface usa as mesmas funções.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { RemoveObjectCommand } from '../../editor/js/commands/RemoveObjectCommand.js';
import { SetGeometryCommand } from '../../editor/js/commands/SetGeometryCommand.js';
import { SetPositionCommand } from '../../editor/js/commands/SetPositionCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, achar, descrever, executar, mesclar, definirDado, avisar } from '../comum.js';
import { vestirTerreno } from '../runtime/camadas.js';
import { TerrenoGeometry, novosDados, gerarRelevo, pincelar, ampliar, refinar, copiar, ehTerreno } from '../runtime/terreno.js';
import { PlanetaGeometry, novoPlaneta, gerarPlaneta, pincelarPlaneta, ehPlaneta, planetaDe, cimaEm, direcaoDe, superficie } from '../runtime/planeta.js';
import { validar } from '../../compartilhado/sdk.mjs';

/** O chão plano de uma fase básica fica na mesma altura: esconderia os vales e a água do terreno. */
function chaoCoberto(terreno) {
	const chao = estado.editor.scene.children.find((o) => o.name === 'chao' && o.isMesh && !estado.editor.scripts[o.uuid]?.length);
	if (!chao) return null;
	const caixa = new THREE.Box3().setFromObject(chao), { largura, profundidade } = terreno.geometry.dados, meio = terreno.position;
	const plano = caixa.max.y - caixa.min.y < 0.1 && Math.abs(caixa.max.y - meio.y) < 0.3;
	const dentro = caixa.min.x >= meio.x - largura / 2 - 0.1 && caixa.max.x <= meio.x + largura / 2 + 0.1 && caixa.min.z >= meio.z - profundidade / 2 - 0.1 && caixa.max.z <= meio.z + profundidade / 2 + 0.1;
	return plano && dentro ? chao : null;
}

export function criarTerreno({ nome = 'terreno', largura = 40, profundidade = 40, relevo = 'plano', altura, semente, posicao }, daIA = true) {
	const dados = novosDados(largura, profundidade);
	gerarRelevo(dados, relevo, { altura, semente });
	const malha = new THREE.Mesh(new TerrenoGeometry(dados), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
	malha.name = nome;
	malha.position.copy(mesclar(new THREE.Vector3(0, 0.02, 0), posicao));
	malha.receiveShadow = true;
	malha.userData.fisica = { tipo: 'fixo' };
	const chao = chaoCoberto(malha);
	executar([...(chao ? [new RemoveObjectCommand(estado.editor, chao)] : []), new AddObjectCommand(estado.editor, malha)], `criar ${nome}`, daIA);
	if (chao) avisar('O chão plano saiu junto, para não cobrir o terreno (Ctrl+Z desfaz)');
	return malha;
}

export function criarPlaneta({ nome = 'planeta', raio = 12, relevo = 'colinas', altura, semente, posicao }, daIA = true) {
	const dados = novoPlaneta(raio);
	gerarPlaneta(dados, relevo, { altura, semente });
	const malha = new THREE.Mesh(new PlanetaGeometry(dados), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
	malha.name = nome;
	malha.position.copy(mesclar(new THREE.Vector3(), posicao));
	malha.receiveShadow = true;
	malha.userData.fisica = { tipo: 'fixo' };
	executar([new AddObjectCommand(estado.editor, malha)], `criar ${nome}`, daIA);
	return malha;
}

/** Muda o raio mantendo o relevo; o que está em cima sobe ou desce junto. */
export function redimensionarPlaneta(planeta, raio, daIA = true) {
	const { editor } = estado;
	const diferenca = (raio - planeta.geometry.dados.raio) * planeta.scale.x;
	const junto = editor.scene.children
		.filter((o) => !ehPlaneta(o) && !o.isLight && !o.isCamera && planetaDe(editor.scene, o.position) === planeta)
		.map((o) => new SetPositionCommand(editor, o, o.position.clone().addScaledVector(cimaEm(planeta, o.position), diferenca)));
	trocarGeometria(planeta, { ...copiar(planeta.geometry.dados), raio }, `tamanho de ${planeta.name}`, daIA, junto);
}

export function exigirTerreno(objeto) {
	if (!ehTerreno(objeto) && !ehPlaneta(objeto)) throw new Error('Esse objeto não é um terreno nem um planeta.');
	return objeto;
}

export function trocarGeometria(terreno, dados, titulo, daIA, extras = []) {
	const Geometria = ehPlaneta(terreno) ? PlanetaGeometry : TerrenoGeometry;
	executar([new SetGeometryCommand(estado.editor, terreno, new Geometria(dados)), ...extras], titulo, daIA);
}

/** Texturas das camadas: imagem própria por camada, tamanho da repetição ou cores lisas. */
export function configurarTerreno(terreno, { camada, arquivo, escala, texturas }, daIA = true) {
	const dados = { ...terreno.userData.terreno };
	if (escala !== undefined) dados.escala = escala;
	if (texturas !== undefined) dados.lisas = !texturas;
	if (camada) {
		const imagens = { ...dados.imagens };
		if (arquivo) imagens[camada] = arquivo;
		else delete imagens[camada]; // volta para a textura padrão
		dados.imagens = imagens;
	}
	const erro = validar('terreno', dados);
	if (erro) throw new Error(erro);
	definirDado(terreno, 'terreno', dados, daIA);
	vestirTerreno(terreno);
	estado.editor.signals.materialChanged.dispatch(terreno.material);
	return dados;
}

export function detalharTerreno(terreno, daIA = true) {
	if (ehPlaneta(terreno)) throw new Error('O planeta já nasce no detalhe máximo.');
	trocarGeometria(terreno, refinar(terreno.geometry.dados), `mais detalhe em ${terreno.name}`, daIA);
}

export function ampliarTerreno(terreno, lado, metros, daIA = true) {
	if (ehPlaneta(terreno)) throw new Error('Para aumentar um planeta, mude o raio (configurar_terreno).');
	const r = ampliar(terreno.geometry.dados, lado, metros);
	const posicao = terreno.position.clone().add(new THREE.Vector3(r.deslocar.x * terreno.scale.x, 0, r.deslocar.z * terreno.scale.z).applyQuaternion(terreno.quaternion));
	const extras = [new SetPositionCommand(estado.editor, terreno, posicao)];
	// O centro andou: o mapa da vegetação anda ao contrário, para os tufos ficarem onde estavam.
	const mapa = terreno.userData.vegetacao?.mapa;
	if (mapa) extras.push(new SetValueCommand(estado.editor, terreno, 'userData', { ...terreno.userData, vegetacao: { ...terreno.userData.vegetacao, mapa: { ...mapa, x0: mapa.x0 - r.deslocar.x, z0: mapa.z0 - r.deslocar.z } } }));
	trocarGeometria(terreno, r.dados, `ampliar ${terreno.name}`, daIA, extras);
}

const resumo = (t) => ({ nome: t.name, id: t.uuid, ...(ehPlaneta(t) ? { raio: t.geometry.dados.raio } : { largura: t.geometry.dados.largura, profundidade: t.geometry.dados.profundidade }), posicao: descrever(t).posicao });

/** Pincelada no planeta: o lugar vem em latitude/longitude ou num ponto x, y, z da cena. */
function pincelarNaBola(planeta, dados, op) {
	let ponto;
	if (op.latitude !== undefined || op.longitude !== undefined) ponto = superficie(planeta, direcaoDe(op.latitude, op.longitude));
	else if ([op.x, op.y, op.z].every((v) => v !== undefined)) ponto = new THREE.Vector3(op.x, op.y, op.z);
	else throw new Error('No planeta informe latitude e longitude, ou x, y e z.');
	pincelarPlaneta(dados, { ...op, ponto: planeta.worldToLocal(ponto), raio: (op.raio ?? 3) / planeta.scale.x });
}

export default {
	criar_terreno(opcoes) {
		const tinhaChao = estado.editor.scene.children.some((o) => o.name === 'chao');
		const terreno = criarTerreno(opcoes);
		return { ...resumo(terreno), ...(tinhaChao && !estado.editor.scene.getObjectByName('chao') ? { chaoPlanoRetirado: true } : {}) };
	},

	criar_planeta(opcoes) {
		return resumo(criarPlaneta(opcoes));
	},

	esculpir_terreno({ objeto, operacoes }) {
		const terreno = exigirTerreno(achar(objeto));
		const dados = copiar(terreno.geometry.dados);
		terreno.updateMatrixWorld(true);
		for (const op of operacoes) {
			if (ehPlaneta(terreno)) {
				pincelarNaBola(terreno, dados, op);
				continue;
			}
			if (op.x === undefined || op.z === undefined) throw new Error('No terreno informe x e z.');
			const local = terreno.worldToLocal(new THREE.Vector3(op.x, terreno.position.y, op.z));
			pincelar(dados, { ...op, x: local.x, z: local.z, raio: (op.raio ?? 3) / terreno.scale.x });
		}
		trocarGeometria(terreno, dados, `esculpir ${terreno.name}`, true);
		return resumo(terreno);
	},

	configurar_terreno({ objeto, detalhar, raio, ...opcoes }) {
		const terreno = exigirTerreno(achar(objeto));
		if (detalhar) detalharTerreno(terreno);
		if (raio !== undefined) {
			if (!ehPlaneta(terreno)) throw new Error('Só planetas têm raio. Para um terreno, use ampliar_terreno.');
			redimensionarPlaneta(terreno, raio);
		}
		// Sem pedido de textura, nada mais entra no histórico (o desfazer volta direto o tamanho ou o detalhe).
		const texturas = Object.values(opcoes).some((v) => v !== undefined);
		return { objeto: terreno.name, ...(ehPlaneta(terreno) ? { raio: terreno.geometry.dados.raio } : {}), terreno: texturas ? configurarTerreno(terreno, opcoes) : terreno.userData.terreno ?? {} };
	},

	ampliar_terreno({ objeto, lado, metros }) {
		const terreno = exigirTerreno(achar(objeto));
		ampliarTerreno(terreno, lado, metros);
		return resumo(terreno);
	},
};
