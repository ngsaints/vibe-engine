// Painel "Plugins": lista os plugins instalados, liga e desliga, e mostra os botões que cada um trouxe.
// O carregamento em si fica em ponte/plugins.js. Guia para quem escreve plugins: docs/PLUGINS.md.
import { estado, avisar, chamar, elemento, botao, botaoFechar, painelLateral } from '../comum.js';
import { icone } from './tema.js';
import { registro, aoMudarPlugins, listarPlugins, ligarPlugin, desligarPlugin, erroDoPlugin } from '../plugins.js';

let painel, dados = { plugins: [], pasta: '' }, confirmando = null; // confirmando: id do plugin que espera o "Ligar" do usuário

async function trocar(plugin, ativo) {
	try {
		await chamar('/api/plugins', { id: plugin.id, ativo });
		if (ativo) await ligarPlugin({ ...plugin, ativo: true });
		else await desligarPlugin(plugin.id);
	} catch (e) { avisar(e.message, true); }
	await recarregar();
}

async function recarregar() {
	dados = await listarPlugins().catch(() => dados);
	confirmando = null;
	if (!painel.hidden) desenhar();
}

function cartao(p) {
	const falha = p.erro ?? (p.ativo ? erroDoPlugin(p.id) : null);
	const c = elemento('div', 'me-plugin' + (p.ativo && !falha ? ' me-plugin-ligado' : ''));
	const cabeca = elemento('div', 'me-plugin-cabeca');
	const nome = elemento('div', 'me-plugin-nome');
	nome.append(elemento('span', 'me-plugin-titulo', p.nome), elemento('span', 'me-plugin-versao', p.versao ? 'v' + p.versao : ''));
	const interruptor = elemento('input');
	interruptor.type = 'checkbox';
	interruptor.checked = !!p.ativo && !falha;
	interruptor.disabled = !!p.erro;
	interruptor.setAttribute('aria-label', (p.ativo ? 'Desligar ' : 'Ligar ') + p.nome);
	interruptor.addEventListener('change', () => {
		if (interruptor.checked) { confirmando = p.id; desenhar(); } else trocar(p, false);
	});
	cabeca.append(nome, interruptor);
	c.append(cabeca);
	if (p.descricao) c.append(elemento('div', 'me-texto', p.descricao));
	if (p.autor) c.append(elemento('div', 'me-plugin-autor', 'Autor: ' + p.autor));
	if (falha) c.append(elemento('div', 'me-plugin-erro', falha));
	if (confirmando === p.id) {
		const rodape = elemento('div', 'me-rodape');
		rodape.append(botao('Cancelar', () => { confirmando = null; desenhar(); }), botao('Ligar mesmo assim', () => trocar(p, true), { classe: 'me-destaque' }));
		c.append(elemento('div', 'me-texto', 'Um plugin roda código dentro do editor, com os mesmos poderes de um script: pode ler e alterar o projeto. Ligue só os de origem confiável.'), rodape);
	}
	if (p.ativo && !falha) {
		const meus = registro.botoes.filter((b) => b.plugin === p.id);
		if (meus.length) {
			const linha = elemento('div', 'me-plugin-botoes');
			for (const b of meus) linha.append(botao(b.texto, () => { try { b.aoClicar(); } catch (e) { avisar(`${p.nome}: ${e.message}`, true); } }, b.opcoes));
			c.append(linha);
		}
	}
	return c;
}

function desenhar() {
	const topo = elemento('div', 'me-cabecalho');
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone('plugins'), elemento('span', '', 'Plugins'));
	topo.append(titulo, botaoFechar(alternarPlugins));
	const itens = [topo];
	itens.push(elemento('div', 'me-texto', 'Extensões do editor: ferramentas novas, receitas e modelos de script. Para instalar, coloque a pasta do plugin na pasta de plugins e volte aqui.'));
	itens.push(botao('Abrir a pasta de plugins', () => chamar('/api/plugins/pasta', {}).catch((e) => avisar(e.message, true)), { icone: 'conteudo' }));
	itens.push(elemento('div', 'me-subtitulo', 'Instalados'));
	if (!dados.plugins.length) itens.push(elemento('div', 'me-texto', 'Nenhum plugin instalado ainda.'));
	for (const p of dados.plugins) itens.push(cartao(p));
	itens.push(elemento('div', 'me-texto', 'Como fazer o seu: docs/PLUGINS.md.'));
	painel.replaceChildren(...itens);
}

export function alternarPlugins() {
	painel.hidden = !painel.hidden;
	if (!painel.hidden) recarregar();
}

export function montarPlugins() {
	painel = elemento('div', 'me-vidro me-painel me-painel-plugins');
	painel.hidden = true;
	document.body.appendChild(painel);
	painelLateral(painel, alternarPlugins);
	aoMudarPlugins(() => { if (!painel.hidden && !confirmando) desenhar(); });
	estado.editor.signals.startPlayer.add(() => { if (!painel.hidden) alternarPlugins(); });
}
