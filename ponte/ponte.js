// Ponto de entrada no navegador: conecta ao servidor, salva o projeto e monta ações e interface.
import { ACOES as REGISTRO } from '../compartilhado/acoes.mjs';
import { APP } from '../editor/js/libs/app.js';
import { SetScriptValueCommand } from '../editor/js/commands/SetScriptValueCommand.js';
import { estado, avisar, chamar, aoMudarFases, trocarCena } from './comum.js';
import cena from './acoes/cena.js';
import scripts, { acharScript } from './acoes/scripts.js';
import jogo from './acoes/jogo.js';
import assets from './acoes/assets.js';
import sprites from './acoes/sprites.js';
import fisica from './acoes/fisica.js';
import fases, { criar as criarFase } from './acoes/fases.js';
import { projetoDeExemplo } from './modelos-de-fase.js';
import terreno from './acoes/terreno.js';
import efeitos from './acoes/efeitos.js';
import texturas from './acoes/texturas.js';
import camera from './acoes/camera.js';
import iluminacao from './acoes/iluminacao.js';
import hud from './acoes/hud.js';
import { montarHud } from './interface/hud.js';
import animacao from './acoes/animacao.js';
import { montarAnimacao } from './interface/animacao.js';
import { montarLuz } from './interface/luz.js';
import { montarCamera } from './interface/camera.js';
import { montarScripts } from './interface/scripts.js';
import { montarGuiaScript } from './interface/guia-script.js';
import { montarPlugins } from './interface/plugins.js';
import { iniciarPlugins } from './plugins.js';
import { montarMenus } from './interface/menu.js';
import { montarTerreno } from './interface/terreno.js';
import { montarEfeitos } from './interface/efeitos.js';
import { ligarJogo } from './runtime/jogo.js';
import { montarFases } from './interface/fases.js';
import { criarSistemas } from './runtime/sistemas.js';
import { montarTema, mostrarEditor } from './interface/tema.js';
import { montarBarra } from './interface/barra.js';
import { montarAtalhos } from './interface/atalhos.js';
import { montarNavegador } from './interface/navegador-assets.js';
import { montarPropriedades } from './interface/propriedades.js';
import { montarProjeto } from './interface/projeto.js';
import projeto from './acoes/projeto.js';
import agua from './acoes/agua.js';
import { montarAgua } from './interface/agua.js';
import vegetacao from './acoes/vegetacao.js';
import { montarVegetacao } from './interface/vegetacao.js';
import { montarRender } from './interface/render.js';

const ACOES = { ...cena, ...scripts, ...jogo, ...assets, ...sprites, ...fisica, ...fases, ...terreno, ...efeitos, ...texturas, ...camera, ...iluminacao, ...hud, ...animacao, ...projeto, ...agua, ...vegetacao, salvar_antes: () => ({}) }; // salvar_antes: interno (o salvamento vem em seguida)
const cliente = crypto.randomUUID();

// Física e animação de sprites passam a rodar sempre que o jogo roda.
APP.criarSistemas = criarSistemas;
// Scripts ganham o objeto "jogo" para trocar de fase.
ligarJogo(APP, () => estado.fase);

// ---------- salvamento ----------

let espera;
let salvando = Promise.resolve();
function agendarSalvar() {
	if (!estado.ativo) return;
	clearTimeout(espera);
	espera = setTimeout(salvarAgora, 600);
}
/** Devolve true se a fase aberta ficou salva. */
export function salvarAgora() {
	clearTimeout(espera);
	salvando = salvando.then(async () => {
		if (!estado.ativo) return false;
		estado.editor.scene.updateMatrixWorld(true); // o arquivo guarda as matrizes
		await chamar('/api/projeto', { cliente, fase: estado.fase.id, jogo: estado.jogo.id, projeto: { ...estado.editor.toJSON(), history: undefined } });
		avisar('Salvo na pasta do projeto');
		return true;
	}).catch((e) => { avisar('Não foi possível salvar: ' + e.message, true); return false; });
	return salvando;
}

// ---------- pedidos que chegam do servidor ----------

function scriptExterno({ fase, uuid, nome, codigo }) {
	const { editor } = estado;
	if (fase !== estado.fase?.id) return;
	const objeto = editor.scene.getObjectByProperty('uuid', uuid);
	const script = objeto && acharScript(objeto, nome);
	if (!script || script.source === codigo) return;
	const comando = new SetScriptValueCommand(editor, objeto, script, 'source', codigo);
	comando.updatable = false;
	editor.execute(comando, `Arquivo alterado: ${nome}`);
}

let eventos;
async function atender({ id, acao, args }) {
	if (acao === 'substituido') {
		estado.ativo = false;
		eventos.close();
		avisar('O editor foi aberto em outra aba. Esta aqui parou de salvar.', true, { rotulo: 'Usar nesta aba', fazer: () => location.reload() });
		return;
	}
	if (acao === 'script_externo') return scriptExterno(args);
	if (acao === 'projeto_trocado') {
		estado.ativo = false; // a cena na memória é do projeto anterior
		eventos.close();
		return setTimeout(() => location.reload(), 1200); // dá tempo de responder o pedido que causou a troca
	}
	let resposta;
	try {
		for (let i = 0; i < 150 && !estado.ativo; i++) await new Promise((ok) => setTimeout(ok, 100));
		if (!estado.ativo) throw new Error('O editor ainda está carregando.');
		if (!ACOES[acao]) throw new Error('Ação desconhecida: ' + acao);
		const resultado = await ACOES[acao](args ?? {});
		await salvarAgora();
		resposta = { id, ok: true, resultado };
	} catch (e) {
		resposta = { id, ok: false, erro: e.message };
	}
	await chamar('/api/resposta', resposta);
}

function conectar() {
	eventos = new EventSource('/api/eventos?cliente=' + cliente);
	eventos.onmessage = (e) => atender(JSON.parse(e.data));
	eventos.onerror = () => avisar('Servidor desligado: nada está sendo salvo. Abra o "Abrir Editor.bat".', true);
	eventos.onopen = () => {
		avisar('Conectado: salvando na pasta do projeto');
		agendarSalvar(); // grava o que mudou enquanto o servidor esteve fora
	};
}

/** Substitui a restauração do navegador: o projeto da pasta é a fonte da verdade. */
export async function iniciar(editor, restaurarDoNavegador) {
	estado.editor = editor;
	const faltando = REGISTRO.filter((a) => a.onde === 'editor' && !ACOES[a.nome]).map((a) => a.nome);
	if (faltando.length) console.error('Ações do registro sem implementação no editor: ' + faltando.join(', '));
	let vestido;
	try {
		vestido = montarTema();
		montarBarra();
		montarFases();
		montarProjeto();
		montarRender();
		montarTerreno();
		montarCamera();
		montarLuz();
		montarScripts();
		montarGuiaScript();
		montarPlugins();
		montarMenus();
		montarEfeitos();
		montarAgua();
		montarVegetacao();
		montarAtalhos();
		montarNavegador();
		montarPropriedades();
		montarHud();
		montarAnimacao();
		conectar();
		const { projeto: salvo, fase, jogo: aberto, exemplo } = await chamar('/api/projeto');
		estado.fase = fase;
		estado.jogo = aberto;
		await trocarCena(async () => {
			if (salvo) {
				editor.clear();
				await editor.fromJSON(salvo);
			} else if (exemplo) {
				// Primeira abertura de quem acabou de instalar: um jogo pronto, em vez da tela vazia.
				const configuracao = editor.toJSON().project;
				editor.clear();
				await editor.fromJSON(projetoDeExemplo(configuracao));
			} else {
				// Projeto novo: aproveita o que já houver salvo no navegador.
				await new Promise((ok) => editor.storage.get(async (salvo) => { await restaurarDoNavegador(salvo); ok(); }));
			}
			editor.salvoPelaPonte = true; // dispensa a cópia no navegador, refeita a cada mudança
			estado.ativo = true;
			aoMudarFases.avisar();
		});
		const s = editor.signals;
		for (const sinal of [s.cameraResetted, s.geometryChanged, s.objectAdded, s.objectChanged, s.objectRemoved, s.materialChanged, s.sceneBackgroundChanged, s.sceneEnvironmentChanged, s.sceneFogChanged, s.sceneGraphChanged, s.scriptAdded, s.scriptChanged, s.scriptRemoved, s.historyChanged]) sinal.add(agendarSalvar);
		if (!salvo) await salvarAgora();
		if (!salvo && exemplo) await criarFase({ nome: 'Planeta', base: 'planeta', abrir: false });
		await iniciarPlugins(); // com o projeto aberto: o plugin já enxerga a cena
	} catch (e) {
		avisar('O projeto da pasta não pôde ser aberto, nada será salvo: ' + e.message, true);
		console.error(e);
	} finally {
		await vestido;
		mostrarEditor(); // só agora: interface montada e projeto na tela
	}
}
