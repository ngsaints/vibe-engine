// Menus do botão direito (lista Scene e vista 3D) e o componente de menu usado por outros painéis.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { RemoveObjectCommand } from '../../editor/js/commands/RemoveObjectCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, avisar, elemento, botao } from '../comum.js';
import { icone } from './tema.js';
import { duplicar, criarForma } from '../acoes/cena.js';
import { mudarFisica } from '../acoes/fisica.js';
import { definirPrincipal, mudarCamera } from '../acoes/camera.js';
import { ehTerreno } from '../runtime/terreno.js';
import { ehPlaneta, planetaDe, cimaEm, emPeNoPlaneta } from '../runtime/planeta.js';
import { assentar } from './atalhos.js';
import { agrupar, desagrupar, podeAgrupar, ehGrupoComFilhos, copiarParaIA, apagarSelecionados } from './selecao.js';
import { alternarCamera } from './camera.js';
import { alternarTerreno } from './terreno.js';
import { alternarEfeitos } from './efeitos.js';
import { alternarFases } from './fases.js';
import { novoScript } from './scripts.js';
import { alternarLuz } from './luz.js';
import { alternarHud } from './hud.js';
import { abrirAnimacao } from './animacao.js';
import { ehInterface } from '../runtime/hud.js';

let aberto = null;

export function fecharMenu() {
	aberto?.remove();
	aberto = null;
}

function posicionar(menu, x, y) {
	document.body.appendChild(menu);
	menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
	menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
}

/** itens: { icone, texto, acao, perigo, atalho } ou "-" para separar. */
export function abrirMenu(x, y, titulo, itens) {
	fecharMenu();
	const menu = elemento('div', 'me-vidro me-painel me-contexto');
	if (titulo) menu.append(elemento('div', 'me-contexto-titulo', titulo));
	for (const item of itens) {
		if (item === '-') { menu.append(elemento('div', 'me-separador')); continue; }
		const b = elemento('button', 'me-item' + (item.perigo ? ' me-item-perigo' : ''));
		b.type = 'button';
		b.append(icone(item.icone), elemento('span', 'me-item-texto', item.texto));
		if (item.atalho) b.append(elemento('span', 'me-detalhe', item.atalho));
		b.addEventListener('click', () => {
			fecharMenu();
			try { item.acao(x, y); } catch (e) { avisar(e.message, true); }
		});
		menu.append(b);
	}
	aberto = menu;
	posicionar(menu, x, y);
}

function perguntarNome(x, y, atual, salvar) {
	fecharMenu();
	const menu = elemento('form', 'me-vidro me-painel me-contexto');
	const campo = elemento('input', 'me-campo me-campo-cheio');
	campo.value = atual;
	const ok = botao('Renomear', () => {}, { classe: 'me-destaque me-largo' });
	ok.type = 'submit';
	menu.append(elemento('div', 'me-contexto-titulo', 'Novo nome'), campo, ok);
	menu.addEventListener('submit', (e) => {
		e.preventDefault();
		fecharMenu();
		if (campo.value.trim()) salvar(campo.value.trim());
	});
	aberto = menu;
	posicionar(menu, x, y);
	campo.select();
}

const abrirPainel = (classe, alternar) => () => { if (document.querySelector(classe)?.hidden) alternar(); };

function adicionar(tipo, ponto) {
	const { editor } = estado;
	const objeto = criarForma(tipo);
	const planeta = ponto && planetaDe(editor.scene, ponto);
	if (planeta) {
		const cima = cimaEm(planeta, ponto);
		if (objeto.isMesh) {
			const lugar = emPeNoPlaneta(objeto, planeta, cima);
			objeto.position.copy(lugar.posicao);
			objeto.quaternion.copy(lugar.rotacao);
		} else objeto.position.copy(ponto).addScaledVector(cima, 3);
	} else if (ponto) objeto.position.copy(ponto).y += objeto.isMesh ? 0.5 : 3;
	editor.execute(new AddObjectCommand(editor, objeto));
}

function menuDaCamera(x, y) {
	abrirMenu(x, y, 'Câmera', [
		{ icone: 'camera', texto: 'Configurar a câmera do jogo', acao: abrirPainel('.me-painel-camera', alternarCamera) },
		{ icone: 'olho', texto: 'Fixar o jogo nesta vista', acao: () => { mudarCamera({ tipo: 'fixa' }, false); avisar('A câmera do jogo ficou fixa nesta vista'); } },
		{ icone: 'janela', texto: 'Voltar a usar a vista do editor', acao: () => mudarCamera({ tipo: 'vista' }, false) },
	]);
}

/** O chão ou o terreno sob o cursor: além de adicionar ali, dá para escolher ou excluir o próprio chão. */
function opcoesDoChao(chao) {
	const { editor } = estado;
	if (!chao) return [];
	return ['-',
		{ icone: 'olho', texto: `Escolher "${chao.name}"`, acao: () => editor.select(chao) },
		{ icone: 'lixeira', texto: `Excluir "${chao.name}"`, perigo: true, acao: () => editor.execute(new RemoveObjectCommand(editor, chao)) }];
}

function menuDaCena(x, y, ponto, chao) {
	abrirMenu(x, y, 'Adicionar na fase', [
		{ icone: 'objeto', texto: 'Cubo', acao: () => adicionar('cubo', ponto) },
		{ icone: 'efeitos', texto: 'Esfera', acao: () => adicionar('esfera', ponto) },
		{ icone: 'mapa', texto: 'Plano', acao: () => adicionar('plano', ponto) },
		{ icone: 'luz', texto: 'Luz do sol', acao: () => adicionar('luz_direcional', ponto) },
		{ icone: 'lampada', texto: 'Lâmpada', acao: () => adicionar('luz_ponto', ponto) },
		{ icone: 'duplicar', texto: 'Grupo vazio', acao: () => adicionar('grupo', ponto) },
		'-',
		{ icone: 'luz', texto: 'Iluminação e clima', acao: abrirPainel('.me-painel-luz', alternarLuz) },
		{ icone: 'terreno', texto: 'Terreno', acao: abrirPainel('.me-painel-terreno', alternarTerreno) },
		{ icone: 'fogo', texto: 'Partículas', acao: () => setTimeout(alternarEfeitos) },
		{ icone: 'interface', texto: 'Interface (menus e placar)', acao: abrirPainel('.me-painel-hud', alternarHud) },
		'-',
		{ icone: 'camera', texto: 'Câmera do jogo', acao: abrirPainel('.me-painel-camera', alternarCamera) },
		{ icone: 'ajustes', texto: 'Fases e ajustes', acao: abrirPainel('.me-painel-fases', alternarFases) },
		...opcoesDoChao(chao),
	]);
}

/** Vários objetos escolhidos: o menu vale para todos. */
function menuDaSelecao(x, y) {
	const { editor } = estado;
	const n = editor.selector.selection.length;
	abrirMenu(x, y, `${n} objetos escolhidos`, [
		{ icone: 'agrupar', texto: 'Agrupar', atalho: 'Ctrl+G', acao: agrupar },
		{ icone: 'desagrupar', texto: 'Desfazer o grupo', atalho: 'Ctrl+Shift+G', acao: desagrupar },
		{ icone: 'copiar_ia', texto: 'Copiar para a IA', atalho: 'Alt+C', acao: copiarParaIA },
		'-',
		{ icone: 'lixeira', texto: `Excluir ${n} objetos`, atalho: 'Del', perigo: true, acao: apagarSelecionados }]);
}

function menuDoObjeto(x, y, objeto) {
	const { editor } = estado;
	editor.select(objeto);
	const raiz = objeto.parent === editor.scene;
	const solido = raiz && !objeto.isLight && !objeto.isCamera && !ehInterface(objeto);
	const itens = [
		ehInterface(objeto) ? { icone: 'interface', texto: 'Editar a interface', acao: abrirPainel('.me-painel-hud', alternarHud) } : { icone: 'olho', texto: 'Focar', atalho: 'F', acao: () => editor.focus(objeto) },
		{ icone: 'editar', texto: 'Renomear', acao: () => perguntarNome(x, y, objeto.name, (nome) => editor.execute(new SetValueCommand(editor, objeto, 'name', nome))) },
		{ icone: 'duplicar', texto: 'Duplicar', atalho: 'Ctrl+D', acao: () => duplicar(objeto, { daIA: false }) },
		{ icone: 'codigo', texto: 'Novo script', acao: () => novoScript(objeto) },
		...(podeAgrupar(objeto) ? [{ icone: 'agrupar', texto: 'Agrupar', atalho: 'Ctrl+G', acao: () => agrupar({ aceitarUm: true }) }] : []),
		...(ehGrupoComFilhos(objeto) ? [{ icone: 'desagrupar', texto: 'Desfazer o grupo', atalho: 'Ctrl+Shift+G', acao: desagrupar }] : []),
		{ icone: 'copiar_ia', texto: 'Copiar para a IA', atalho: 'Alt+C', acao: copiarParaIA },
		...(ehInterface(objeto) ? [] : [{ icone: 'animar', texto: 'Animar', acao: () => abrirAnimacao(objeto) }]),
	];
	if (solido) {
		itens.push('-');
		if (ehTerreno(objeto) || ehPlaneta(objeto)) itens.push({ icone: 'terreno', texto: 'Esculpir e pintar', acao: abrirPainel('.me-painel-terreno', alternarTerreno) });
		else {
			itens.push(
				{ icone: 'personagem', texto: 'Definir como personagem principal', acao: () => definirPrincipal(objeto, false) },
				{ icone: 'fisica', texto: 'Física: chão ou parede', acao: () => mudarFisica(objeto, { tipo: 'fixo' }, false) },
				{ icone: 'baixo', texto: 'Física: cai e é empurrado', acao: () => mudarFisica(objeto, { tipo: 'dinamico' }, false) },
				{ icone: 'fechar', texto: 'Sem física', acao: () => mudarFisica(objeto, { tipo: 'nenhuma' }, false) },
				{ icone: 'aplanar', texto: 'Assentar no chão', atalho: 'End', acao: () => assentar(objeto) });
		}
	}
	itens.push('-', { icone: 'lixeira', texto: 'Excluir', atalho: 'Del', perigo: true, acao: () => editor.execute(new RemoveObjectCommand(editor, objeto)) });
	abrirMenu(x, y, objeto.name || objeto.type, itens);
}

function menuPara(x, y, objeto, ponto, chao) {
	const { editor } = estado;
	if (objeto && editor.selector.selection.length > 1 && editor.selector.selection.includes(objeto)) menuDaSelecao(x, y);
	else if (objeto === editor.camera) menuDaCamera(x, y);
	else if (!objeto || objeto === editor.scene) menuDaCena(x, y, ponto, chao);
	else menuDoObjeto(x, y, objeto);
}

export function montarMenus() {
	const { editor } = estado;
	window.addEventListener('pointerdown', (e) => { if (aberto && !aberto.contains(e.target)) fecharMenu(); }, true);
	window.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharMenu(); }, true);
	// O menu do navegador nunca aparece junto: o do editor abre sob o cursor e o clique direito acaba nele,
	// fora da vista 3D. Só os campos de texto mantêm o menu normal (copiar e colar).
	window.addEventListener('contextmenu', (e) => {
		const alvo = e.target;
		if (alvo instanceof HTMLElement && (alvo.isContentEditable || ['INPUT', 'TEXTAREA'].includes(alvo.tagName))) return;
		e.preventDefault();
	}, true);

	// Lista "Scene": cada linha guarda o id numérico do objeto.
	document.getElementById('sidebar').addEventListener('contextmenu', (e) => {
		const lista = e.target.closest('#outliner');
		if (!lista) return;
		e.preventDefault();
		const linha = e.target.closest('.option');
		const id = Number(linha?.value);
		const objeto = !linha ? null : id === editor.camera.id ? editor.camera : id === editor.scene.id ? editor.scene : editor.scene.getObjectById(id);
		menuPara(e.clientX, e.clientY, objeto);
	});

	// Vista 3D: o botão direito também voa e arrasta, então o menu só abre num clique parado.
	const area = document.getElementById('viewport');
	let inicio = null;
	area.addEventListener('contextmenu', (e) => e.preventDefault());
	window.addEventListener('pointerdown', (e) => {
		inicio = e.button === 2 && e.target.tagName === 'CANVAS' && area.contains(e.target) && !estado.jogando ? { x: e.clientX, y: e.clientY, quando: performance.now() } : null;
	}, true);
	window.addEventListener('pointerup', (e) => {
		if (e.button !== 2 || !inicio) return;
		const parado = Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 5 && performance.now() - inicio.quando < 400;
		inicio = null;
		if (!parado) return;
		const r = area.getBoundingClientRect();
		const raio = new THREE.Raycaster();
		raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), editor.viewportCamera);
		const toque = raio.intersectObjects(editor.scene.children, true).find((i) => i.object.isMesh || i.object.isSprite);
		let objeto = toque?.object;
		while (objeto?.parent && objeto.parent !== editor.scene) objeto = objeto.parent;
		const ponto = toque?.point ?? raio.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
		// Sobre o chão ou o terreno, oferece adicionar ali; sobre um objeto, as opções dele.
		const eChao = objeto && (ehTerreno(objeto) || ehPlaneta(objeto) || objeto.name === 'chao');
		menuPara(e.clientX, e.clientY, eChao ? null : objeto, ponto, eChao ? objeto : null);
	}, true);
}
