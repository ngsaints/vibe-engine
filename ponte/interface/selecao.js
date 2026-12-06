// Seleção e organização da vista: caixa de seleção (Shift + arrastar), agrupar e desagrupar, botões de
// desfazer e refazer, e "copiar para a IA" (diz à IA qual objeto é, onde ele está e como chamá-lo).
// O editor já escolhe vários objetos com Shift + clique (editor.selector); aqui entram os extras.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { MoveObjectCommand } from '../../editor/js/commands/MoveObjectCommand.js';
import { RemoveObjectCommand } from '../../editor/js/commands/RemoveObjectCommand.js';
import { SetPositionCommand } from '../../editor/js/commands/SetPositionCommand.js';
import { SetRotationCommand } from '../../editor/js/commands/SetRotationCommand.js';
import { SetScaleCommand } from '../../editor/js/commands/SetScaleCommand.js';
import { estado, avisar, elemento, botao, executar } from '../comum.js';
import { ICONES } from './tema.js';

// Ícones no mesmo traço dos de tema.js (grade de 24, traço 1.75).
const svg = (conteudo) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${conteudo}</svg>`;
Object.assign(ICONES, {
	refazer: svg('<path d="m16 6 4 4-4 4M20 10H10a5.500 5.500 0 0 0 0 11h3"/>'),
	agrupar: svg('<rect x="3" y="3" width="18" height="18" rx="3" stroke-dasharray="3 3"/><rect x="7" y="7" width="4" height="4" rx=".8"/><rect x="13" y="13" width="4" height="4" rx=".8"/>'),
	desagrupar: svg('<rect x="3.500" y="3.500" width="7" height="7" rx="1.500"/><rect x="13.500" y="13.500" width="7" height="7" rx="1.500"/><path d="M14 6.500h4.500V11M10 17.500H5.500V13"/>'),
	copiar_ia: svg('<rect x="5.500" y="4.500" width="13" height="16" rx="2.500"/><path d="M9 4.500V3.500h6v1"/><path d="M12 9.500c.4 2 1.400 3 3 3.200-1.600.300-2.600 1.300-3 3.300-.4-2-1.400-3-3-3.300 1.600-.200 2.600-1.200 3-3.200z"/>'),
});

const ESTILO = `
.me-selecao { position: absolute; right: 200px; top: 46px; z-index: 5; display: flex; align-items: center; gap: 2px; padding: 3px; border-radius: var(--me-raio); }
.me-selecao .me-botao:disabled { opacity: 0.35; pointer-events: none; }
.me-selecao .me-separador { width: 1px; align-self: stretch; margin: 4px 3px; background: var(--me-linha); }
.me-caixa-de-selecao { position: absolute; z-index: 6; pointer-events: none; box-sizing: border-box; border: 1.5px solid var(--me-destaque); background: var(--me-destaque-suave); }
.me-caixa-de-selecao.me-cruzando { border-style: dashed; border-color: var(--me-verde); }
`;

const ehRelevo = (o) => o.geometry?.type === 'TerrenoGeometry' || o.geometry?.type === 'PlanetaGeometry';
const selecionados = () => estado.editor.selector.selection.slice();
/** Sem os objetos cujo pai também está na lista: eles andam junto com o pai. */
const raizes = (lista) => lista.filter((o) => { for (let p = o.parent; p; p = p.parent) if (lista.includes(p)) return false; return true; });
const nomeUnico = (base) => {
	let n = 1;
	while (estado.editor.scene.getObjectByName(n === 1 ? base : `${base}_${n}`)) n++;
	return n === 1 ? base : `${base}_${n}`;
};

/** Por que este objeto não pode entrar num grupo (a física, as luzes e o terreno só valem na raiz da fase). */
function motivoDeNaoAgrupar(objeto) {
	const { scene } = estado.editor;
	if (objeto.userData.ui) return 'itens da interface do jogo ficam na própria tela';
	if (objeto.isCamera || objeto.isLight) return 'luzes e câmeras ficam soltas na fase';
	if (ehRelevo(objeto)) return 'terrenos e planetas ficam soltos na fase';
	if (objeto.uuid === scene.userData.principal) return 'o personagem principal fica solto na fase';
	if (objeto.userData.fisica?.tipo) return 'a física só vale para objetos soltos na fase';
	return null;
}

/** Posição, rotação e escala de "objeto" para ele ficar parado no mesmo lugar do mundo dentro de "pai". */
function transformarPara(objeto, pai, mundo) {
	pai.updateWorldMatrix(true, false);
	const local = new THREE.Matrix4().copy(pai.matrixWorld).invert().multiply(mundo);
	const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3();
	local.decompose(p, q, e);
	return [new SetPositionCommand(estado.editor, objeto, p), new SetRotationCommand(estado.editor, objeto, new THREE.Euler().setFromQuaternion(q, objeto.rotation.order)), new SetScaleCommand(estado.editor, objeto, e)];
}

/** Dá para pôr este objeto num grupo? (um objeto sozinho também vale: o grupo vira o "pai" dele) */
export const podeAgrupar = (objeto) => !!objeto.parent && !motivoDeNaoAgrupar(objeto);
/** É um grupo com coisas dentro, que desagrupar solta? */
export const ehGrupoComFilhos = (o) => o.isGroup && o.children.length > 0 && !!o.parent && !o.userData.ui && !ehRelevo(o) && !o.userData.agua && !o.userData.particulas;

/** aceitarUm: o menu do objeto agrupa um só; o atalho e os botões pedem dois ou mais. */
export function agrupar({ aceitarUm = false } = {}) {
	const { editor } = estado;
	const itens = raizes(selecionados()).filter((o) => o.parent);
	if (itens.length < (aceitarUm === true ? 1 : 2)) return avisar('Escolha dois ou mais objetos (Shift + clique ou Shift + arrastar) para agrupar.', true);
	const proibido = itens.map((o) => [o, motivoDeNaoAgrupar(o)]).find(([, motivo]) => motivo);
	if (proibido) return avisar(`"${proibido[0].name}" não entra em grupo: ${proibido[1]}.`, true);
	const caixa = new THREE.Box3();
	for (const o of itens) caixa.expandByObject(o, true);
	const centro = caixa.getCenter(new THREE.Vector3());
	centro.y = caixa.min.y; // o ponto de apoio do grupo é a base
	const grupo = new THREE.Group();
	grupo.name = nomeUnico('grupo');
	grupo.position.copy(centro);
	grupo.updateWorldMatrix(true, false);
	const mundos = itens.map((o) => { o.updateWorldMatrix(true, false); return o.matrixWorld.clone(); });
	const comandos = [new AddObjectCommand(editor, grupo)];
	itens.forEach((o, i) => comandos.push(new MoveObjectCommand(editor, o, grupo), ...transformarPara(o, grupo, mundos[i])));
	executar(comandos, `agrupar ${itens.length} objetos`, false);
	editor.selector.setSelection([grupo]);
	avisar(itens.length === 1 ? `"${itens[0].name}" agora está dentro de "${grupo.name}" (Ctrl+Shift+G desfaz o grupo)` : `${itens.length} objetos agrupados em "${grupo.name}" (Ctrl+Shift+G desfaz o grupo)`);
}

export function desagrupar() {
	const { editor } = estado;
	const grupos = raizes(selecionados()).filter(ehGrupoComFilhos);
	if (!grupos.length) return avisar('Escolha um grupo para desfazer.', true);
	const comandos = [], soltos = [];
	for (const grupo of grupos) {
		const pai = grupo.parent;
		grupo.updateWorldMatrix(true, true);
		for (const filho of [...grupo.children]) {
			filho.updateWorldMatrix(true, false);
			comandos.push(new MoveObjectCommand(editor, filho, pai, grupo), ...transformarPara(filho, pai, filho.matrixWorld.clone()));
			soltos.push(filho);
		}
		comandos.push(new RemoveObjectCommand(editor, grupo));
	}
	executar(comandos, 'desagrupar', false);
	editor.selector.setSelection(soltos);
	avisar(`${soltos.length} objetos soltos`);
}

export function apagarSelecionados() {
	const itens = raizes(selecionados()).filter((o) => o.parent);
	if (!itens.length) return;
	executar(itens.map((o) => new RemoveObjectCommand(estado.editor, o)), `apagar ${itens.length} objetos`, false);
	estado.editor.selector.setSelection([]);
}

function selecionarTudo() {
	const { editor } = estado;
	editor.selector.setSelection(editor.scene.children.filter((o) => o.visible && !o.userData.ui && !o.isCamera && !o.isLight));
}

// ---------- copiar para a IA ----------

const arred = (v) => Math.round(v * 100) / 100;
const trio = (a, b, c) => `${arred(a)}, ${arred(b)}, ${arred(c)}`;
function tipoDe(o) {
	if (o.userData.ui) return 'interface do jogo';
	if (o.geometry?.type === 'TerrenoGeometry') return 'terreno';
	if (o.geometry?.type === 'PlanetaGeometry') return 'planeta';
	if (o.userData.agua) return 'água';
	if (o.userData.particulas) return `partículas (${o.userData.particulas.tipo ?? 'efeito'})`;
	if (o.isLight) return 'luz';
	if (o.isMesh) return 'malha';
	if (o.isGroup) return o.children.length ? 'grupo ou modelo' : 'grupo vazio';
	return o.type;
}

/** O texto que se cola na conversa com a IA: qual é o objeto, onde está na fase e como chamá-lo. */
export function descreverParaIA(objetos = selecionados()) {
	const { editor } = estado;
	if (!objetos.length) return null;
	const nomes = new Map();
	editor.scene.traverse((o) => nomes.set(o.name, (nomes.get(o.name) ?? 0) + 1));
	const linhas = [`Vibe Engine · jogo "${estado.jogo?.nome ?? '?'}" · fase "${estado.fase?.nome ?? '?'}" (${estado.fase?.id ?? '?'})`];
	for (const o of objetos.slice(0, 12)) {
		const caminho = [];
		for (let p = o; p && p !== editor.scene; p = p.parent) caminho.unshift(p.name || p.type);
		const unico = !!o.name && nomes.get(o.name) === 1;
		const scripts = editor.scripts[o.uuid]?.map((s) => s.name) ?? [];
		const extras = [o.userData.fisica?.tipo && `física: ${o.userData.fisica.tipo}`, scripts.length && `scripts: ${scripts.join(', ')}`, o.uuid === editor.scene.userData.principal && 'personagem principal', !o.visible && 'escondido', o.children.length && `${o.children.length} filhos`].filter(Boolean);
		const e = new THREE.Euler().setFromQuaternion(o.quaternion);
		linhas.push(
			`• ${o.name || '(sem nome)'} — ${tipoDe(o)}`,
			`  onde: Cena > ${caminho.join(' > ')}`,
			`  posição (m): ${trio(o.position.x, o.position.y, o.position.z)} · rotação (°): ${trio(THREE.MathUtils.radToDeg(e.x), THREE.MathUtils.radToDeg(e.y), THREE.MathUtils.radToDeg(e.z))} · escala: ${trio(o.scale.x, o.scale.y, o.scale.z)}`,
			...(extras.length ? [`  ${extras.join(' · ')}`] : []),
			`  id: ${o.uuid}  → para a IA: objeto="${unico ? o.name : o.uuid}"${unico ? '' : ' (o nome se repete: use o id)'}`);
	}
	if (objetos.length > 12) linhas.push(`… e mais ${objetos.length - 12} objetos selecionados`);
	return linhas.join('\n');
}

export async function copiarParaIA() {
	const texto = descreverParaIA();
	if (!texto) return avisar('Escolha um objeto para copiar as informações dele para a IA.', true);
	try {
		await navigator.clipboard.writeText(texto);
	} catch {
		const area = elemento('textarea');
		area.value = texto;
		document.body.appendChild(area);
		area.select();
		document.execCommand('copy');
		area.remove();
	}
	const n = selecionados().length;
	avisar(n > 1 ? `Informações de ${n} objetos copiadas: cole na conversa com a IA` : 'Informações copiadas: cole na conversa com a IA');
}

// ---------- caixa de seleção ----------

/** O retângulo (em pixels da vista) que o objeto ocupa na tela, ou null se estiver atrás da câmera. */
function retangulo(objeto, camera, largura, altura) {
	const caixa = new THREE.Box3().setFromObject(objeto, true);
	if (caixa.isEmpty()) caixa.expandByPoint(objeto.getWorldPosition(new THREE.Vector3()));
	const v = new THREE.Vector3();
	let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
	for (let i = 0; i < 8; i++) {
		v.set(i & 1 ? caixa.max.x : caixa.min.x, i & 2 ? caixa.max.y : caixa.min.y, i & 4 ? caixa.max.z : caixa.min.z);
		if (camera.isPerspectiveCamera && v.clone().applyMatrix4(camera.matrixWorldInverse).z >= 0) return null;
		v.project(camera);
		const x = (v.x * 0.5 + 0.5) * largura, y = (-v.y * 0.5 + 0.5) * altura;
		minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
	}
	return { minX, minY, maxX, maxY };
}

function montarCaixa(area, voo) {
	const { editor } = estado;
	const caixa = elemento('div', 'me-caixa-de-selecao');
	caixa.hidden = true;
	area.appendChild(caixa);
	let inicio = null;

	const retanguloDaCaixa = (e) => {
		const r = area.getBoundingClientRect();
		const x = e.clientX - r.left, y = e.clientY - r.top;
		return { minX: Math.min(inicio.x, x), maxX: Math.max(inicio.x, x), minY: Math.min(inicio.y, y), maxY: Math.max(inicio.y, y), paraEsquerda: x < inicio.x };
	};

	area.addEventListener('pointerdown', (e) => {
		if (!e.shiftKey || e.button !== 0 || e.target.tagName !== 'CANVAS' || estado.jogando || voo.livre) return;
		e.stopPropagation();
		e.preventDefault();
		e.target.setPointerCapture(e.pointerId);
		const r = area.getBoundingClientRect();
		inicio = { x: e.clientX - r.left, y: e.clientY - r.top, moveu: false, aoSoltar: e.ctrlKey || e.metaKey };
	}, true);

	area.addEventListener('pointermove', (e) => {
		if (!inicio) return;
		e.stopPropagation();
		const c = retanguloDaCaixa(e);
		if (!inicio.moveu && c.maxX - c.minX < 4 && c.maxY - c.minY < 4) return;
		inicio.moveu = true;
		caixa.hidden = false;
		Object.assign(caixa.style, { left: c.minX + 'px', top: c.minY + 'px', width: c.maxX - c.minX + 'px', height: c.maxY - c.minY + 'px' });
		caixa.classList.toggle('me-cruzando', c.paraEsquerda);
	}, true);

	area.addEventListener('pointerup', (e) => {
		if (!inicio) return;
		const { moveu, aoSoltar } = inicio;
		const c = retanguloDaCaixa(e);
		inicio = null;
		caixa.hidden = true;
		if (!moveu) {
			// Shift + clique sem arrastar: o editor decide (alterna o objeto na seleção)
			return editor.signals.intersectionsDetected.dispatch(editor.selector.getPointerIntersects(new THREE.Vector2((e.clientX - area.getBoundingClientRect().left) / area.clientWidth, (e.clientY - area.getBoundingClientRect().top) / area.clientHeight), editor.viewportCamera), true);
		}
		e.stopPropagation();
		const camera = editor.viewportCamera, largura = area.clientWidth, altura = area.clientHeight;
		camera.updateMatrixWorld();
		// Como nos programas de CAD: da esquerda para a direita só entra o que está inteiro dentro da caixa;
		// da direita para a esquerda, entra tudo o que ela toca.
		const achados = editor.scene.children.filter((o) => {
			if (!o.visible || o.userData.ui || o.isCamera || o.isLight) return false; // luzes se escolhem com o clique
			const r = retangulo(o, camera, largura, altura);
			if (!r) return false;
			const dentro = r.minX >= c.minX && r.maxX <= c.maxX && r.minY >= c.minY && r.maxY <= c.maxY;
			const toca = r.maxX >= c.minX && r.minX <= c.maxX && r.maxY >= c.minY && r.minY <= c.maxY;
			return c.paraEsquerda ? toca && !ehRelevo(o) : dentro;
		});
		const final = aoSoltar ? [...new Set([...selecionados(), ...achados])] : achados;
		editor.selector.setSelection(final);
		if (achados.length) avisar(`${achados.length} ${achados.length === 1 ? 'objeto escolhido' : 'objetos escolhidos'}: Ctrl+G agrupa, Alt+C copia para a IA`);
	}, true);
	window.addEventListener('blur', () => { inicio = null; caixa.hidden = true; });
}

// ---------- barra e atalhos ----------

export function montarSelecao(voo) {
	const { editor } = estado;
	const area = document.getElementById('viewport');
	const estilo = document.createElement('style');
	estilo.textContent = ESTILO;
	document.head.appendChild(estilo);

	const desfazer = botao('', () => editor.undo(), { classe: 'me-quadrado', icone: 'desfazer', titulo: 'Desfazer (Ctrl+Z)' });
	const refazer = botao('', () => editor.redo(), { classe: 'me-quadrado', icone: 'refazer', titulo: 'Refazer (Ctrl+Shift+Z)' });
	const juntar = botao('', agrupar, { classe: 'me-quadrado', icone: 'agrupar', titulo: 'Agrupar os objetos escolhidos (Ctrl+G)' });
	const soltar = botao('', desagrupar, { classe: 'me-quadrado', icone: 'desagrupar', titulo: 'Desfazer o grupo (Ctrl+Shift+G)' });
	const copiar = botao('', copiarParaIA, { classe: 'me-quadrado', icone: 'copiar_ia', titulo: 'Copiar as informações do objeto para a IA (Alt+C)' });
	const barra = elemento('div', 'me-vidro me-selecao');
	barra.append(desfazer, refazer, elemento('span', 'me-separador'), juntar, soltar, elemento('span', 'me-separador'), copiar);
	area.appendChild(barra);

	function atualizar() {
		const { undos, redos } = editor.history;
		const escolhidos = selecionados();
		desfazer.disabled = !undos.length;
		refazer.disabled = !redos.length;
		juntar.disabled = raizes(escolhidos).length < 2;
		soltar.disabled = !escolhidos.some((o) => o.isGroup && o.children.length && !o.userData.ui && !o.userData.agua && !o.userData.particulas && !ehRelevo(o));
		copiar.disabled = !escolhidos.length;
	}
	const s = editor.signals;
	for (const sinal of [s.historyChanged, s.objectSelected, s.sceneGraphChanged, s.objectAdded, s.objectRemoved]) sinal.add(atualizar);
	atualizar();
	s.startPlayer.add(() => (barra.hidden = true));
	s.stopPlayer.add(() => { barra.hidden = false; atualizar(); });

	montarCaixa(area, voo);

	const digitando = (alvo) => alvo instanceof HTMLElement && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName));
	window.addEventListener('keydown', (e) => {
		if (!e.isTrusted || estado.jogando || digitando(e.target)) return;
		const ctrl = e.ctrlKey || e.metaKey;
		const consumir = () => { e.preventDefault(); e.stopImmediatePropagation(); };
		if (ctrl && e.code === 'KeyG') { consumir(); return e.shiftKey ? desagrupar() : agrupar(); }
		if (e.altKey && e.code === 'KeyC') { consumir(); return copiarParaIA(); }
		if (ctrl && !e.shiftKey && e.code === 'KeyA') { consumir(); return selecionarTudo(); }
		if ((e.code === 'Delete' || e.code === 'Backspace') && selecionados().length > 1) { consumir(); return apagarSelecionados(); }
	}, true);
}
