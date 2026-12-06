// Interface do jogo (menus e placar), como o Canvas / UI Toolkit da Unity ou o UMG da Unreal.
// Cada "tela" é um objeto da raiz da cena e os itens são filhos dela (qualquer item pode ter filhos):
//   tela.userData.ui = { tipo: 'tela', inicio, pausa, menu, tecla, fonte, css }
//   item.userData.ui = { tipo: 'painel'|'texto'|'botao'|'imagem'|'barra', ancora, x, y, largura, altura, ...aparência }
// Objetos 3D ficam clicáveis com objeto.userData.clique = { acao, alvo }.
// A interface é HTML/CSS num espaço isolado (shadow DOM): o CSS do autor não alcança o editor, nem o do editor o jogo.
// O mesmo desenhista serve a prévia do editor, o jogo e a publicação; fotos, vídeos e testes tiram um retrato dele.
import * as THREE from 'three';
import { urlDoAsset } from './caminhos.js';

export const TIPOS = {
	painel: { nome: 'Painel', largura: 420, altura: 300 },
	texto: { nome: 'Texto', largura: 420, tamanho: 28 },
	botao: { nome: 'Botão', largura: 280, altura: 56, tamanho: 21 },
	imagem: { nome: 'Imagem', largura: 220, altura: 220 },
	barra: { nome: 'Barra', largura: 300, altura: 24, tamanho: 14 },
};
export const ANCORAS = ['cima-esquerda', 'cima', 'cima-direita', 'esquerda', 'centro', 'direita', 'baixo-esquerda', 'baixo', 'baixo-direita', 'cheia'];
export const ACOES_DE_CLIQUE = {
	nenhuma: 'Nada (só script)',
	jogar: 'Jogar / continuar',
	fase: 'Ir para uma fase',
	proxima: 'Próxima fase',
	reiniciar: 'Reiniciar a fase',
	abrir: 'Abrir uma tela',
	fechar: 'Fechar uma tela',
	pausar: 'Pausar / continuar',
	inicio: 'Voltar ao começo do jogo',
	sair: 'Sair do jogo',
};
export const TECLAS = { '': 'Nenhuma', Escape: 'Esc ou P', Tab: 'Tab', KeyM: 'M', KeyI: 'I' };
/** Fontes que já existem no Windows; além delas vale um arquivo TTF, OTF ou WOFF dos assets. */
export const FONTES = { serifada: 'Serifada', condensada: 'Condensada', mono: 'Monoespaçada' };
const PILHAS = { serifada: 'Georgia, "Times New Roman", serif', condensada: 'Bahnschrift, "Arial Narrow", sans-serif', mono: '"Cascadia Code", Consolas, monospace' };
export const ARQUIVO_DE_FONTE = /\.(ttf|otf|woff2?)$/i;

export const ehTela = (o) => o.userData.ui?.tipo === 'tela';
export const ehInterface = (o) => !!o?.userData?.ui;
export const telasDa = (cena) => cena.children.filter(ehTela);
export const telaDe = (objeto) => { for (let o = objeto; o; o = o.parent) if (ehTela(o)) return o; return null; };
/** Como o jogo começa: o placar fica por baixo, os menus por cima, seja qual for a ordem de criação. */
const camadaDe = (t) => (t.userData.ui.pausa ? 2 : t.userData.ui.menu ? 1 : 0);
const emCamadas = (telas) => [...telas].sort((a, b) => camadaDe(a) - camadaDe(b));

// ---------- disposição ----------

/** Medidas pensadas numa tela de 1280×720 (em pé, 720×1280); o conjunto cresce e encolhe junto. */
export const escalaDe = (largura, altura) => (largura >= altura ? Math.min(largura / 1280, altura / 720) : Math.min(largura / 720, altura / 1280));

function retangulo(d, pai) {
	const padrao = TIPOS[d.tipo] ?? {};
	const x = d.x ?? 0, y = d.y ?? 0, ancora = d.ancora ?? 'centro';
	if (ancora === 'cheia') return { x: pai.x + x, y: pai.y + y, l: Math.max(0, pai.l - 2 * x), a: Math.max(0, pai.a - 2 * y) };
	const l = d.largura ?? padrao.largura ?? 200;
	const a = d.altura ?? padrao.altura ?? Math.round((d.tamanho ?? padrao.tamanho ?? 24) * 1.5 * String(d.texto ?? '').split('\n').length);
	const px = ancora.endsWith('esquerda') ? pai.x + x : ancora.endsWith('direita') ? pai.x + pai.l - l - x : pai.x + (pai.l - l) / 2 + x;
	const py = ancora.startsWith('cima') ? pai.y + y : ancora.startsWith('baixo') ? pai.y + pai.a - a - y : pai.y + (pai.a - a) / 2 + y;
	return { x: px, y: py, l, a };
}

/** Itens visíveis das telas pedidas, de trás para a frente: { objeto, d, r (unidades de 720p), tela }. */
export function dispor(telas, largura, altura) {
	const escala = escalaDe(largura, altura);
	const raiz = { x: 0, y: 0, l: largura / escala, a: altura / escala };
	const itens = [];
	const descer = (pai, area, tela) => {
		for (const objeto of pai.children) {
			const d = objeto.userData.ui;
			if (!d || !objeto.visible) continue;
			const r = retangulo(d, area);
			itens.push({ objeto, d, r, tela });
			descer(objeto, r, tela);
		}
	};
	for (const tela of telas) descer(tela, raiz, tela);
	return { escala, itens };
}

export const dentro = (r, x, y) => x >= r.x && x <= r.x + r.l && y >= r.y && y <= r.y + r.a;

// ---------- textos ligados a jogo.dados ----------

const valorDe = (dados, chave, fase) => (chave === 'fase' ? fase ?? '' : dados?.[chave]);

/** "Pontos: {pontos}" lê jogo.dados.pontos; "{vida:100}" mostra 100 enquanto não houver valor. */
export function preencher(texto, dados, fase) {
	return String(texto ?? '').replace(/\{([\p{L}\p{N}_]+)(?::([^{}]*))?\}/gu, (_, chave, padrao) => {
		const v = valorDe(dados, chave, fase) ?? padrao ?? 0;
		return typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(1).replace('.', ',') : String(v);
	});
}

const fracao = (d, dados) => {
	const maximo = d.maximo ?? 100;
	const v = d.valor ? Number(dados?.[d.valor] ?? maximo) : maximo * 0.65;
	return Math.min(1, Math.max(0, v / maximo || 0));
};

// ---------- imagens e fontes dos assets ----------

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
const arquivos = new Map(); // nome -> { url (data:), pronto }
const fontes = new Map(); // arquivo -> nome da família
let versao = 0; // muda quando um arquivo chega: quem desenha refaz
const chegou = () => { versao++; window.dispatchEvent(new Event('me-hud-asset')); };

/** Lido uma vez e guardado como data:, para o retrato (fotos e vídeos) também enxergar. */
function asset(nome) {
	let a = arquivos.get(nome);
	if (!a) {
		a = { url: '' };
		a.pronto = (async () => {
			const resposta = await fetch(urlDoAsset(nome));
			if (!resposta.ok) throw new Error();
			const blob = new Blob([await resposta.arrayBuffer()], { type: MIME[nome.split('.').pop().toLowerCase()] ?? '' });
			a.url = await new Promise((ok) => { const leitor = new FileReader(); leitor.onload = () => ok(leitor.result); leitor.readAsDataURL(blob); });
		})().catch(() => console.warn('Interface: arquivo não encontrado nos assets: ' + nome)).finally(chegou);
		arquivos.set(nome, a);
	}
	return a;
}

const familiaDoArquivo = (arquivo) => 'jogo-' + arquivo.replace(/[^\p{L}\p{N}-]+/gu, '-');

/** Valor de font-family para o campo "fonte": nome pronto, família instalada ou arquivo dos assets. */
function familia(fonte) {
	if (!fonte) return '';
	if (PILHAS[fonte]) return PILHAS[fonte];
	if (!ARQUIVO_DE_FONTE.test(fonte)) return /[",]/.test(fonte) ? fonte : `"${fonte}"`;
	if (!fontes.has(fonte)) {
		fontes.set(fonte, familiaDoArquivo(fonte));
		const a = asset(fonte);
		a.carregada = a.pronto.then(() => a.url && new FontFace(fontes.get(fonte), `url(${a.url})`).load().then((f) => { document.fonts.add(f); chegou(); })).catch(() => console.warn('Interface: fonte inválida: ' + fonte));
	}
	return `"${fontes.get(fonte)}", sans-serif`;
}

const emUrl = (nome) => { const { url } = asset(nome); return url ? `url("${url}")` : 'none'; };
/** No CSS do autor, url(asset:nome.png) aponta para um arquivo dos assets. */
const comAssets = (css) => css.replace(/url\(\s*(["']?)asset:([^"')]+)\1\s*\)/g, (_, aspas, nome) => emUrl(nome.trim()));

async function assetsProntos() {
	const esperar = () => Promise.all([...arquivos.values()].map((a) => a.carregada ?? a.pronto));
	await Promise.race([esperar(), new Promise((ok) => setTimeout(ok, 5000))]);
}

// ---------- aparência ----------

// Tudo o que o item define vira variável: assim o CSS do autor vence sem precisar de !important.
const BASE = `
.palco { position: absolute; left: 0; top: 0; transform-origin: 0 0; font: 500 20px/1.3 Inter, "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; color: #ecebe7; text-align: center; letter-spacing: normal; user-select: none; -webkit-font-smoothing: antialiased; }
.tela { position: absolute; inset: 0; font-family: var(--fonte, inherit); animation: surgir 0.18s ease-out; }
.item { position: absolute; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; font-family: var(--fonte, inherit); font-size: var(--tamanho, 20px); font-weight: var(--peso, 500); text-align: var(--alinhar, center); opacity: var(--opacidade, 1); overflow-wrap: break-word; }
.rotulo { position: relative; white-space: pre-wrap; }
.painel { opacity: 1; background: color-mix(in srgb, var(--cor, #121316) calc(var(--opacidade, 0.78) * 100%), transparent); border: var(--borda, 1px) solid var(--cor-borda, rgba(255, 255, 255, 0.11)); border-radius: var(--cantos, 14px); backdrop-filter: blur(10px); pointer-events: auto; }
.painel:where(.cheia) { border-width: var(--borda, 0px); border-radius: var(--cantos, 0px); backdrop-filter: none; pointer-events: none; }
.texto { color: var(--cor, #ecebe7); text-shadow: 0 1px 6px rgba(0, 0, 0, 0.55); }
.botao { padding: 0 10px; color: var(--cor-texto, #ecebe7); background: var(--cor, rgba(30, 31, 35, 0.82)); border: var(--borda, 1px) solid var(--cor-borda, rgba(255, 255, 255, 0.16)); border-radius: var(--cantos, 10px); font-weight: var(--peso, 600); cursor: pointer; pointer-events: auto; touch-action: none; transition: background-color 0.12s, border-color 0.12s, box-shadow 0.12s, filter 0.12s; }
.botao:where(.principal) { color: var(--cor-texto, #17181b); background: var(--cor, #ecebe7); }
.botao:where(.sobre) { background: var(--cor-sobre, color-mix(in srgb, var(--cor, rgba(30, 31, 35, 0.9)) 86%, white)); border-color: #e0a04a; box-shadow: 0 0 0 1px #e0a04a; }
.botao:where(.principal.sobre) { background: var(--cor-sobre, color-mix(in srgb, var(--cor, #ecebe7) 72%, white)); }
.botao:where(.apertado) { background: var(--cor-apertado, var(--cor-sobre, var(--cor, rgba(30, 31, 35, 0.95)))); translate: 0 1px; }
.botao:where(.principal.apertado) { background: var(--cor-apertado, var(--cor-sobre, var(--cor, #d8d7d2))); }
.botao:where(.desativado) { opacity: 0.42; cursor: default; }
.barra { color: var(--cor-texto, #ecebe7); background: rgba(14, 15, 18, 0.7); border: var(--borda, 1px) solid var(--cor-borda, rgba(255, 255, 255, 0.16)); border-radius: var(--cantos, 999px); font-size: var(--tamanho, 14px); font-weight: var(--peso, 600); text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6); }
.cheio { position: absolute; left: 2px; top: 2px; bottom: 2px; width: calc((100% - 4px) * var(--fracao, 1)); background: var(--cor, #e0a04a); border-radius: max(0px, calc(var(--cantos, 999px) - 2px)); }
.imagem { border: var(--borda, 0px) solid var(--cor-borda, #ecebe7); border-radius: var(--cantos, 0px); overflow: hidden; }
.imagem img { width: 100%; height: 100%; object-fit: contain; }
.imagem:where(.vazia) { border: 1px dashed rgba(255, 255, 255, 0.35); border-radius: 10px; background: rgba(30, 31, 35, 0.6); font-size: 14px; }
.item:where(.com-imagem) { background: var(--imagem) center / 100% 100% no-repeat; border: 0; box-shadow: none; backdrop-filter: none; }
.painel:where(.com-imagem) { opacity: var(--opacidade, 1); }
.botao:where(.com-imagem.sobre) { background: var(--imagem-sobre, var(--imagem)) center / 100% 100% no-repeat; filter: brightness(1.1); box-shadow: none; }
.botao:where(.com-imagem.apertado) { background: var(--imagem-apertado, var(--imagem-sobre, var(--imagem))) center / 100% 100% no-repeat; filter: brightness(0.94); }
.item:where(.com-imagem.fatiada) { background: none; border-style: solid; border-color: transparent; border-width: var(--fatias-px); border-image: var(--imagem) var(--fatias) fill / var(--fatias-px) stretch; padding: 0; }
.botao:where(.com-imagem.fatiada.sobre) { background: none; border-image-source: var(--imagem-sobre, var(--imagem)); }
.botao:where(.com-imagem.fatiada.apertado) { background: none; border-image-source: var(--imagem-apertado, var(--imagem-sobre, var(--imagem))); }
.editando, .editando * { pointer-events: none !important; animation: none !important; transition: none !important; }
@keyframes surgir { from { opacity: 0; translate: 0 6px; } }
`;

const VARIAVEIS = {
	cor: ['--cor'], corTexto: ['--cor-texto'], corBorda: ['--cor-borda'], corSobre: ['--cor-sobre'], corApertado: ['--cor-apertado'],
	cantos: ['--cantos', (v) => v + 'px'], borda: ['--borda', (v) => v + 'px'], tamanho: ['--tamanho', (v) => v + 'px'],
	peso: ['--peso', String], opacidade: ['--opacidade', String], alinhar: ['--alinhar', (v) => ({ esquerda: 'left', direita: 'right' })[v] ?? 'center'],
	fonte: ['--fonte', familia],
};

const claroOuEscuro = (cor) => (new THREE.Color(cor).getHSL({}, THREE.SRGBColorSpace).l > 0.55 ? '#17181b' : '#ecebe7');
const paraId = (nome) => nome.trim().replace(/\s+/g, '-');

function variaveisDe({ d }, dados) {
	const v = {};
	for (const [campo, [nome, formato]] of Object.entries(VARIAVEIS)) if (d[campo] !== undefined) v[nome] = formato ? formato(d[campo]) : d[campo];
	const alinhar = d.alinhar ?? (d.tipo === 'texto' ? (d.ancora ?? '').split('-').pop() : undefined);
	if (alinhar === 'esquerda' || alinhar === 'direita') v['--alinhar'] = alinhar === 'esquerda' ? 'left' : 'right';
	if (d.tipo === 'texto') { v['--tamanho'] ??= TIPOS.texto.tamanho + 'px'; v['--peso'] ??= (d.tamanho ?? 28) >= 32 ? '700' : '500'; }
	if (d.tipo === 'botao') { v['--tamanho'] ??= TIPOS.botao.tamanho + 'px'; if (d.cor && !d.corTexto) v['--cor-texto'] = claroOuEscuro(d.cor); }
	if (d.tipo === 'barra') v['--fracao'] = String(fracao(d, dados));
	if ((d.tipo === 'painel' || d.tipo === 'botao') && d.imagem) {
		v['--imagem'] = emUrl(d.imagem);
		if (d.imagemSobre) v['--imagem-sobre'] = emUrl(d.imagemSobre);
		if (d.imagemApertado) v['--imagem-apertado'] = emUrl(d.imagemApertado);
		if (d.fatias) { v['--fatias'] = String(d.fatias); v['--fatias-px'] = d.fatias + 'px'; }
	}
	return v;
}

// ---------- a camada ----------

/** Um desenhista: um elemento para pôr por cima do jogo (ou da vista do editor) e o retrato dele. */
export function criarCamada({ editando = false } = {}) {
	const elemento = document.createElement('div');
	elemento.className = 'me-hud';
	elemento.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;pointer-events:none;margin:0;padding:0;border:0;z-index:1';
	const raiz = elemento.attachShadow({ mode: 'open' });
	const base = document.createElement('style'), autor = document.createElement('style'), palco = document.createElement('div');
	base.textContent = BASE;
	palco.className = 'palco' + (editando ? ' editando' : '');
	raiz.append(base, autor, palco);

	const nos = new Map(); // uuid -> elemento da tela ou do item
	let tamanho = { largura: 0, altura: 0, escala: 1 }, assinatura = '', cssDoAutor = '', mudou = 0;
	// O que um script mexer direto no HTML também conta como mudança (o vídeo precisa ver).
	const vigia = new MutationObserver(() => mudou++);
	vigia.observe(palco, { subtree: true, childList: true, attributes: true, characterData: true });

	function noDe(objeto, pai) {
		let no = nos.get(objeto.uuid);
		if (!no) {
			const d = objeto.userData.ui;
			no = document.createElement('div');
			no.objeto = objeto;
			no.classList.add(...(d.tipo === 'tela' ? ['tela'] : ['item', d.tipo]));
			if (d.tipo === 'barra') no.append(Object.assign(document.createElement('div'), { className: 'cheio' }));
			if (['texto', 'botao', 'barra'].includes(d.tipo)) no.append((no.rotulo = Object.assign(document.createElement('span'), { className: 'rotulo' })));
			if (d.tipo === 'botao') no.setAttribute('role', 'button');
			no.style.display = 'none';
			nos.set(objeto.uuid, no);
		}
		if (no.parentNode !== pai) pai.append(no);
		if (no.nome !== objeto.name) { no.nome = objeto.name; no.id = paraId(objeto.name); }
		return no;
	}

	const definir = (no, chave, valor) => { if (no.style[chave] !== valor) no.style[chave] = valor; };

	function vestir(no, item, { dados, fase, apontado, apertado }) {
		const { objeto, d, r } = item;
		const texto = d.texto === undefined ? undefined : preencher(d.texto, dados, fase);
		const variaveis = variaveisDe(item, dados);
		const chave = JSON.stringify([r, d, texto, variaveis['--fracao'], versao, apontado === objeto, apertado === objeto]);
		if (no.chave === chave) return false;
		no.chave = chave;
		for (const nome of no.variaveis ?? []) if (!(nome in variaveis)) no.style.removeProperty(nome);
		for (const [nome, valor] of Object.entries(variaveis)) no.style.setProperty(nome, valor);
		no.variaveis = Object.keys(variaveis);
		Object.assign(no.style, { left: r.x + 'px', top: r.y + 'px', width: r.l + 'px', height: r.a + 'px' });
		// Classes do autor (campo "classe"), sem apagar o que um script tiver posto.
		const classes = String(d.classe ?? '').split(/\s+/).filter(Boolean);
		no.classList.remove(...(no.classes ?? []).filter((c) => !classes.includes(c)));
		if (classes.length) no.classList.add(...classes);
		no.classes = classes;
		const fundo = (d.tipo === 'painel' || d.tipo === 'botao') && !!d.imagem;
		for (const [classe, tem] of [['cheia', d.ancora === 'cheia'], ['principal', d.estilo === 'principal'], ['com-imagem', fundo], ['fatiada', fundo && d.fatias > 0], ['sobre', apontado === objeto], ['apertado', apertado === objeto], ['desativado', !!d.desativado]]) no.classList.toggle(classe, tem);
		// Só reescreve o texto quando ele muda: o que um script puser dentro do item continua lá.
		if (no.rotulo && texto !== no.texto) no.rotulo.textContent = no.texto = texto ?? '';
		if (d.tipo === 'imagem') {
			const url = d.imagem ? asset(d.imagem).url : '';
			no.classList.toggle('vazia', !url);
			if (url) {
				if (!no.figura) no.replaceChildren((no.figura = Object.assign(document.createElement('img'), { alt: '', draggable: false })));
				if (no.figura.getAttribute('src') !== url) no.figura.src = url;
			} else { no.figura = null; no.textContent = d.imagem || 'Sem imagem'; }
		}
		return true;
	}

	/**
	 * telas: todas (os elementos existem mesmo fechadas); abertas: as que aparecem, a última por cima.
	 * largura e altura em pixels de desenho; cssLargura e cssAltura, o espaço na página.
	 */
	function desenhar(telas, abertas, { largura, altura, cssLargura = largura, cssAltura = altura, ...estado }) {
		const disposicao = dispor(abertas, largura, altura);
		const { escala } = disposicao;
		const vivos = new Set();
		for (const tela of telas) {
			const no = noDe(tela, palco);
			vivos.add(tela.uuid);
			const ordem = abertas.indexOf(tela);
			definir(no, 'display', ordem < 0 ? 'none' : '');
			definir(no, 'zIndex', String(ordem + 1));
			const fonte = familia(tela.userData.ui.fonte);
			if (no.fonte !== fonte) { no.fonte = fonte; if (fonte) no.style.setProperty('--fonte', fonte); else no.style.removeProperty('--fonte'); mudou++; }
			tela.traverse((o) => { if (o !== tela && o.userData.ui) { noDe(o, no); vivos.add(o.uuid); } });
		}
		for (const [uuid, no] of nos) if (!vivos.has(uuid)) { no.remove(); nos.delete(uuid); mudou++; }
		const visiveis = new Map(disposicao.itens.map((item, i) => [item.objeto.uuid, { item, i }]));
		for (const [uuid, no] of nos) {
			if (no.classList.contains('tela')) continue;
			const visivel = visiveis.get(uuid);
			definir(no, 'display', visivel ? '' : 'none');
			if (!visivel) continue;
			definir(no, 'zIndex', String(visivel.i + 1));
			if (vestir(no, visivel.item, estado)) mudou++;
		}
		const css = telas.map((t) => t.userData.ui.css ?? '').filter(Boolean).join('\n');
		if (css + versao !== cssDoAutor) { cssDoAutor = css + versao; autor.textContent = comAssets(css); mudou++; }
		const fator = (cssLargura * escala) / largura;
		definir(elemento, 'width', cssLargura + 'px');
		definir(elemento, 'height', cssAltura + 'px');
		definir(palco, 'width', largura / escala + 'px');
		definir(palco, 'height', altura / escala + 'px');
		definir(palco, 'transform', `scale(${fator})`);
		tamanho = { largura, altura, escala };
		const nova = [largura, altura, abertas.map((t) => t.uuid), visiveis.size].join();
		if (nova !== assinatura) { assinatura = nova; mudou++; }
		return disposicao;
	}

	/** Desenha o que está na tela num canvas (o HTML vai dentro de um SVG): para fotos, vídeos e testes. */
	const canvas = document.createElement('canvas');
	let retratado = -1, fazendo = null;
	async function retratar() {
		await assetsProntos();
		const marca = mudou + versao;
		const { largura, altura, escala } = tamanho;
		if (!largura || !altura) return canvas;
		const folha = document.createElement('div');
		const estilo = document.createElement('style');
		const faces = [...fontes].filter(([arquivo]) => asset(arquivo).url).map(([arquivo, nome]) => `@font-face { font-family: "${nome}"; src: url(${asset(arquivo).url}); }`);
		estilo.textContent = [...faces, BASE, autor.textContent, '*, *::before, *::after { animation: none !important; transition: none !important; }'].join('\n');
		const copia = palco.cloneNode(true);
		copia.style.transform = `scale(${escala})`;
		for (const no of copia.querySelectorAll('.tela, .item')) if (no.style.display === 'none') no.remove();
		folha.append(estilo, copia);
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(folha)}</foreignObject></svg>`;
		const imagem = new Image();
		imagem.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
		await imagem.decode();
		if (canvas.width !== largura || canvas.height !== altura) { canvas.width = largura; canvas.height = altura; }
		const ctx = canvas.getContext('2d');
		ctx.clearRect(0, 0, largura, altura);
		ctx.drawImage(imagem, 0, 0);
		retratado = marca;
		return canvas;
	}

	return {
		elemento, desenhar, canvas,
		/** O elemento HTML de um item ou tela, pelo nome. */
		no: (nome) => [...nos.values()].find((n) => n.nome === nome) ?? null,
		/** Devolve o canvas em dia (refaz só quando algo mudou). */
		atualizar() {
			if (vigia.takeRecords().length) mudou++;
			if (!fazendo && retratado !== mudou + versao) fazendo = retratar().catch((e) => { console.warn('Não consegui retratar a interface: ' + e.message); return canvas; }).finally(() => (fazendo = null));
			return fazendo ?? Promise.resolve(canvas);
		},
	};
}

/** Interface como o jogo começa (ou uma tela pedida), num canvas: usada nas capturas do editor. */
export async function desenhoInicial(cena, largura, altura, tela) {
	const telas = telasDa(cena);
	const abertas = tela ? [tela] : emCamadas(telas.filter((t) => t.userData.ui.inicio !== false && t.visible));
	if (!abertas.length) return null;
	const camada = criarCamada();
	const desenhar = () => camada.desenhar(telas, abertas, { largura, altura });
	desenhar();
	await assetsProntos();
	desenhar(); // de novo, com as imagens e fontes que chegaram
	return camada.atualizar();
}

/** Carrega o que a interface da fase cita (antes de uma foto ou vídeo). */
export async function assetsDaInterface(cena) {
	const camada = criarCamada();
	camada.desenhar(telasDa(cena), telasDa(cena), { largura: 1280, altura: 720 });
	await assetsProntos();
}

// ---------- durante o jogo ----------

const publicado = () => !!globalThis.MEU_JOGO;
const programa = () => new URLSearchParams(location.search).has('programa') || !!window.opener;

export function criarInterface(cena, camera, renderer) {
	const jogo = window.jogo;
	const telas = telasDa(cena);
	const jogoCanvas = renderer.domElement;
	const abertas = []; // na ordem em que apareceram: a última fica por cima
	const ouvintes = new Map(); // nome do objeto -> funções de jogo.aoClicar
	let pausaManual = false, quadros = 0, apontado = null, apertado = null, foco = null, disposicao = { escala: 1, itens: [] };

	// Reiniciando a fase, o menu inicial já dispensado não volta a aparecer.
	const dispensadas = jogo?.reiniciando ? jogo.telasDispensadas : (jogo && (jogo.telasDispensadas = new Set()));
	const dadosNoInicio = structuredClone(jogo?.dados ?? {});
	for (const tela of emCamadas(telas)) {
		if (tela.userData.ui.inicio === false || dispensadas?.has(tela.uuid)) tela.visible = false;
		if (tela.visible) abertas.push(tela);
	}
	// No navegador não dá para fechar a página: o botão de sair some.
	if (publicado() && !programa()) cena.traverse((o) => { if (o.userData.ui?.acao === 'sair') o.visible = false; });

	/** Telas na tela agora. Scripts também podem ligar e desligar com this.visible. */
	function empilhadas() {
		for (let i = abertas.length - 1; i >= 0; i--) if (!abertas[i].visible) abertas.splice(i, 1);
		for (const t of telas) if (t.visible && !abertas.includes(t)) abertas.push(t);
		return abertas;
	}
	const modal = () => empilhadas().findLast((t) => t.userData.ui.pausa);
	const emFoco = () => empilhadas().findLast((t) => t.userData.ui.pausa || t.userData.ui.menu);
	const parado = () => pausaManual || !!modal();

	const achar = (nome) => {
		if (!nome) return null;
		const t = telas.find((o) => o.uuid === nome || o.name === nome);
		if (!t) console.warn(`Interface: não há tela chamada "${nome}".`);
		return t ?? null;
	};
	function abrir(nome) {
		const t = typeof nome === 'string' ? achar(nome) : nome;
		if (!t) return false;
		const i = abertas.indexOf(t);
		if (i >= 0) abertas.splice(i, 1);
		t.visible = true;
		abertas.push(t);
		foco = null;
		return true;
	}
	function fechar(nome) {
		const t = typeof nome === 'string' ? achar(nome) : nome ?? empilhadas().at(-1);
		if (!t) return false;
		t.visible = false;
		foco = null;
		return true;
	}
	const menuDePausa = () => telas.find((t) => t.userData.ui.pausa && t.userData.ui.inicio === false && t.userData.ui.tecla) ?? telas.find((t) => t.name === 'pausa');
	function pausar(valor = !parado()) {
		const menu = menuDePausa();
		if (valor) { if (menu) abrir(menu); else pausaManual = true; }
		else { pausaManual = false; if (menu) fechar(menu); }
	}

	function executarAcao(acao, alvo, objeto) {
		const tela = objeto && telaDe(objeto);
		if (acao === 'jogar') {
			if (alvo) return jogo?.irPara(alvo);
			pausaManual = false;
			if (tela) { jogo?.telasDispensadas?.add(tela.uuid); fechar(tela); }
		} else if (acao === 'fase') jogo?.irPara(alvo);
		else if (acao === 'proxima') jogo?.proxima();
		else if (acao === 'reiniciar') {
			// Pontos e outros dados voltam a como estavam quando a fase começou.
			if (jogo) { for (const k of Object.keys(jogo.dados)) delete jogo.dados[k]; Object.assign(jogo.dados, structuredClone(dadosNoInicio)); jogo.reiniciar(); }
		} else if (acao === 'abrir') {
			// De um menu para outro, troca; a partir do placar, abre por cima.
			if (abrir(alvo) && tela && tela.userData.ui.menu && tela.name !== alvo && tela.uuid !== alvo) fechar(tela);
		} else if (acao === 'fechar') fechar(alvo ? alvo : tela ?? undefined);
		else if (acao === 'pausar') pausar();
		else if (acao === 'inicio') jogo?.inicio();
		else if (acao === 'sair') {
			if (programa()) window.close();
			else console.log('Sair do jogo: fecha a janela no jogo publicado para Windows.');
		}
	}

	function acionar(objeto) {
		const d = objeto.userData.ui ?? objeto.userData.clique ?? {};
		for (const fn of ouvintes.get(objeto.name) ?? []) {
			try { fn.call(objeto, objeto); } catch (e) { console.error(e.message, e.stack); }
		}
		if (d.acao && d.acao !== 'nenhuma') executarAcao(d.acao, d.alvo, objeto);
	}

	/** Botões que dá para clicar agora (visíveis, ativos e não cobertos por um menu que pausa). */
	function clicaveis() {
		const pilha = empilhadas();
		const m = modal();
		const livres = new Set(m ? pilha.slice(pilha.indexOf(m)) : pilha);
		return disposicao.itens.filter((i) => i.d.tipo === 'botao' && !i.d.desativado && livres.has(i.tela));
	}

	// ----- camada por cima do jogo -----
	const dom = jogoCanvas.parentElement;
	const camada = telas.length && dom ? criarCamada() : null;
	if (camada) {
		if (!dom.style.position) dom.style.position = 'relative';
		dom.appendChild(camada.elemento);
	}

	function desenhar() {
		if (!camada) return;
		const largura = jogoCanvas.width, altura = jogoCanvas.height;
		const menu = emFoco();
		const marcado = apontado ?? (menu && foco?.visible && telaDe(foco) === menu ? foco : null);
		const css = { left: jogoCanvas.offsetLeft + 'px', top: jogoCanvas.offsetTop + 'px' };
		for (const [chave, valor] of Object.entries(css)) if (camada.elemento.style[chave] !== valor) camada.elemento.style[chave] = valor;
		disposicao = camada.desenhar(telas, empilhadas(), { largura, altura, cssLargura: jogoCanvas.offsetWidth || largura, cssAltura: jogoCanvas.offsetHeight || altura, dados: jogo?.dados, fase: jogo?.nomeFase, apontado: marcado, apertado });
	}

	if (jogo) {
		Object.assign(jogo, {
			abrir,
			fechar: (nome) => fechar(nome),
			pausar,
			aoClicar(nome, fn) { ouvintes.set(nome, [...(ouvintes.get(nome) ?? []), fn]); },
			elemento: (nome) => camada?.no(nome) ?? null, // para ir além: mexer no HTML e no CSS do item
			clicar(nome) { // usado pelo teste de jogo e por scripts
				desenhar();
				const botao = clicaveis().find((i) => i.objeto.name === nome)?.objeto ?? (parado() ? null : objetos3d().find((o) => o.name === nome));
				if (!botao) return false;
				acionar(botao);
				desenhar();
				return true;
			},
			interface: () => ({ abertas: empilhadas().map((t) => t.name), pausado: parado(), textos: disposicao.itens.filter((i) => i.d.texto).map((i) => `${i.objeto.name}: ${preencher(i.d.texto, jogo.dados, jogo.nomeFase)}`) }),
		});
		Object.defineProperty(jogo, 'pausado', { configurable: true, get: parado });
	}

	// ----- mouse e toque -----
	const raio = new THREE.Raycaster();
	const destacados = new Map(); // objeto 3D sob o ponteiro -> escala original
	function objetos3d() {
		const lista = [];
		cena.traverse((o) => { if (!o.userData.ui && (o.userData.clique || ouvintes.has(o.name)) && o !== cena) lista.push(o); });
		return lista;
	}
	/** O botão da interface em que o evento aconteceu, se der para clicar nele. */
	function botaoDo(evento) {
		const objeto = evento.composedPath()[0]?.closest?.('.botao')?.objeto;
		return objeto && clicaveis().some((i) => i.objeto === objeto) ? objeto : null;
	}
	/** Objeto 3D clicável sob o ponteiro, sobre o desenho do jogo. */
	function sob(evento) {
		const area = jogoCanvas.getBoundingClientRect();
		if (!area.width || !area.height) return null;
		const alvos = objetos3d();
		if (!alvos.length) return null;
		raio.setFromCamera(new THREE.Vector2(((evento.clientX - area.left) / area.width) * 2 - 1, 1 - ((evento.clientY - area.top) / area.height) * 2), camera);
		// Só procura na cena inteira (para ver se há algo na frente) quando o ponteiro está sobre um clicável.
		if (!raio.intersectObjects(alvos, true).length) return null;
		for (const toque of raio.intersectObjects(cena.children, true)) {
			let o = toque.object, visivel = true;
			for (let p = o; p; p = p.parent) visivel &&= p.visible;
			if (!visivel || (!o.isMesh && !o.isSprite) || o.userData.particula) continue;
			for (; o && o !== cena; o = o.parent) if (alvos.includes(o)) return o;
			return null; // algo na frente
		}
		return null;
	}
	function destacar(objeto) {
		for (const [o, escala] of destacados) if (o !== objeto) { o.scale.copy(escala); destacados.delete(o); }
		if (objeto && !destacados.has(objeto)) { destacados.set(objeto, objeto.scale.clone()); objeto.scale.multiplyScalar(1.06); }
		jogoCanvas.style.cursor = objeto ? 'pointer' : '';
	}
	function soltar(escolhido, evento) {
		if (!apertado) return;
		const mesmo = apertado === escolhido;
		apertado = null;
		if (!mesmo) return;
		acionar(escolhido);
		if (evento.pointerType === 'touch') { apontado = null; destacar(null); }
	}
	const consumir = (e) => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };

	// Na interface, os ouvintes ficam na própria camada: os de um script no item são atendidos antes.
	const naCamada = {
		pointerdown(e) {
			const botao = botaoDo(e);
			if (botao) { apertado = apontado = foco = botao; e.preventDefault(); }
			if (botao || parado()) e.stopPropagation(); // não chega à câmera nem aos scripts do jogo
		},
		pointermove(e) {
			apontado = botaoDo(e);
			if (apontado) foco = apontado;
			destacar(null);
		},
		pointerup(e) { if (apertado) { e.stopPropagation(); soltar(botaoDo(e), e); } },
		pointerleave() { apontado = null; },
	};
	// Fora da interface: o desenho do jogo (objetos 3D) e o teclado.
	const naPagina = {
		pointerdown(e) {
			if (!dom?.contains(e.target) || e.composedPath().includes(camada?.elemento)) return;
			const objeto = parado() ? null : sob(e);
			if (objeto) { apertado = objeto; consumir(e); }
			else if (parado()) consumir(e);
		},
		pointermove(e) {
			if (e.composedPath().includes(camada?.elemento)) return;
			apontado = null;
			destacar(dom?.contains(e.target) && !parado() ? sob(e) : null);
		},
		pointerup(e) {
			if (!apertado || e.composedPath().includes(camada?.elemento)) return;
			const objeto = dom?.contains(e.target) ? sob(e) : null;
			if (objeto === apertado) consumir(e);
			soltar(objeto, e);
		},
		keydown(e) {
			if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
			const onde = e.composedPath()[0];
			if (onde?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(onde?.tagName)) return; // digitando
			// No editor e na janela de teste, Esc para o jogo: lá o menu abre com P.
			const aperta = (tecla) => (tecla === 'Escape' ? e.code === 'KeyP' || (e.code === 'Escape' && publicado()) : !!tecla && e.code === tecla);
			const deTecla = telas.find((t) => aperta(t.userData.ui.tecla));
			if (deTecla) {
				consumir(e);
				if (deTecla.visible) fechar(deTecla);
				else if (!modal() || modal() === deTecla) abrir(deTecla); // um menu que pausa não é coberto pela tecla de outro
				return;
			}
			const menu = emFoco();
			if (!menu) return;
			const botoes = clicaveis().filter((i) => i.tela === menu).map((i) => i.objeto);
			if (!botoes.length) return;
			const atual = botoes.indexOf(foco);
			const passo = ['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'].includes(e.code) || (e.code === 'Tab' && !e.shiftKey) ? 1 : ['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(e.code) || e.code === 'Tab' ? -1 : 0;
			if (passo) { consumir(e); apontado = null; foco = botoes[atual < 0 ? (passo > 0 ? 0 : botoes.length - 1) : (atual + passo + botoes.length) % botoes.length]; }
			else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { consumir(e); acionar(botoes[Math.max(atual, 0)]); }
		},
	};
	for (const [tipo, fn] of Object.entries(naCamada)) camada?.elemento.addEventListener(tipo, fn);
	for (const [tipo, fn] of Object.entries(naPagina)) window.addEventListener(tipo, fn, true);

	desenhar();
	return {
		/** Menu que pausa na tela: o resto do jogo espera (o primeiro quadro sempre roda, para a câmera se posicionar). */
		pausado: () => quadros > 0 && parado(),
		atualizar() { quadros++; desenhar(); },
		/** Para fotos e vídeos: { canvas, atualizar() } com o retrato da interface. */
		camada: () => camada,
		parar() {
			for (const [tipo, fn] of Object.entries(naPagina)) window.removeEventListener(tipo, fn, true);
			destacar(null);
			camada?.elemento.remove();
		},
	};
}
