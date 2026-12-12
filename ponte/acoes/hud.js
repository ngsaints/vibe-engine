// Ações do grupo "hud" (registro: compartilhado/acoes.mjs): interface do jogo (menus e placar).
// O painel do editor (interface/hud.js) usa as mesmas funções.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { RemoveObjectCommand } from '../../editor/js/commands/RemoveObjectCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { MoveObjectCommand } from '../../editor/js/commands/MoveObjectCommand.js';
import { estado, achar, executar, chamar } from '../comum.js';
import { TIPOS, ANCORAS, ACOES_DE_CLIQUE, ehTela, ehInterface, telasDa, telaDe } from '../runtime/hud.js';
import { validar } from '../../compartilhado/sdk.mjs';

/** Item novo dentro de uma tela ou painel que já está na cena. */
export class AdicionarItem extends AddObjectCommand {
	constructor(editor, objeto, pai) {
		super(editor, objeto);
		this.pai = pai;
	}
	execute() {
		this.editor.addObject(this.object, this.pai, this.pai.children.length);
		this.editor.select(this.object);
	}
	undo() {
		this.editor.removeObject(this.object);
		this.editor.select(this.pai);
	}
}

function objetoDeInterface(nome, ui) {
	const o = new THREE.Group();
	o.name = nome;
	o.userData.ui = ui;
	return o;
}

/** "nome", "nome_2"... sem repetir nenhum objeto da cena nem os que ainda vão entrar. */
function nomeLivre(base, reservados = new Set()) {
	const usados = new Set(reservados);
	estado.editor.scene.traverse((o) => usados.add(o.name));
	let nome = base;
	for (let i = 2; usados.has(nome); i++) nome = `${base}_${i}`;
	reservados.add(nome);
	return nome;
}

const item = (nome, tipo, dados) => ({ nome, tipo, ...dados });

export const MODELOS_DE_TELA = {
	menu_principal: {
		nome: 'Menu principal', icone: 'bandeira',
		tela: { inicio: true, pausa: true, menu: true },
		itens: () => [
			item('fundo_menu', 'painel', { ancora: 'cheia', cor: '#0b0c0f', opacidade: 0.78 }),
			item('titulo', 'texto', { ancora: 'centro', y: -130, largura: 900, tamanho: 60, texto: estado.jogo?.nome ?? 'Meu jogo' }),
			item('botao_jogar', 'botao', { ancora: 'centro', y: 10, estilo: 'principal', texto: 'Jogar', acao: 'jogar' }),
			item('botao_sair', 'botao', { ancora: 'centro', y: 82, texto: 'Sair', acao: 'sair' }),
		],
	},
	pausa: {
		nome: 'Pausa', icone: 'pausa',
		tela: { inicio: false, pausa: true, menu: true, tecla: 'Escape' },
		itens: () => [
			item('fundo_pausa', 'painel', { ancora: 'cheia', cor: '#050607', opacidade: 0.5 }),
			item('caixa_pausa', 'painel', {
				ancora: 'centro', largura: 380, altura: 336, opacidade: 0.9, filhos: [
					item('titulo_pausa', 'texto', { ancora: 'cima', y: 30, largura: 320, tamanho: 34, texto: 'Pausado' }),
					item('botao_continuar', 'botao', { ancora: 'cima', y: 108, estilo: 'principal', texto: 'Continuar', acao: 'jogar' }),
					item('botao_reiniciar', 'botao', { ancora: 'cima', y: 176, texto: 'Reiniciar a fase', acao: 'reiniciar' }),
					item('botao_inicio', 'botao', { ancora: 'cima', y: 244, texto: 'Voltar ao começo', acao: 'inicio' }),
				],
			}),
		],
	},
	placar: {
		nome: 'Placar', icone: 'barra',
		tela: { inicio: true, pausa: false, menu: false },
		itens: () => [
			item('pontos', 'texto', { ancora: 'cima-esquerda', x: 28, y: 20, largura: 360, tamanho: 30, texto: 'Pontos: {pontos}' }),
			item('vida', 'barra', { ancora: 'cima-esquerda', x: 28, y: 74, largura: 260, altura: 18, valor: 'vida', maximo: 100 }),
			item('botao_pausar', 'botao', { ancora: 'cima-direita', x: 24, y: 22, largura: 130, altura: 44, tamanho: 17, texto: 'Pausar', acao: 'pausar' }),
		],
	},
	vazia: { nome: 'Tela vazia', icone: 'mais', tela: { inicio: true, pausa: false, menu: false }, itens: () => [] },
};

/** Valores de um item recém-criado pelo painel ou pela IA. */
export const NOVO_ITEM = {
	painel: { ancora: 'centro' },
	texto: { ancora: 'centro', texto: 'Texto' },
	botao: { ancora: 'centro', texto: 'Botão', acao: 'nenhuma' },
	imagem: { ancora: 'centro' },
	barra: { ancora: 'cima-esquerda', x: 28, y: 28, valor: 'vida', maximo: 100 },
};

const numero = (min = -Infinity, max = Infinity) => (v, campo) => {
	if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Error(`${campo}: número inválido.`);
	return v;
};
const textual = (v, campo) => { if (typeof v !== 'string') throw new Error(`${campo}: precisa ser texto.`); return v; };
const umDe = (lista) => (v, campo) => { if (!lista.includes(v)) throw new Error(`${campo}: use ${lista.join(', ')}.`); return v; };
const simOuNao = (v, campo) => { if (typeof v !== 'boolean') throw new Error(`${campo}: use true ou false.`); return v; };

/** O que muda só a aparência: dá para copiar de um item para os outros do mesmo tipo. */
const APARENCIA = {
	cor: textual, corTexto: textual, corBorda: textual, corSobre: textual, corApertado: textual,
	tamanho: numero(6, 300), peso: numero(100, 900), alinhar: umDe(['esquerda', 'centro', 'direita']), fonte: textual,
	opacidade: numero(0, 1), cantos: numero(0, 999), borda: numero(0, 60),
	imagem: textual, imagemSobre: textual, imagemApertado: textual, fatias: numero(0, 500), classe: textual,
};

const CAMPOS = {
	ancora: umDe(ANCORAS), x: numero(), y: numero(), largura: numero(1), altura: numero(1), texto: textual,
	estilo: umDe(['principal', 'normal']), valor: textual, maximo: numero(0.0001),
	acao: umDe(Object.keys(ACOES_DE_CLIQUE)), alvo: textual, desativado: simOuNao,
	...APARENCIA,
};
const CAMPOS_DA_TELA = { inicio: simOuNao, pausa: simOuNao, menu: simOuNao, tecla: textual, fonte: textual, css: textual };

/** Aplica os campos informados em cima dos atuais. Texto vazio (ou null) volta ao padrão. */
function misturar(ui, mudancas, campos = CAMPOS) {
	const novo = { ...ui };
	for (const [campo, v] of Object.entries(mudancas)) {
		if (!campos[campo]) throw new Error(`Campo desconhecido: ${campo}. Aceitos: ${campos === CAMPOS ? 'nome, tipo, pai, visivel, remover, ' : ''}${Object.keys(campos).join(', ')}.`);
		if (v === undefined) continue;
		if (v === null || (v === '' && campo !== 'texto')) delete novo[campo];
		else novo[campo] = campos[campo](v, campo);
	}
	return novo;
}

/** Objeto (com filhos) a partir da descrição de um modelo. */
function montar({ nome, tipo, filhos = [], ...dados }, reservados) {
	const o = objetoDeInterface(nomeLivre(nome, reservados), misturar({ tipo }, dados));
	for (const f of filhos) o.add(montar(f, reservados));
	return o;
}

export function novaTela(modelo = 'vazia', nome) {
	const m = MODELOS_DE_TELA[modelo];
	if (!m) throw new Error('Modelo desconhecido: ' + modelo);
	const reservados = new Set();
	const tela = objetoDeInterface(nomeLivre(nome || (modelo === 'vazia' ? 'tela' : modelo), reservados), { tipo: 'tela', ...m.tela });
	for (const d of m.itens()) tela.add(montar(d, reservados));
	return tela;
}

export function criarTela(modelo, nome, daIA = true) {
	const tela = novaTela(modelo, nome);
	executar([new AddObjectCommand(estado.editor, tela)], `interface: ${tela.name}`, daIA);
	return tela;
}

export function criarItem(pai, tipo, daIA = false) {
	if (!ehInterface(pai)) throw new Error('Escolha uma tela ou um painel.');
	const objeto = objetoDeInterface(nomeLivre(tipo), { tipo, ...NOVO_ITEM[tipo] });
	executar([new AdicionarItem(estado.editor, objeto, pai)], `adicionar ${objeto.name}`, daIA);
	return objeto;
}

/** Muda campos de userData.ui (de uma tela ou item). */
export function mudarUi(objeto, mudancas, daIA = false) {
	const ui = misturar(objeto.userData.ui, mudancas, ehTela(objeto) ? CAMPOS_DA_TELA : CAMPOS);
	executar([new SetValueCommand(estado.editor, objeto, 'userData', { ...objeto.userData, ui })], `interface: ${objeto.name}`, daIA);
}

/** Leva um item para dentro de outra tela ou item (vale a posição pela âncora dele). */
export function moverPara(objeto, pai) {
	for (let p = pai; p; p = p.parent) if (p === objeto) throw new Error('Um item não pode ir para dentro dele mesmo.');
	executar([new MoveObjectCommand(estado.editor, objeto, pai)], `mover ${objeto.name}`, false);
	estado.editor.select(objeto);
}

/** passo 1: desenhado depois (por cima) do vizinho; -1: antes. */
export function reordenar(objeto, passo) {
	const irmaos = objeto.parent.children;
	const i = irmaos.indexOf(objeto);
	if (i + passo < 0 || i + passo >= irmaos.length) return;
	executar([new MoveObjectCommand(estado.editor, objeto, objeto.parent, passo > 0 ? irmaos[i + 2] ?? null : irmaos[i - 1])], `ordem de ${objeto.name}`, false);
	estado.editor.select(objeto);
}

/** Dá a aparência deste item a todos os do mesmo tipo na mesma tela (um desfazer só). */
export function copiarAparencia(objeto) {
	const { editor } = estado;
	const origem = objeto.userData.ui, comandos = [];
	telaDe(objeto).traverse((o) => {
		const ui = o.userData.ui;
		if (o === objeto || ui?.tipo !== origem.tipo) return;
		const novo = { ...ui };
		for (const campo of Object.keys(APARENCIA)) {
			if (campo === 'imagem' && origem.tipo === 'imagem') continue; // a figura de cada um fica
			if (origem[campo] === undefined) delete novo[campo];
			else novo[campo] = origem[campo];
		}
		comandos.push(new SetValueCommand(editor, o, 'userData', { ...o.userData, ui: novo }));
	});
	if (!comandos.length) throw new Error('Não há outro item deste tipo nesta tela.');
	executar(comandos, `copiar a aparência de ${objeto.name}`, false);
	return comandos.length;
}

/** Objeto 3D clicável no jogo: userData.clique = { acao, alvo }. Sem ação, deixa de ser. */
export function mudarClique(objeto, { acao, alvo }, daIA = false) {
	if (ehInterface(objeto) || objeto === estado.editor.scene || objeto.isCamera || objeto.isLight) throw new Error('Escolha um objeto 3D ou sprite da cena.');
	const dados = { ...objeto.userData };
	const clique = { ...dados.clique, ...(acao !== undefined ? { acao } : {}), ...(alvo !== undefined ? { alvo } : {}) };
	if (acao === '' || !clique.acao) delete dados.clique;
	else {
		if (!clique.alvo) delete clique.alvo;
		const erro = validar('clique', clique);
		if (erro) throw new Error(erro);
		dados.clique = clique;
	}
	executar([new SetValueCommand(estado.editor, objeto, 'userData', dados)], `clique em ${objeto.name}`, daIA);
}

/** Alvos que não existem viram aviso (a fase ou a tela pode ser criada depois). */
async function conferirAlvos(pares, telas) {
	const avisos = [];
	let fases;
	for (const [quem, d] of pares) {
		if (d.acao === 'fase' || (d.acao === 'jogar' && d.alvo)) {
			fases ??= (await chamar('/api/fases')).fases;
			if (!fases.some((f) => f.id === d.alvo || f.nome.toLowerCase() === String(d.alvo).toLowerCase())) avisos.push(`${quem}: não há fase "${d.alvo ?? ''}".`);
		} else if (d.acao === 'abrir' && !telas.some((t) => t === d.alvo)) avisos.push(`${quem}: não há tela "${d.alvo ?? ''}".`);
	}
	return avisos;
}

const nomesDosItens = (tela) => {
	const nomes = [];
	tela.traverse((o) => { if (o !== tela) nomes.push(o.name); });
	return nomes;
};

export default {
	async configurar_interface({ modelo, tela: ref, ajustes, itens = [], objeto, acao, alvo, remover }) {
		const { editor } = estado;
		if (objeto) {
			const o = achar(objeto);
			mudarClique(o, { acao: acao ?? (alvo !== undefined ? undefined : 'nenhuma'), alvo }, true);
			const avisos = o.userData.clique ? await conferirAlvos([[o.name, o.userData.clique]], telasDa(editor.scene).map((t) => t.name)) : [];
			return { objeto: o.name, clique: o.userData.clique ?? null, ...(avisos.length ? { avisos } : {}) };
		}
		if (!modelo && !ref) throw new Error('Informe modelo (menu_principal, pausa, placar) ou tela. Para um objeto 3D clicável, objeto e acao.');
		let tela = modelo ? null : telasDa(editor.scene).find((t) => t.name === ref || t.uuid === ref);
		if (remover) {
			if (!tela) throw new Error(`Não há tela "${ref}".`);
			executar([new RemoveObjectCommand(editor, tela)], `remover ${tela.name}`);
			return { removida: tela.name };
		}
		const nova = !tela;
		if (nova) {
			if (!modelo && editor.scene.getObjectByName(ref)) throw new Error(`Já existe um objeto "${ref}" que não é uma tela.`);
			tela = novaTela(modelo ?? 'vazia', ref);
		}

		const pendentes = new Map(); // objeto que já está na cena -> { ui, visible }
		const comandos = [], reservados = new Set(nomesDosItens(tela).concat(tela.name));
		const novos = new Set(nova ? [tela] : []);
		if (nova) tela.traverse((o) => novos.add(o));
		if (ajustes) {
			// Um menu que pausa também é escolhido pelo teclado, salvo pedido em contrário.
			const completos = ajustes.pausa === undefined || ajustes.menu !== undefined ? ajustes : { ...ajustes, menu: !!(ajustes.pausa || ajustes.tecla) };
			const ui = misturar(tela.userData.ui, completos, CAMPOS_DA_TELA);
			if (nova) tela.userData.ui = ui;
			else pendentes.set(tela, { ui });
		}

		const criados = new Map(); // nome -> objeto criado nesta chamada
		const achado = (nome) => criados.get(nome) ?? tela.getObjectByName(nome);
		const mudados = [];
		for (const { nome, tipo, pai, visivel, remover: tirar, ...dados } of itens) {
			if (!nome) throw new Error('Cada item precisa de nome.');
			let o = achado(nome);
			if (o === tela) throw new Error(`"${nome}" é o nome da própria tela.`);
			if (tirar) {
				if (!o) throw new Error(`A tela não tem o item "${nome}".`);
				if (novos.has(o)) o.removeFromParent();
				else comandos.push(new RemoveObjectCommand(editor, o));
				continue;
			}
			if (!o) {
				if (!TIPOS[tipo]) throw new Error(`Item novo "${nome}": informe tipo (${Object.keys(TIPOS).join(', ')}).`);
				if (editor.scene.getObjectByName(nome)) throw new Error(`Já existe um objeto chamado "${nome}" na fase. Use outro nome.`);
				const dono = pai ? achado(pai) : tela;
				if (!dono) throw new Error(`Item "${nome}": não há "${pai}" nesta tela.`);
				o = objetoDeInterface(nome, misturar({ tipo, ...NOVO_ITEM[tipo] }, dados));
				if (visivel === false) o.visible = false;
				criados.set(nome, o);
				reservados.add(nome);
				if (novos.has(dono)) dono.add(o);
				else comandos.push(new AdicionarItem(editor, o, dono));
				novos.add(o);
			} else {
				if (tipo && tipo !== o.userData.ui.tipo) throw new Error(`"${nome}" já é ${o.userData.ui.tipo}; para trocar o tipo, remova e crie de novo.`);
				if (novos.has(o)) {
					o.userData.ui = misturar(o.userData.ui, dados);
					if (visivel !== undefined) o.visible = visivel;
				} else {
					const p = pendentes.get(o) ?? {};
					p.ui = misturar(p.ui ?? o.userData.ui, dados);
					if (visivel !== undefined) p.visible = visivel;
					pendentes.set(o, p);
				}
			}
			mudados.push([nome, dados]);
		}

		for (const [o, p] of pendentes) {
			if (p.ui) comandos.push(new SetValueCommand(editor, o, 'userData', { ...o.userData, ui: p.ui }));
			if (p.visible !== undefined) comandos.push(new SetValueCommand(editor, o, 'visible', p.visible));
		}
		if (nova) comandos.unshift(new AddObjectCommand(editor, tela));
		if (!comandos.length) throw new Error('Nada para alterar.');
		estado.semAbrirPaineis = true; // mudança da IA não abre o painel na frente do usuário
		try {
			executar(comandos, `interface: ${tela.name}`);
			editor.deselect();
		} finally {
			estado.semAbrirPaineis = false;
		}
		const avisos = await conferirAlvos(mudados, telasDa(editor.scene).map((t) => t.name));
		return { tela: tela.name, itens: nomesDosItens(tela), ...(avisos.length ? { avisos } : {}) };
	},
};
