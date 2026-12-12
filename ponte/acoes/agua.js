// Ações do grupo "agua" (registro: compartilhado/acoes.mjs). A interface usa as mesmas funções.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { RemoveObjectCommand } from '../../editor/js/commands/RemoveObjectCommand.js';
import { SetGeometryCommand } from '../../editor/js/commands/SetGeometryCommand.js';
import { SetPositionCommand } from '../../editor/js/commands/SetPositionCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, achar, descrever, executar, definirDado, mesclar } from '../comum.js';
import { ESTILOS, completarAgua, ehOceano } from '../runtime/agua.js';
import { validar } from '../../compartilhado/sdk.mjs';
import { nivelPadrao } from '../runtime/agua-planeta.js';
import { abrirMascara, fecharMascara, pintarMascara, temAgua, vazia, medidas, cavarTerreno } from '../runtime/agua-pintada.js';
import { TerrenoGeometry, copiar, ehTerreno } from '../runtime/terreno.js';
import { PlanetaGeometry, cavarPlaneta, direcaoDe, superficie } from '../runtime/planeta.js';

/** Altura do chão num ponto da cena (só terrenos); sem terreno, 0. */
function chaoEm(x, z) {
	const terrenos = estado.editor.scene.children.filter((o) => o.geometry?.type === 'TerrenoGeometry');
	const raio = new THREE.Raycaster(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
	return raio.intersectObjects(terrenos, false)[0]?.point.y ?? 0;
}

const limpar = (dados) => Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== undefined));
/** Ajustes da água conferidos pelo registro de componentes (mesmos limites para IA, painel e scripts). */
const conferidos = (ajustes) => {
	const limpos = limpar(ajustes);
	const erro = validar('agua', limpos);
	if (erro) throw new Error(erro);
	return limpos;
};

/** Liga, ajusta ou (com remover) tira o oceano de um planeta. */
export function mudarOceano(planeta, { estilo, remover, comMar, ...ajustes } = {}, daIA = true) {
	if (!ehOceano(planeta)) throw new Error(`"${planeta.name}" não é um planeta.`);
	const atual = planeta.userData.agua;
	// tirar o oceano mantém as poças pintadas
	if (remover) return definirDado(planeta, 'agua', atual?.pocas?.length ? { ...atual, semMar: true } : undefined, daIA);
	const escolhido = estilo ?? atual?.estilo ?? 'tropical';
	const doEstilo = ESTILOS[escolhido];
	// o mar de um planeta tem menos de um metro de fundo: precisa fechar a cor bem antes que um lago
	const base = estilo || !atual ? { estilo: escolhido, ...doEstilo, clareza: Math.min(doEstilo.clareza ?? 1, 0.7), espuma: (doEstilo.espuma ?? 0.5) * 0.7 } : {};
	const { largura, profundidade, ...dados } = completarAgua({ ...(atual ?? {}), ...base, ...limpar(ajustes) });
	dados.nivel ??= nivelPadrao(planeta.geometry);
	if (comMar) delete dados.semMar;
	definirDado(planeta, 'agua', dados, daIA);
	const { pocas, ...resumo } = dados;
	return { ...resumo, ...(pocas ? { pocas: pocas.length } : {}) };
}

// ---------- água pintada com pincel ----------

const LIMITE_DE_PINCELADAS = 600;
const novaAguaDePlaneta = () => ({ estilo: 'tropical', ...ESTILOS.tropical, clareza: 0.7, espuma: 0.4, qualidade: 'alta', nivel: -0.15, semMar: true, pocas: [] });

/**
 * Um traço do pincel de água: passar(pontoNoMundo, objetoTocado) várias vezes e fechar() no fim (um único desfazer).
 * Em terreno e planeta o leito é cavado; sobre um chão plano a água fica rasa, por cima; no 2D é pintada em pé.
 */
export function abrirTracoDeAgua({ raio = 2, fundura = 0.8, apagar = false, estilo, qualidade } = {}) {
	const { editor } = estado;
	const emPe = editor.scene.userData.modo === '2d';
	const relevos = new Map(); // terreno ou planeta -> { dados de antes, userData de antes }
	const corpos = new Map(); // água plana -> { novo, userData e posição de antes, máscara }
	let corpo = null, nivelNoPlaneta = null;

	const guardar = (alvo) => {
		if (!relevos.has(alvo)) relevos.set(alvo, { dados: copiar(alvo.geometry.dados), userData: alvo.userData });
		return alvo.geometry.dados;
	};
	const pintadas = () => editor.scene.children.filter((o) => o.userData.agua?.pintada && !!o.userData.agua.emPe === emPe);
	function abrirCorpo(objeto, novo = false) {
		if (!corpos.has(objeto)) corpos.set(objeto, { novo, userData: objeto.userData, posicao: objeto.position.clone(), mascara: abrirMascara(objeto.userData.agua.pintada) });
		return corpos.get(objeto);
	}
	function gravar(objeto, reg, nivel) {
		const m = reg.mascara;
		if (!m.nx) return;
		const t = medidas(m);
		objeto.userData = { ...objeto.userData, agua: { ...objeto.userData.agua, pintada: fecharMascara(m), largura: t.largura, profundidade: emPe ? objeto.userData.agua.profundidade : t.altura } };
		if (emPe) objeto.position.set(t.u, t.v, 0.6);
		else objeto.position.set(t.u, nivel, t.v);
		objeto.updateMatrixWorld(true);
	}
	const encosta = (m, u, v, folga) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].some(([a, b]) => temAgua(m, u + a * folga, v + b * folga));

	function noPlaneta(planeta, ponto) {
		const dados = guardar(planeta);
		planeta.updateWorldMatrix(true, false);
		const local = planeta.worldToLocal(ponto.clone()), dir = local.clone().normalize();
		const escala = planeta.scale.x, r = raio / escala;
		const agua = { ...(planeta.userData.agua ?? novaAguaDePlaneta()) };
		let pocas = [...(agua.pocas ?? [])];
		const distancia = (p) => Math.acos(THREE.MathUtils.clamp(dir.x * p[0] + dir.y * p[1] + dir.z * p[2], -1, 1)) * dados.raio;
		if (apagar) pocas = pocas.filter((p) => distancia(p) > r + p[3] * 0.35);
		else {
			const chao = local.length() - dados.raio;
			if (nivelNoPlaneta === null) {
				const vizinha = pocas.find((p) => distancia(p) < p[3] + r * 0.6 && Math.abs(chao - p[4]) < fundura + 0.5);
				if (vizinha) nivelNoPlaneta = vizinha[4];
				else if (!agua.semMar && planeta.userData.agua && chao < agua.nivel + 0.3) nivelNoPlaneta = agua.nivel;
				else nivelNoPlaneta = Math.round((chao - 0.1) * 100) / 100;
			}
			cavarPlaneta(dados, dir, r, nivelNoPlaneta, fundura / escala);
			planeta.geometry.atualizar();
			if (!pocas.some((p) => p[4] === nivelNoPlaneta && distancia(p) < r * 0.35 && p[3] >= r)) {
				if (pocas.length >= LIMITE_DE_PINCELADAS) throw new Error('Este planeta já tem muita água pintada. Use o oceano (nível do mar) para áreas grandes.');
				pocas.push([...dir.toArray().map((v) => Math.round(v * 1e5) / 1e5), Math.round(r * 100) / 100, nivelNoPlaneta]);
			}
		}
		if (!planeta.userData.agua && !pocas.length) return;
		planeta.userData = { ...planeta.userData, agua: { ...agua, pocas } };
	}

	function noPlano(ponto, alvo) {
		const u = ponto.x, v = emPe ? ponto.y : ponto.z;
		if (apagar) {
			for (const objeto of pintadas()) {
				const m = corpos.get(objeto)?.mascara ?? abrirMascara(objeto.userData.agua.pintada);
				if (!encosta(m, u, v, raio)) continue;
				const reg = abrirCorpo(objeto);
				pintarMascara(reg.mascara, u, v, raio, true);
				gravar(objeto, reg, objeto.position.y);
			}
			return;
		}
		const terreno = !emPe && alvo && ehTerreno(alvo) ? alvo : null;
		// num barranco, a água que ficaria no ar passa a ser outra, mais embaixo: o rio desce em degraus
		if (corpo && !emPe && ponto.y < corpo.position.y - fundura - 0.35) corpo = null;
		if (!corpo) {
			corpo = pintadas().find((o) => (emPe || Math.abs(ponto.y - o.position.y) < fundura + 0.4) && encosta(corpos.get(o)?.mascara ?? abrirMascara(o.userData.agua.pintada), u, v, raio)) ?? null;
			if (corpo) abrirCorpo(corpo);
		}
		if (!corpo) {
			const tipo = estilo ?? 'lago';
			const objeto = new THREE.Group();
			let n = 1;
			while (editor.scene.getObjectByName(n === 1 ? 'agua_pintada' : `agua_pintada_${n}`)) n++;
			objeto.name = n === 1 ? 'agua_pintada' : `agua_pintada_${n}`;
			const raso = !terreno && !emPe;
			objeto.userData.agua = { estilo: tipo, ...ESTILOS[tipo], ondas: Math.min(ESTILOS[tipo].ondas, raso ? 0.1 : 0.2), ...(raso ? { espuma: 0, clareza: 0.5 } : {}), largura: 1, profundidade: 1, qualidade: qualidade ?? 'alta', ...(emPe ? { emPe: true } : {}), pintada: fecharMascara(abrirMascara()) };
			objeto.position.set(u, emPe ? v : Math.round((ponto.y + (terreno ? -0.12 : 0.14)) * 100) / 100, emPe ? 0.6 : v);
			corpo = objeto;
			corpos.set(objeto, { novo: true, userData: objeto.userData, posicao: objeto.position.clone(), mascara: abrirMascara(), naCena: false });
		}
		const reg = corpos.get(corpo);
		const nivel = corpo.position.y;
		if (terreno) {
			const dados = guardar(terreno);
			terreno.updateWorldMatrix(true, false);
			const local = terreno.worldToLocal(ponto.clone()), escala = terreno.scale.x;
			if (cavarTerreno(dados, local.x, local.z, raio / escala, (nivel - terreno.position.y) / escala, fundura / escala)) terreno.geometry.atualizar();
		}
		pintarMascara(reg.mascara, u, v, terreno ? raio * 1.15 + 0.3 : raio);
		gravar(corpo, reg, nivel);
		if (reg.novo && !reg.naCena) { editor.addObject(corpo); reg.naCena = true; }
	}

	return {
		passar(ponto, alvo) {
			if (!emPe && alvo && ehOceano(alvo)) noPlaneta(alvo, ponto);
			else noPlano(ponto, alvo);
		},
		/** Grava o traço no histórico e devolve o que mudou. */
		fechar(daIA = true) {
			const comandos = [], nomes = [];
			for (const [alvo, antes] of relevos) {
				const depois = copiar(alvo.geometry.dados), final = alvo.userData;
				alvo.geometry.dados.alturas.set(antes.dados.alturas);
				alvo.geometry.dados.pintura.set(antes.dados.pintura);
				alvo.geometry.atualizar();
				alvo.userData = antes.userData;
				const Geometria = ehOceano(alvo) ? PlanetaGeometry : TerrenoGeometry;
				comandos.push(new SetGeometryCommand(editor, alvo, new Geometria(depois)));
				if (final !== antes.userData) { comandos.push(new SetValueCommand(editor, alvo, 'userData', final)); nomes.push(alvo.name); }
			}
			for (const [objeto, reg] of corpos) {
				const final = objeto.userData, posicao = objeto.position.clone(), some = vazia(reg.mascara);
				if (reg.novo) {
					if (reg.naCena) editor.removeObject(objeto);
					if (!some) { comandos.push(new AddObjectCommand(editor, objeto)); nomes.push(objeto.name); }
					continue;
				}
				objeto.userData = reg.userData;
				objeto.position.copy(reg.posicao);
				if (some) comandos.push(new RemoveObjectCommand(editor, objeto));
				else comandos.push(new SetValueCommand(editor, objeto, 'userData', final), new SetPositionCommand(editor, objeto, posicao));
				nomes.push(objeto.name);
			}
			if (comandos.length) executar(comandos, apagar ? 'secar água' : 'pintar água', daIA);
			return { [apagar ? 'secou' : 'agua']: nomes };
		},
	};
}

/** Onde cada ponto pedido pela IA cai na cena. */
function localizar(ponto, objeto) {
	if (objeto && ehOceano(objeto)) {
		const cima = ponto.latitude !== undefined || ponto.longitude !== undefined ? direcaoDe(ponto.latitude, ponto.longitude) : new THREE.Vector3(ponto.x ?? 0, ponto.y ?? 1, ponto.z ?? 0).normalize();
		return { onde: superficie(objeto, cima), alvo: objeto };
	}
	if (estado.editor.scene.userData.modo === '2d') return { onde: new THREE.Vector3(ponto.x ?? 0, ponto.y ?? 0, 0), alvo: null };
	const x = ponto.x ?? 0, z = ponto.z ?? 0;
	const raio = new THREE.Raycaster(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
	const chao = objeto ? [objeto] : estado.editor.scene.children.filter((o) => o.isMesh && (ehTerreno(o) || /ch[aã]o|piso|floor/i.test(o.name)));
	const achado = raio.intersectObjects(chao, false)[0];
	return { onde: achado?.point ?? new THREE.Vector3(x, ponto.y ?? 0, z), alvo: achado?.object ?? null };
}

/** Pinta o caminho pedido (rio, lago...), preenchendo entre um ponto e o seguinte. */
export function pintarAgua({ objeto, pontos, fundura, apagar, estilo, qualidade }, daIA = true) {
	const traco = abrirTracoDeAgua({ raio: pontos[0].raio ?? 2, fundura, apagar, estilo, qualidade });
	// no planeta os pontos vêm em latitude/longitude; entre eles, passos curtos
	const lugares = pontos.map((p) => localizar(p, objeto));
	try {
		lugares.forEach((lugar, i) => {
			const antes = lugares[i - 1];
			const passos = antes ? Math.min(Math.ceil(antes.onde.distanceTo(lugar.onde) / ((pontos[0].raio ?? 2) * 0.6)), 80) : 1;
			for (let k = 1; k <= passos; k++) {
				if (!antes || k === passos) { traco.passar(lugar.onde, lugar.alvo); continue; }
				const meio = antes.onde.clone().lerp(lugar.onde, k / passos);
				const entre = localizar(objeto && ehOceano(objeto) ? meio.clone().sub(objeto.getWorldPosition(new THREE.Vector3())) : { x: meio.x, y: meio.y, z: meio.z }, objeto);
				traco.passar(entre.onde, entre.alvo);
			}
		});
	} catch (e) {
		traco.fechar(daIA);
		throw e;
	}
	return traco.fechar(daIA);
}

export function criarAguaNaCena({ nome = 'agua', posicao, estilo = 'lago', ...ajustes } = {}, daIA = true) {
	const { editor } = estado;
	const centro = editor.controls.center;
	const objeto = new THREE.Group();
	objeto.name = nome;
	const p = mesclar(new THREE.Vector3(centro.x, 0, centro.z), posicao);
	if (posicao?.y === undefined) p.y = chaoEm(p.x, p.z) + 0.3;
	objeto.position.copy(p);
	objeto.userData.agua = completarAgua({ estilo, ...ESTILOS[estilo], ...conferidos(ajustes) });
	executar([new AddObjectCommand(editor, objeto)], `água ${nome}`, daIA);
	return objeto;
}

export function mudarAgua(objeto, { estilo, ...ajustes }, daIA = true) {
	if (!objeto.userData.agua) throw new Error(`"${objeto.name}" não é água.`);
	const dados = completarAgua({ ...objeto.userData.agua, ...(estilo ? { estilo, ...ESTILOS[estilo] } : {}), ...conferidos(ajustes) });
	definirDado(objeto, 'agua', dados, daIA);
	return dados;
}

export default {
	criar_agua({ objeto: ref, posicao, nome, pintar, fundura, apagar, ...opcoes }) {
		if (pintar) return pintarAgua({ objeto: ref ? achar(ref) : null, pontos: pintar, fundura, apagar, estilo: opcoes.estilo, qualidade: opcoes.qualidade });
		if (!ref) {
			const novo = criarAguaNaCena({ ...opcoes, nome, posicao });
			return { ...descrever(novo), agua: novo.userData.agua };
		}
		const objeto = achar(ref);
		if (posicao) throw new Error('Para mover a água use alterar_objeto.');
		if (ehOceano(objeto)) return { planeta: objeto.name, oceano: mudarOceano(objeto, { ...opcoes, comMar: opcoes.nivel !== undefined || !objeto.userData.agua }) };
		if (opcoes.nivel !== undefined) throw new Error('nivel vale para planeta; em água plana, mova o objeto (posição y).');
		return { objeto: objeto.name, agua: mudarAgua(objeto, opcoes) };
	},
};
