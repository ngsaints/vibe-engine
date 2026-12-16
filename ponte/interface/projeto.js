// Projetos (um jogo cada): lista, criar, abrir, importar e exportar. Também monta o menu File e o botão do topo.
import { estado, avisar, chamar, elemento, botao, definirBotao, enviarAsset, aoMudarFases } from '../comum.js';
import { NOME_DO_EDITOR, REPOSITORIO, EXTENSAO_DE_PACOTE, EXTENSOES_ANTIGAS_DE_PACOTE } from '../../compartilhado/marca.mjs';
import { icone } from './tema.js';
import { alternarJogo } from './barra.js';
import { novaFase } from './fases.js';
import { mostrarNavegador } from './navegador-assets.js';
import { criarProjeto, trocarDeProjeto } from '../acoes/projeto.js';
import { salvarAgora } from '../ponte.js';

let fundo = null, botaoProjeto;

export function fechar() {
	fundo?.remove();
	fundo = null;
}

/** Caixa no centro, com o resto do editor desfocado. */
export function mostrar(caixa) {
	fechar();
	fundo = elemento('div', 'me-fundo-janela');
	fundo.append(caixa);
	fundo.addEventListener('pointerdown', (e) => { if (e.target === fundo) fechar(); });
	fundo.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); e.stopPropagation(); });
	document.body.appendChild(fundo);
}

export function cabecalho(nomeIcone, titulo) {
	const e = elemento('div', 'me-titulo me-com-icone');
	e.append(icone(nomeIcone), elemento('span', '', titulo));
	return e;
}

/** Formulário em janela. aoConfirmar pode lançar erro, que aparece nela. */
export function janela(nomeIcone, titulo, itens, { confirmar, aoConfirmar, perigo = false, extra }) {
	const caixa = elemento('form', 'me-vidro me-painel me-janela');
	const erro = elemento('div', 'me-texto me-texto-erro');
	const rodape = elemento('div', 'me-rodape');
	const ok = botao(confirmar, () => {}, { classe: perigo ? 'me-perigo' : 'me-destaque' });
	ok.type = 'submit';
	rodape.append(...(extra ? [extra] : []), botao('Cancelar', fechar), ok);
	caixa.append(cabecalho(nomeIcone, titulo), ...itens, erro, rodape);
	caixa.addEventListener('submit', async (e) => {
		e.preventDefault();
		ok.disabled = true;
		erro.textContent = '';
		try {
			await aoConfirmar();
		} catch (falha) {
			erro.textContent = falha.message;
			ok.disabled = false;
		}
	});
	mostrar(caixa);
	(caixa.querySelector('input') ?? ok).focus();
}

const texto = (t) => elemento('div', 'me-texto', t);
const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const peso = (bytes) => (bytes > 1e6 ? (bytes / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(bytes / 1e3)) + ' KB');
const quando = (data) => new Date(data).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Linha "rótulo + campo" dos formulários. */
export function campo(rotulo, controle) {
	const linha = elemento('label', 'me-linha');
	linha.append(elemento('span', '', rotulo), controle);
	return linha;
}

export function entrada(valor, dica) {
	const e = elemento('input', 'me-campo');
	Object.assign(e, { value: valor, placeholder: dica ?? '', maxLength: 60 });
	return e;
}

export function escolha(opcoes) {
	const s = elemento('select', 'me-campo');
	for (const [valor, nome] of opcoes) s.add(new Option(nome, valor));
	return s;
}

function ficha(linhas) {
	const lista = elemento('div', 'me-ficha');
	for (const [rotulo, valor] of linhas) {
		const linha = elemento('div', 'me-linha');
		linha.append(elemento('span', '', rotulo), elemento('b', '', valor));
		lista.append(linha);
	}
	return lista;
}

const conteudo = (r) => ficha([['Fases', r.fases.join(', ')], ['Scripts', quantos(r.scripts, 'arquivo', 'arquivos')], ['Importados', quantos(r.assets, 'arquivo', 'arquivos')], ['Tamanho', peso(r.tamanho)]]);

function parar() {
	if (estado.jogando) alternarJogo();
}

/** Roda um pedido que troca o projeto aberto e recarrega o editor. */
async function ir(pedido) {
	parar();
	await trocarDeProjeto(pedido);
	location.reload();
}

// ---------- lista de projetos (como o Unity Hub) ----------

export async function mostrarProjetos() {
	let projetos;
	try {
		({ projetos } = await chamar('/api/projetos'));
	} catch (e) {
		return avisar(e.message, true);
	}
	const caixa = elemento('div', 'me-vidro me-painel me-janela me-janela-larga');
	const topo = elemento('div', 'me-cabecalho');
	topo.append(cabecalho('projeto', 'Projetos'), botao('', fechar, { classe: 'me-quadrado me-mais', icone: 'fechar', titulo: 'Fechar' }));
	const lista = elemento('div', 'me-projetos');
	for (const p of projetos) {
		const linha = elemento('div', 'me-projeto' + (p.aberto ? ' me-atual' : ''));
		const abrir = elemento('button', 'me-projeto-abrir');
		abrir.type = 'button';
		abrir.title = p.aberto ? 'Este projeto está aberto' : 'Abrir';
		const nomes = elemento('span', 'me-projeto-nomes');
		nomes.append(elemento('b', '', p.nome), elemento('span', '', `${quantos(p.fases, 'fase', 'fases')} · alterado em ${quando(p.modificado)}`));
		const selo = elemento('span', 'me-projeto-icone');
		selo.append(icone('projeto'));
		abrir.append(selo, nomes);
		if (p.aberto) abrir.append(elemento('span', 'me-selo', 'Aberto'));
		abrir.addEventListener('click', () => {
			if (p.aberto) return fechar();
			ir(() => chamar('/api/projetos', { op: 'abrir', projeto: p.id })).catch((e) => avisar(e.message, true));
		});
		linha.append(abrir, botao('', () => renomear(p), { classe: 'me-quadrado me-mais', icone: 'editar', titulo: 'Renomear' }));
		if (!p.aberto) linha.append(botao('', () => excluir(p), { classe: 'me-quadrado me-mais', icone: 'lixeira', titulo: 'Excluir' }));
		lista.append(linha);
	}
	const rodape = elemento('div', 'me-rodape');
	rodape.append(botao(`Importar ${EXTENSAO_DE_PACOTE}`, importarProjeto, { classe: 'me-esquerda', icone: 'abrir' }), botao('Novo projeto', novoProjeto, { classe: 'me-destaque', icone: 'mais' }));
	caixa.append(topo, texto('Cada projeto é um jogo separado, com as próprias fases, scripts e arquivos.'), lista, rodape);
	mostrar(caixa);
}

function renomear(p) {
	const nome = entrada(p.nome);
	janela('editar', 'Renomear projeto', [campo('Nome', nome)], {
		confirmar: 'Salvar',
		aoConfirmar: async () => {
			const r = await chamar('/api/projetos', { op: 'renomear', projeto: p.id, nome: nome.value });
			if (p.aberto) { estado.jogo.nome = r.nome; mostrarNome(); }
			await mostrarProjetos();
		},
	});
}

function excluir(p) {
	janela('lixeira', `Excluir "${p.nome}"?`, [texto('O projeto sai da lista. A pasta dele não é apagada: vai para projetos/.lixeira.')], {
		confirmar: 'Excluir', perigo: true,
		aoConfirmar: async () => {
			await chamar('/api/projetos', { op: 'excluir', projeto: p.id });
			await mostrarProjetos();
		},
	});
}

export function novoProjeto() {
	const nome = entrada('', 'Ex.: Mario Galaxy');
	nome.required = true;
	const base = escolha([['basica', '3D: chão e luzes'], ['2d', '2D: plataforma pronta'], ['planeta', 'Planeta: andar em volta'], ['vazia', 'Cena vazia']]);
	const arquivos = escolha([['nao', 'Começar sem nenhum'], ['sim', 'Copiar os deste projeto']]);
	janela('mais', 'Novo projeto', [
		texto('Um jogo novo, em pasta própria. Os outros projetos continuam como estão.'),
		campo('Nome do jogo', nome), campo('Começar com', base), campo('Arquivos importados', arquivos),
	], {
		confirmar: 'Criar projeto',
		aoConfirmar: async () => {
			parar();
			await criarProjeto({ nome: nome.value, base: base.value, copiarArquivos: arquivos.value === 'sim' });
			location.reload();
		},
	});
}

// ---------- pacote: o projeto inteiro num arquivo só ----------

export async function exportarProjeto() {
	try {
		parar();
		if (!(await salvarAgora())) throw new Error('A fase aberta não pôde ser salva.');
		const resumo = await chamar('/api/pacote');
		const nome = entrada(resumo.nome);
		janela('pacote', 'Exportar projeto', [
			texto('Um arquivo só com o jogo inteiro: cópia de segurança, para mandar a alguém ou abrir em outro computador.'),
			campo('Nome no arquivo', nome), conteudo(resumo),
		], {
			confirmar: `Baixar ${EXTENSAO_DE_PACOTE}`,
			aoConfirmar: async () => {
				const r = await fetch('/api/pacote/exportar', { method: 'POST', headers: { 'x-meu-editor': '1', 'content-type': 'application/json' }, body: JSON.stringify({ nome: nome.value }) });
				if (!r.ok) throw new Error((await r.json()).erro);
				const link = elemento('a');
				link.download = /filename="([^"]+)"/.exec(r.headers.get('content-disposition'))?.[1] ?? 'meu-jogo' + EXTENSAO_DE_PACOTE;
				link.href = URL.createObjectURL(await r.blob());
				link.click();
				setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
				fechar();
				avisar(`Baixado: ${link.download} (pasta de downloads)`);
			},
		});
	} catch (e) {
		avisar(e.message, true);
	}
}

async function enviarPacote(caminho, arquivo) {
	const r = await fetch(caminho, { method: 'POST', headers: { 'x-meu-editor': '1' }, body: arquivo });
	const dados = await r.json();
	if (!dados.ok) throw new Error(dados.erro);
	return dados;
}

/** Confere o arquivo e mostra o que há nele antes de importar. */
async function receber(arquivo) {
	try {
		const resumo = await enviarPacote('/api/pacote/conferir', arquivo);
		janela('abrir', `Importar "${resumo.nome}"`, [
			conteudo(resumo),
			texto('Entra como um projeto novo na sua lista. Os outros não mudam.'),
			texto('Projetos trazem códigos que rodam no seu editor: abra só os de quem você confia.'),
		], { confirmar: 'Importar e abrir', aoConfirmar: () => ir(() => enviarPacote('/api/pacote/importar', arquivo)) });
	} catch (e) {
		avisar(e.message, true);
	}
}

let seletor;
export const importarProjeto = () => seletor.click();

// ---------- arquivos para o Conteúdo ----------

const FORMATOS = [
	['Modelos 3D', 'GLB (recomendado), GLTF, FBX (Mixamo)'],
	['Texturas e sprites', 'PNG, JPG, WEBP'],
	['Céu 360°', 'HDR, EXR (ou PNG/JPG 2:1)'],
	['Sons', 'MP3, OGG, WAV'],
];

function seletorDeArquivos(aceita, aoEscolher) {
	const s = elemento('input');
	s.type = 'file';
	s.multiple = true;
	s.hidden = true;
	if (aceita) s.accept = aceita;
	s.addEventListener('change', () => { const lista = [...s.files]; s.value = ''; if (lista.length) aoEscolher(lista); });
	return s;
}

export function importarArquivos() {
	const doConteudo = seletorDeArquivos('.glb,.gltf,.fbx,.png,.jpg,.jpeg,.webp,.hdr,.exr,.mp3,.ogg,.wav', async (lista) => {
		const falhas = [];
		let entraram = 0;
		for (const arquivo of lista) {
			try { await enviarAsset(arquivo); entraram++; } catch (e) { falhas.push(`${arquivo.name}: ${e.message}`); }
		}
		fechar();
		mostrarNavegador();
		avisar(falhas.length ? falhas.join(' · ') : `${quantos(entraram, 'arquivo no Conteúdo', 'arquivos no Conteúdo')}: arraste para a cena`, falhas.length > 0);
	});
	// OBJ, STL e outros formatos antigos continuam entrando direto na cena, pelo leitor do Three.js.
	const direto = seletorDeArquivos('', (lista) => { fechar(); estado.editor.loader.loadFiles(lista); });
	janela('abrir', 'Importar arquivos', [
		texto('Os arquivos vão para o Conteúdo deste projeto. De lá é só arrastar para a cena.'),
		ficha(FORMATOS),
		texto(`Para trazer um jogo inteiro (${EXTENSAO_DE_PACOTE}), use Importar projeto.`),
		doConteudo, direto,
	], {
		confirmar: 'Escolher arquivos',
		aoConfirmar: async () => { doConteudo.click(); throw new Error(''); },
		extra: botao('Outro formato (OBJ, STL...)', () => direto.click(), { classe: 'me-esquerda' }),
	});
}

// ---------- publicar para quem vai jogar ----------

const DESTINOS = [
	['web', 'Web', 'Pasta e ZIP para itch.io ou um site', 'janela'],
	['windows', 'Windows (.exe)', 'Um programa só: é abrir e jogar', 'jogar'],
	['android', 'Android', 'Projeto Capacitor para compilar no Android Studio', 'conteudo'],
	['ios', 'iOS', 'Projeto Capacitor para compilar no Xcode (macOS)', 'conteudo'],
];

function publicado(r) {
	const caixa = elemento('form', 'me-vidro me-painel me-janela');
	const rodape = elemento('div', 'me-rodape');
	rodape.append(botao('Fechar', fechar), botao('Abrir a pasta', () => chamar('/api/publicar/mostrar', {}).catch((e) => avisar(e.message, true)), { classe: 'me-destaque', icone: 'conteudo' }));
	caixa.append(cabecalho('certo', r.projetoCapacitor ? 'Projeto exportado' : 'Jogo publicado'), ficha([['Arquivo', r.arquivo.split(/[\\/]/).pop()], ['Tamanho', peso(r.kb * 1000)], ...(r.semUso ? [['Sem uso, ficaram fora', r.semUso.join(', ')]] : [])]), texto(r.projetoCapacitor
		? 'Extraia o ZIP e siga o LEIA-ME.txt para gerar e compilar o aplicativo. O jogo roda em WebView.'
		: r.plataforma === 'web'
		? 'No itch.io, envie o ZIP e marque "This file will be played in the browser". Abrir o index.html com dois cliques não funciona: o jogo precisa estar num site.'
		: 'Dê dois cliques no .exe para jogar. Ele usa o Edge, que já vem no Windows. Como não é assinado, em outro computador o Windows pode pedir "Mais informações > Executar assim mesmo".'), rodape);
	mostrar(caixa);
}

export function publicarJogo() {
	let destino = 'web';
	const opcoes = elemento('div', 'me-projetos');
	for (const [id, nome, detalhe, nomeIcone] of DESTINOS) {
		const linha = elemento('div', 'me-projeto' + (id === destino ? ' me-atual' : ''));
		const escolher = elemento('button', 'me-projeto-abrir');
		escolher.type = 'button';
		const selo = elemento('span', 'me-projeto-icone');
		selo.append(icone(nomeIcone));
		const nomes = elemento('span', 'me-projeto-nomes');
		nomes.append(elemento('b', '', nome), elemento('span', '', detalhe));
		escolher.append(selo, nomes);
		escolher.addEventListener('click', () => {
			destino = id;
			for (const outra of opcoes.children) outra.classList.toggle('me-atual', outra === linha);
		});
		linha.append(escolher);
		opcoes.append(linha);
	}
	const qualidade = escolha([
		['automatica', 'Automática (celular fica leve)'],
		['alta', 'Alta em todo aparelho'],
		['celular', 'Leve em todo aparelho'],
	]);
	janela('pacote', 'Publicar jogo', [texto('Uma versão para quem vai jogar, sem o editor.'), opcoes, campo('Qualidade', qualidade)], {
		confirmar: 'Publicar',
		aoConfirmar: async () => {
			parar();
			if (!(await salvarAgora())) throw new Error('A fase aberta não pôde ser salva.');
			publicado(await chamar('/api/publicar', { plataforma: destino, qualidade: qualidade.value }));
		},
	});
}

// ---------- levar o editor para outro computador ----------

export function instalarEmOutroPc() {
	const junto = escolha([['nao', 'Não, só o editor'], ['sim', `Sim, levar "${estado.jogo.nome}"`]]);
	janela('pacote', 'Instalar em outro computador', [
		texto('Cria um instalador (um único .exe) com o editor completo. No outro computador é só dar dois cliques: não precisa instalar mais nada.'),
		campo('Projeto aberto junto', junto),
		texto('Leva alguns segundos. Os outros projetos podem ir depois, com Exportar e Importar projeto.'),
	], {
		confirmar: 'Criar instalador',
		aoConfirmar: async () => {
			parar();
			if (!(await salvarAgora())) throw new Error('A fase aberta não pôde ser salva.');
			const r = await chamar('/api/instalador', { levarProjeto: junto.value === 'sim' });
			const caixa = elemento('div', 'me-vidro me-painel me-janela');
			const rodape = elemento('div', 'me-rodape');
			rodape.append(botao('Fechar', fechar), botao('Abrir a pasta', () => chamar('/api/instalador/mostrar', {}).catch((e) => avisar(e.message, true)), { classe: 'me-destaque', icone: 'conteudo' }));
			caixa.append(cabecalho('certo', 'Instalador pronto'),
				ficha([['Arquivo', r.arquivo.split(/[\\/]/).pop()], ['Tamanho', peso(r.kb * 1000)], ['Projeto', r.levouProjeto ? estado.jogo.nome : 'nenhum']]),
				texto('Copie para o outro computador (pendrive ou nuvem) e dê dois cliques. O Windows pode avisar que o programa é desconhecido: "Mais informações > Executar assim mesmo".'),
				rodape);
			mostrar(caixa);
		},
	});
}

// ---------- menu File e botão do topo ----------

async function salvar() {
	if (await salvarAgora()) avisar('Salvo na pasta do projeto');
}

/**
 * Os itens originais do menu File (New, Open, Save, Import) valiam para uma cena só, apagavam a fase aberta
 * ou dependiam de caixas do navegador. Entram no lugar os de projeto; só o submenu de exportação é mantido.
 */
function arrumarMenu() {
	const { strings } = estado.editor;
	const exportar = [...document.querySelectorAll('#menubar .menu .options > .option')].find((e) => e.firstChild?.textContent === strings.getKey('menubar/file/export'));
	if (!exportar) return console.warn('Menu File não encontrado.');
	const item = (rotulo, acao, tecla) => {
		const e = elemento('div', 'option', rotulo);
		if (tecla) e.append(elemento('span', 'key', tecla));
		e.addEventListener('click', acao);
		return e;
	};
	exportar.firstChild.textContent = 'Exportar fase como';
	exportar.parentElement.replaceChildren(
		item('Novo projeto...', novoProjeto),
		item('Abrir projeto...', mostrarProjetos),
		item('Salvar', salvar, 'Ctrl+S'),
		elemento('hr'),
		item('Importar projeto...', importarProjeto, EXTENSAO_DE_PACOTE),
		item('Exportar projeto...', exportarProjeto, EXTENSAO_DE_PACOTE),
		item('Publicar jogo...', publicarJogo),
		item('Instalar em outro PC...', instalarEmOutroPc),
		elemento('hr'),
		item('Nova fase...', novaFase),
		item('Importar arquivos...', importarArquivos),
		exportar);
}

/** Help > Source Code leva ao código deste editor (o crédito ao Three.js continua em About). */
function arrumarAjuda() {
	const texto = estado.editor.strings.getKey('menubar/help/source_code');
	const original = [...document.querySelectorAll('#menubar .menu .options > .option')].find((e) => e.firstChild?.textContent === texto);
	if (!original) return console.warn('Help > Source Code não encontrado.');
	const item = elemento('div', 'option', texto);
	item.addEventListener('click', () => window.open(REPOSITORIO, '_blank'));
	original.replaceWith(item);
}

function mostrarNome() {
	const nome = estado.jogo?.nome ?? 'Projeto';
	definirBotao(botaoProjeto, nome, 'projeto');
	if (estado.jogo) document.title = `${nome} · ${NOME_DO_EDITOR}`;
}

export function montarProjeto() {
	seletor = elemento('input');
	seletor.type = 'file';
	seletor.accept = [EXTENSAO_DE_PACOTE, ...EXTENSOES_ANTIGAS_DE_PACOTE].join(',');
	seletor.hidden = true;
	seletor.addEventListener('change', () => {
		const arquivo = seletor.files[0];
		seletor.value = '';
		if (arquivo) receber(arquivo);
	});
	document.body.appendChild(seletor);
	arrumarMenu();
	arrumarAjuda();
	botaoProjeto = botao('Projeto', mostrarProjetos, { classe: 'me-botao-projeto', icone: 'projeto', titulo: 'Projetos' });
	botaoProjeto.removeAttribute('title');
	document.querySelector('.me-barra').prepend(botaoProjeto);
	aoMudarFases.ouvir(mostrarNome);
}
