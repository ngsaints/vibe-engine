// Estado compartilhado da ponte e utilidades usadas pelas ações e pela interface.
import * as THREE from 'three';
import { ICONES } from './interface/tema.js';
import { MultiCmdsCommand } from '../editor/js/commands/MultiCmdsCommand.js';
import { SetValueCommand } from '../editor/js/commands/SetValueCommand.js';

export const estado = { editor: null, ativo: false, jogando: false, fase: null, jogo: null }; // jogo: o projeto aberto { id, nome }
const ouvintesDeFases = [];
export const aoMudarFases = { ouvir: (fn) => ouvintesDeFases.push(fn), avisar: () => ouvintesDeFases.forEach((fn) => fn()) };
export const comandosDaIA = new WeakSet();
export const consoleBuffer = [];

function registrar(nivel, partes) {
	consoleBuffer.push({ nivel, texto: partes.map((p) => (p instanceof Error ? p.stack || p.message : typeof p === 'string' ? p : JSON.stringify(p))).join(' ').slice(0, 1000) });
	if (consoleBuffer.length > 200) consoleBuffer.shift();
}
for (const nivel of ['log', 'warn', 'error']) {
	const original = console[nivel].bind(console);
	console[nivel] = (...partes) => { try { registrar(nivel, partes); } catch { /* valor não serializável */ } original(...partes); };
}
window.addEventListener('error', (e) => registrar('error', [e.error ?? e.message]));
window.addEventListener('unhandledrejection', (e) => registrar('error', [e.reason]));

let faixa, sumir;
export function avisar(texto, erro = false, acao) { // acao: { rotulo, fazer }
	if (!faixa) document.body.appendChild((faixa = elemento('div')));
	faixa.className = 'me-vidro me-aviso' + (erro ? ' me-erro' : '') + (acao ? ' me-com-acao' : '');
	faixa.textContent = texto;
	if (acao) faixa.append(botao(acao.rotulo, acao.fazer, { classe: 'me-destaque' }));
	faixa.hidden = false;
	clearTimeout(sumir);
	if (!erro) sumir = setTimeout(() => (faixa.hidden = true), 2500);
}

export async function chamar(caminho, corpo) {
	const resposta = await fetch(caminho, corpo === undefined ? {} : { method: 'POST', headers: { 'x-meu-editor': '1', 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
	const dados = await resposta.json();
	if (!dados.ok) throw new Error(dados.erro);
	return dados;
}

/**
 * Troca o que está na vista sem desenhar pela metade. Os sombreadores são preparados antes, em segundo plano:
 * a tela continua com a fase anterior e responde, em vez de congelar.
 */
export async function trocarCena(carregar) {
	const { editor } = estado;
	editor.carregando = true;
	try {
		await carregar();
		const preparo = editor.renderizador?.compileAsync?.(editor.scene, editor.viewportCamera);
		if (preparo) await Promise.race([preparo, new Promise((ok) => setTimeout(ok, 20000))]).catch((e) => console.warn(e.message));
	} finally {
		editor.carregando = false;
		editor.signals.cameraChanged.dispatch(editor.camera);
	}
}

/** Aparência sempre por classes de interface/tema.css, nunca por estilo solto. */
export function elemento(tag, classe = '', texto) {
	const e = document.createElement(tag);
	if (classe) e.className = classe;
	if (texto !== undefined) e.textContent = texto;
	return e;
}

/** icone: nome em interface/tema.js (ICONES). */
export function definirBotao(b, texto, icone) {
	b.replaceChildren();
	if (icone) b.insertAdjacentHTML('afterbegin', ICONES[icone]);
	if (texto) b.append(elemento('span', 'me-rotulo', texto));
}

export function botao(texto, aoClicar, { classe = '', icone, titulo } = {}) {
	const b = elemento('button', ('me-botao ' + classe).trim());
	b.type = 'button';
	definirBotao(b, texto, icone);
	if (titulo) b.title = b.dataset.dica = titulo; // a barra do topo troca o title pela dica desenhada
	if (titulo || !texto) b.setAttribute('aria-label', titulo ?? icone);
	b.addEventListener('click', () => { b.blur(); aoClicar(); }); // sem foco: Espaço no jogo não reaciona o botão
	return b;
}

/** O "x" dos painéis flutuantes, sempre no canto de cima. */
export const botaoFechar = (fechar) => botao('', fechar, { classe: 'me-quadrado me-mais', icone: 'fechar', titulo: 'Fechar' });

const laterais = new Map(); // painel -> função que o fecha
/** Os painéis grandes ocupam o mesmo canto: abrir um fecha os outros, para não ficarem empilhados. */
export function painelLateral(painel, alternar) {
	laterais.set(painel, alternar);
	new MutationObserver(() => {
		if (!painel.hidden) for (const [outro, fechar] of laterais) if (outro !== painel && !outro.hidden) fechar();
	}).observe(painel, { attributes: true, attributeFilter: ['hidden'] });
}

export const arred = (v) => Math.round(v * 1000) / 1000;
export const vetor = (v) => ({ x: arred(v.x), y: arred(v.y), z: arred(v.z) });
export const graus = (r) => ({ x: arred(THREE.MathUtils.radToDeg(r.x)), y: arred(THREE.MathUtils.radToDeg(r.y)), z: arred(THREE.MathUtils.radToDeg(r.z)) });
export const mesclar = (atual, parcial = {}) => new THREE.Vector3(parcial.x ?? atual.x, parcial.y ?? atual.y, parcial.z ?? atual.z);

export function achar(ref) {
	const { editor } = estado;
	const porId = editor.scene.getObjectByProperty('uuid', ref);
	if (porId) return porId;
	const iguais = [];
	editor.scene.traverse((o) => { if (o !== editor.scene && o.name === ref) iguais.push(o); });
	if (iguais.length === 1) return iguais[0];
	if (iguais.length > 1) throw new Error(`Há ${iguais.length} objetos chamados "${ref}". Use o id: ${iguais.map((o) => o.uuid).join(', ')}`);
	throw new Error(`Objeto "${ref}" não encontrado.`);
}

/** Telas e itens da interface do jogo: o que importa são os dados, não a posição 3D. */
function descreverInterface(objeto) {
	const info = { id: objeto.uuid, nome: objeto.name, ...objeto.userData.ui };
	if (!objeto.visible) info.visivel = false;
	const scripts = estado.editor.scripts[objeto.uuid];
	if (scripts?.length) info.scripts = scripts.map((s) => s.name);
	if (objeto.children.length) info.itens = objeto.children.map(descreverInterface);
	return info;
}

export function descrever(objeto, nivel = 0) {
	if (objeto.userData.ui) return descreverInterface(objeto);
	const info = { id: objeto.uuid, nome: objeto.name, tipo: objeto.type, posicao: vetor(objeto.position), rotacaoGraus: graus(objeto.rotation), escala: vetor(objeto.scale) };
	if (!objeto.visible) info.visivel = false;
	const scripts = estado.editor.scripts[objeto.uuid];
	if (scripts?.length) info.scripts = scripts.map((s) => s.name);
	if (objeto.animations?.length) info.animacoes = objeto.animations.map((a) => a.name);
	if (objeto.userData.fisica) info.fisica = objeto.userData.fisica;
	if (objeto.userData.sprite) info.sprite = objeto.userData.sprite;
	for (const chave of ['textura', 'controle', 'animacao', 'movimento', 'particulas', 'agua', 'clique']) if (objeto.userData[chave]) info[chave] = objeto.userData[chave];
	if (objeto.geometry?.type === 'TerrenoGeometry') { const { largura, profundidade } = objeto.geometry.dados; info.terreno = { largura, profundidade }; }
	if (objeto.userData.vegetacao) info.vegetacao = true;
	if (objeto.geometry?.type === 'PlanetaGeometry') info.planeta = { raio: objeto.geometry.dados.raio };
	if (objeto.children.length) {
		if (nivel < 1) info.filhos = objeto.children.map((f) => descrever(f, nivel + 1));
		else { let n = -1; objeto.traverse(() => n++); info.objetosInternos = n; }
	}
	return info;
}

/** Executa no histórico do editor. Com daIA, a mudança fica marcada e pode ser desfeita pela IA. */
export function executar(comandos, titulo, daIA = true) {
	const { editor } = estado;
	const comando = comandos.length === 1 ? comandos[0] : new MultiCmdsCommand(editor, comandos);
	comando.updatable = false; // nunca funde com outra ação do histórico
	editor.execute(comando, daIA ? `IA: ${titulo}` : titulo);
	if (daIA) comandosDaIA.add(comando);
}

export function definirDado(objeto, chave, valor, daIA = true) {
	const dados = { ...objeto.userData };
	if (valor === undefined) delete dados[chave];
	else dados[chave] = valor;
	executar([new SetValueCommand(estado.editor, objeto, 'userData', dados)], `${chave} de ${objeto.name}`, daIA);
}

/** Envia um arquivo do computador para o Conteúdo e devolve o nome salvo. */
export async function enviarAsset(arquivo) {
	const resposta = await fetch('/api/assets?nome=' + encodeURIComponent(arquivo.name), { method: 'POST', headers: { 'x-meu-editor': '1' }, body: arquivo });
	const dados = await resposta.json();
	if (!dados.ok) throw new Error(dados.erro);
	return dados.nome;
}

export const urlAsset = (arquivo) => '/assets/' + encodeURIComponent(arquivo);
