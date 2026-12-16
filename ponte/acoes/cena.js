// Ações do grupo "cena" (registro: compartilhado/acoes.mjs).
import * as THREE from 'three';
import { clone as clonarComEsqueleto } from 'three/addons/utils/SkeletonUtils.js';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { AddScriptCommand } from '../../editor/js/commands/AddScriptCommand.js';
import { RemoveObjectCommand } from '../../editor/js/commands/RemoveObjectCommand.js';
import { SetPositionCommand } from '../../editor/js/commands/SetPositionCommand.js';
import { SetRotationCommand } from '../../editor/js/commands/SetRotationCommand.js';
import { SetScaleCommand } from '../../editor/js/commands/SetScaleCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { SetMaterialColorCommand } from '../../editor/js/commands/SetMaterialColorCommand.js';
import { estado, comandosDaIA, achar, descrever, executar, mesclar, graus } from '../comum.js';
import { AdicionarItem } from './hud.js';
import { fotografar } from '../runtime/foto.js';
import { criarAguaDe } from '../runtime/agua.js';
import { desenhoInicial, telasDa } from '../runtime/hud.js';
import { criarVegetacao } from '../runtime/vegetacao.js';
import { luzesDaCena } from '../runtime/iluminacao.js';
import { ehPlaneta, planetaDe, direcaoDe, emPeNoPlaneta } from '../runtime/planeta.js';

const FORMAS = {
	cubo: () => new THREE.BoxGeometry(1, 1, 1),
	esfera: () => new THREE.SphereGeometry(0.5, 32, 16),
	plano: () => new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2),
	cilindro: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 32),
};

/** Forma, luz ou grupo novo. Usada pela ação e pelo menu do botão direito. */
export function criarForma(tipo, cor) {
	let objeto;
	if (FORMAS[tipo]) objeto = new THREE.Mesh(FORMAS[tipo](), new THREE.MeshStandardMaterial({ color: cor ?? '#cccccc' }));
	else if (tipo === 'luz_direcional') objeto = new THREE.DirectionalLight(cor ?? '#ffffff', 2);
	else if (tipo === 'luz_ambiente') objeto = new THREE.HemisphereLight(cor ?? '#ffffff', '#444444', 2);
	else if (tipo === 'luz_ponto') objeto = new THREE.PointLight(cor ?? '#ffd49a', 18, 16);
	else if (tipo === 'grupo') objeto = new THREE.Group();
	else throw new Error('Tipo desconhecido: ' + tipo);
	objeto.name = tipo;
	return objeto;
}

/** Duplica com esqueleto (modelos animados) e scripts. Também usado pelo atalho Ctrl+D. */
export function duplicar(objeto, { nome, posicao, daIA = true } = {}) {
	const { editor } = estado;
	if (!objeto.parent || objeto === editor.scene || objeto.isCamera) throw new Error('Esse item não pode ser duplicado.');
	const copia = clonarComEsqueleto(objeto);
	copia.animations = objeto.animations;
	copia.userData = structuredClone(objeto.userData);
	copia.name = nome ?? `${objeto.name}_copia`;
	copia.position.copy(mesclar(objeto.position.clone().add(new THREE.Vector3(1, 0, 0)), posicao));
	const ui = copia.userData.ui;
	if (ui) {
		// Na interface, a cópia entra ao lado do original, dentro da mesma tela ou painel.
		copia.position.copy(objeto.position);
		if (ui.tipo !== 'tela') copia.userData.ui = { ...ui, x: (ui.x ?? 0) + 24, y: (ui.y ?? 0) + 24 };
		let n = 0;
		copia.traverse((o) => { if (o !== copia) o.name = `${o.name}_copia${n++ || ''}`; });
	}
	const comandos = [ui && objeto.parent !== editor.scene ? new AdicionarItem(editor, copia, objeto.parent) : new AddObjectCommand(editor, copia)];
	for (const script of editor.scripts[objeto.uuid] ?? []) comandos.push(new AddScriptCommand(editor, copia, { ...script }));
	executar(comandos, `duplicar ${objeto.name}`, daIA);
	editor.select(copia);
	return copia;
}

/** Uma linha por objeto: o bastante para escolher em qual mexer, gastando poucos tokens. */
function resumir(o, precisaDeId) {
	const d = o.userData;
	if (d.ui) {
		let itens = -1;
		o.traverse(() => itens++);
		return { nome: o.name, tipo: 'interface', itens, ...(precisaDeId ? { id: o.uuid } : {}) };
	}
	const tipo = o.geometry?.type === 'TerrenoGeometry' ? 'terreno' : o.geometry?.type === 'PlanetaGeometry' ? 'planeta' : d.agua ? 'agua' : d.particulas ? 'particulas ' + d.particulas.tipo : o.isLight ? 'luz' : o.isSprite ? 'sprite' : o.isMesh ? 'malha' : o.children.length ? 'modelo' : 'grupo';
	const r = { nome: o.name, tipo, pos: o.position.toArray().map((v) => Math.round(v * 100) / 100) };
	if (precisaDeId) r.id = o.uuid;
	if (!o.visible) r.visivel = false;
	if (d.fisica) r.fisica = d.fisica.tipo;
	if (d.vegetacao) r.vegetacao = true;
	if (d.clique) r.clique = d.clique.acao;
	const scripts = estado.editor.scripts[o.uuid];
	if (scripts?.length) r.scripts = scripts.map((s) => s.name);
	return r;
}

export default {
	ver_cena({ objeto, detalhes } = {}) {
		const { editor } = estado;
		if (objeto) return descrever(achar(objeto));
		const filhos = editor.scene.children;
		const nomes = filhos.map((o) => o.name);
		return {
			fase: estado.fase.id,
			principal: editor.scene.getObjectByProperty('uuid', editor.scene.userData.principal)?.name,
			selecionado: editor.selected?.name,
			...(editor.selector.selection.length > 1 ? { selecionados: editor.selector.selection.map((o) => o.name || o.uuid) } : {}),
			objetos: filhos.map((o, i) => (detalhes ? descrever(o) : resumir(o, nomes.indexOf(o.name) !== nomes.lastIndexOf(o.name) || !nomes[i]))),
		};
	},

	async ver_tela({ largura = 960, altura = 600, tela }) {
		const { editor } = estado;
		const pedida = tela ? telasDa(editor.scene).find((t) => t.name === tela || t.uuid === tela) : undefined;
		if (tela && !pedida) throw new Error(`Não há tela de interface "${tela}".`);
		const porCima = await desenhoInicial(editor.scene, largura, altura, pedida);
		const renderer = new THREE.WebGLRenderer({ antialias: true });
		try {
			renderer.setSize(largura, altura);
			const camera = editor.camera.clone();
			if (camera.isPerspectiveCamera) { camera.aspect = largura / altura; camera.updateProjectionMatrix(); }
			const cena = editor.scene;
			const fundo = cena.background;
			if (fundo === null) cena.background = new THREE.Color('#9a9a9a');
			// A água e a vegetação da prévia moram fora da cena: entram só para a foto.
			const aguas = [];
			cena.traverse((o) => { if (o.userData.agua && o.visible) aguas.push(o); });
			const superficies = aguas.map((o) => {
				const s = criarAguaDe(o, { mergulho: false });
				o.updateWorldMatrix(true, false);
				s.atualizar(cena, o.matrixWorld, 1);
				s.malha.matrixAutoUpdate = false;
				s.malha.matrix.copy(o.matrixWorld);
				s.malha.matrixWorld.copy(o.matrixWorld);
				return s;
			});
			const soDaFoto = new THREE.Scene();
			const plantas = [];
			for (const terreno of cena.children) {
				if (!terreno.userData.vegetacao || !terreno.visible || terreno.geometry?.type !== 'TerrenoGeometry') continue;
				const v = criarVegetacao(terreno.geometry, terreno.userData.vegetacao);
				terreno.updateWorldMatrix(true, false);
				v.grupo.matrixAutoUpdate = false;
				v.grupo.matrix.copy(terreno.matrixWorld);
				v.grupo.matrixWorldNeedsUpdate = true;
				plantas.push(v);
				soDaFoto.add(v.grupo);
			}
			if (plantas.length) {
				const { sol, ambiente } = luzesDaCena(cena);
				if (sol) { const copia = new THREE.DirectionalLight(sol.color, sol.intensity); sol.getWorldPosition(copia.position); sol.target.getWorldPosition(copia.target.position); soDaFoto.add(copia, copia.target); }
				if (ambiente) soDaFoto.add(new THREE.HemisphereLight(ambiente.color, ambiente.groundColor, ambiente.intensity));
			}
			for (const s of superficies) soDaFoto.add(s.malha);
			const tirar = () => { renderer.render(cena, camera); if (superficies.length || plantas.length) { renderer.autoClear = false; renderer.render(soDaFoto, camera); renderer.autoClear = true; } };
			try { return { imagem: fotografar(tirar, renderer.domElement, porCima) }; } finally { cena.background = fundo; superficies.forEach((s) => s.descartar()); plantas.forEach((v) => v.descartar()); }
		} finally {
			renderer.dispose();
			renderer.forceContextLoss();
		}
	},

	adicionar_objeto({ tipo, nome, posicao, escala, cor }) {
		const objeto = criarForma(tipo, cor);
		if (nome) objeto.name = nome;
		objeto.position.copy(mesclar(objeto.position, posicao));
		if (escala) objeto.scale.copy(mesclar(objeto.scale, escala));
		executar([new AddObjectCommand(estado.editor, objeto)], `adicionar ${objeto.name}`);
		return descrever(objeto);
	},

	alterar_objeto({ objeto: ref, posicao, rotacaoGraus, escala, nome, visivel, cor, noPlaneta }) {
		const { editor } = estado;
		const objeto = achar(ref);
		const comandos = [];
		if (posicao) comandos.push(new SetPositionCommand(editor, objeto, mesclar(objeto.position, posicao)));
		if (escala) comandos.push(new SetScaleCommand(editor, objeto, mesclar(objeto.scale, escala)));
		if (rotacaoGraus) {
			const atual = graus(objeto.rotation);
			const [x, y, z] = ['x', 'y', 'z'].map((e) => THREE.MathUtils.degToRad(rotacaoGraus[e] ?? atual[e]));
			comandos.push(new SetRotationCommand(editor, objeto, new THREE.Euler(x, y, z, objeto.rotation.order)));
		}
		if (nome !== undefined) comandos.push(new SetValueCommand(editor, objeto, 'name', nome));
		if (visivel !== undefined) comandos.push(new SetValueCommand(editor, objeto, 'visible', visivel));
		if (cor !== undefined) {
			if (!objeto.material?.color) throw new Error('Esse objeto não tem cor de material própria.');
			comandos.push(new SetMaterialColorCommand(editor, objeto, 'color', new THREE.Color(cor).getHex()));
		}
		if (noPlaneta) {
			const planeta = !ehPlaneta(objeto) && planetaDe(editor.scene, posicao ? mesclar(objeto.position, posicao) : objeto.position);
			if (!planeta) throw new Error('Não há planeta na cena para colocar esse objeto.');
			const lugar = emPeNoPlaneta(objeto, planeta, direcaoDe(noPlaneta.latitude, noPlaneta.longitude), noPlaneta.altura);
			comandos.push(new SetPositionCommand(editor, objeto, lugar.posicao), new SetRotationCommand(editor, objeto, new THREE.Euler().setFromQuaternion(lugar.rotacao, objeto.rotation.order)));
		}
		if (!comandos.length) throw new Error('Nada para alterar.');
		executar(comandos, `alterar ${objeto.name}`);
		return descrever(objeto);
	},

	duplicar_objeto({ objeto, nome, posicao }) {
		return descrever(duplicar(achar(objeto), { nome, posicao }));
	},

	remover_objeto({ objeto: ref }) {
		const objeto = achar(ref);
		executar([new RemoveObjectCommand(estado.editor, objeto)], `remover ${objeto.name}`);
		return { removido: objeto.name };
	},

	desfazer() {
		const { editor } = estado;
		const ultimo = editor.history.undos.at(-1);
		if (!ultimo) throw new Error('Não há nada para desfazer.');
		if (!comandosDaIA.has(ultimo)) throw new Error('A última mudança foi sua; não vou desfazer. Use Ctrl+Z no editor se quiser.');
		editor.undo();
		return { desfeito: ultimo.name };
	},
};
