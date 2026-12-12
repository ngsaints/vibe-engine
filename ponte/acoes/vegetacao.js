// Ações do grupo "vegetacao" (registro: compartilhado/acoes.mjs). O painel de terreno usa as mesmas funções.
import * as THREE from 'three';
import { achar, definirDado } from '../comum.js';
import { estado } from '../comum.js';
import { abrirMapa, fecharMapa, pincelarVegetacao, cobrir, completarVegetacao } from '../runtime/vegetacao.js';
import { completarAgua } from '../runtime/agua.js';
import { validar } from '../../compartilhado/sdk.mjs';

export function exigirTerrenoPlano(objeto) {
	if (objeto?.geometry?.type !== 'TerrenoGeometry') throw new Error('A vegetação é plantada em um terreno (planetas ainda não).');
	return objeto;
}

const limpar = (dados) => Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== undefined));

/** Verdadeiro se o ponto (local do terreno) está debaixo de alguma água da fase. */
function submerso(terreno) {
	const aguas = [];
	estado.editor.scene.traverse((o) => { if (o.userData.agua) aguas.push(o); });
	terreno.updateMatrixWorld(true);
	const mundo = new THREE.Vector3(), local = new THREE.Vector3();
	return (x, y, z) => {
		terreno.localToWorld(mundo.set(x, y, z));
		return aguas.some((a) => {
			a.updateWorldMatrix(true, false);
			a.worldToLocal(local.copy(mundo));
			const d = completarAgua(a.userData.agua);
			return Math.abs(local.x) <= d.largura / 2 && Math.abs(local.z) <= d.profundidade / 2 && local.y < 0.08;
		});
	};
}

/**
 * modo: 'cobrir' (onde há grama), 'pincel' (pontos x, z da cena), 'arrancar' (pontos), 'limpar'.
 * Ajustes (altura, densidade, vento, cor, corBase, textura) podem vir juntos ou sozinhos.
 */
export function mudarVegetacao(terreno, { modo, tipo = 'grama', pontos = [], ...ajustes }, daIA = true) {
	exigirTerrenoPlano(terreno);
	const novos = limpar(ajustes);
	if (novos.textura === '') novos.textura = undefined;
	const erro = validar('vegetacao', novos);
	if (erro) throw new Error(erro);
	let vegetacao = completarVegetacao({ ...terreno.userData.vegetacao, ...novos });
	if (modo === 'limpar') vegetacao = undefined;
	else if (modo) {
		const grade = abrirMapa(vegetacao, terreno.geometry.dados);
		if (modo === 'cobrir') cobrir(grade, terreno.geometry, tipo, submerso(terreno));
		else {
			if (!pontos.length) throw new Error('Informe os pontos (x, z) da pincelada.');
			terreno.updateMatrixWorld(true);
			for (const p of pontos) {
				const local = terreno.worldToLocal(new THREE.Vector3(p.x, terreno.position.y, p.z));
				pincelarVegetacao(grade, { camada: modo === 'arrancar' ? 'tudo' : tipo, x: local.x, z: local.z, raio: (p.raio ?? 3) / terreno.scale.x, quanto: modo === 'arrancar' ? -1 : 1 });
			}
		}
		vegetacao.mapa = fecharMapa(grade);
	}
	definirDado(terreno, 'vegetacao', vegetacao && JSON.parse(JSON.stringify(vegetacao)), daIA);
	return vegetacao;
}

export default {
	plantar_vegetacao({ objeto, ...opcoes }) {
		const terreno = exigirTerrenoPlano(achar(objeto));
		const v = mudarVegetacao(terreno, opcoes);
		if (!v) return { objeto: terreno.name, vegetacao: 'removida' };
		const { mapa, ...ajustes } = v; // o mapa é grande e não interessa à IA
		return { objeto: terreno.name, vegetacao: ajustes };
	},
};
