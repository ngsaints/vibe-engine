// Construtor de terrenos: criar, esculpir com pincel, pintar e ampliar.
import * as THREE from 'three';
import { estado, avisar, elemento, botao, aoMudarFases, chamar, enviarAsset, definirDado, painelLateral } from '../comum.js';
import { TerrenoGeometry, MATERIAIS, LADOS, RELEVOS, gerarRelevo, pincelar, copiar, ehTerreno } from '../runtime/terreno.js';
import { criarTerreno, ampliarTerreno, trocarGeometria, configurarTerreno, detalharTerreno, criarPlaneta, redimensionarPlaneta } from '../acoes/terreno.js';
import { RELEVOS_DE_PLANETA, PINCEIS_DE_PLANETA, gerarPlaneta, pincelarPlaneta, ehPlaneta } from '../runtime/planeta.js';
import { criar as criarFase, listar as listarFases } from '../acoes/fases.js';
import { CAMADAS, miniaturaDaCamada, vestirTerreno } from '../runtime/camadas.js';
import { icone, nomeDe } from './tema.js';
import { criarAguaNaCena, mudarOceano, abrirTracoDeAgua } from '../acoes/agua.js';
import { ESTILOS } from '../runtime/agua.js';
import { mudarVegetacao } from '../acoes/vegetacao.js';
import { abrirMapa, fecharMapa, pincelarVegetacao, completarVegetacao } from '../runtime/vegetacao.js';

const NOMES = { subir: 'Subir', descer: 'Descer', suavizar: 'Suavizar', aplanar: 'Aplanar', pintar: 'Pintar', furar: 'Furar', tapar: 'Tapar' };
const PINCEIS_DE_PLANTA = { plantar: ['Grama', 'grama'], florir: ['Flores', 'flor'], arrancar: ['Arrancar', 'arrancar'] };
const PINCEIS_DE_AGUA = { agua: ['Pintar água', 'agua'], secar: ['Secar', 'tapar'] };
const tituloDoPincel = (f) => NOMES[f] ?? { plantar: 'Plantar grama em', florir: 'Plantar flores em', arrancar: 'Arrancar plantas de' }[f] ?? 'Subir';
const ICONE_DA_FERRAMENTA = { subir: 'cima', descer: 'baixo', suavizar: 'suavizar', aplanar: 'aplanar', pintar: 'pintar', furar: 'furo', tapar: 'tapar' };
const ICONE_DO_LADO = { norte: 'cima', sul: 'baixo', leste: 'direita', oeste: 'esquerda' };
const pincel = { ferramenta: null, raio: 3, forca: 4, material: 'terra', ampliarMetros: 10, relevo: 'colinas', tamanho: 40, relevoDePlaneta: 'colinas', raioDePlaneta: 12, fundura: 0.8 };
const deAgua = () => pincel.ferramenta in PINCEIS_DE_AGUA;
const emDuasDimensoes = () => estado.editor.scene.userData.modo === '2d';
let painel, anel, disco, atualId = null;
let imagens = [];
const miniaturas = new Map();

async function buscarImagens() {
	const dados = await chamar('/api/assets').catch(() => null);
	const lista = dados?.assets.filter((a) => a.tipo === 'imagem').map((a) => a.nome) ?? imagens;
	if (lista.join() === imagens.join()) return;
	imagens = lista;
	desenhar();
}

/** origem: nome de um arquivo do Conteúdo ou um arquivo do computador. */
async function trocarImagem(terreno, camada, origem) {
	if (!origem) return;
	try {
		const arquivo = typeof origem === 'string' ? origem : await enviarAsset(origem);
		if (!/.(png|jpe?g|webp)$/i.test(arquivo)) throw new Error('Use uma imagem PNG, JPG ou WEBP.');
		configurarTerreno(terreno, { camada, arquivo }, false);
		pincel.ferramenta = 'pintar';
		pincel.material = camada;
		await buscarImagens();
	} catch (e) {
		avisar(e.message, true);
	}
	desenhar();
}

/** Paleta de camadas (como na Unity e na Unreal): clicar escolhe o que o pincel pinta. */
function paleta(terreno) {
	const dados = terreno.userData.terreno ?? {};
	const grade = elemento('div', 'me-camadas');
	for (const camada of MATERIAIS) {
		const b = elemento('button', 'me-camada' + (pincel.ferramenta === 'pintar' && pincel.material === camada ? ' me-escolhida' : ''));
		b.type = 'button';
		const amostra = elemento('span', 'me-amostra');
		if (camada === 'automatico') amostra.append(icone('efeitos'));
		else {
			if (!miniaturas.has(camada)) miniaturas.set(camada, miniaturaDaCamada(camada));
			const proprio = dados.imagens?.[camada];
			amostra.style.backgroundImage = `url("${proprio ? '/assets/' + encodeURIComponent(proprio) : miniaturas.get(camada)}")`;
		}
		b.append(amostra, elemento('span', '', camada === 'automatico' ? 'Auto' : nomeDe(camada)));
		if (camada !== 'automatico') {
			b.title = 'Clique para pintar. Solte uma imagem aqui para trocar a textura.';
			b.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].some((t) => t === 'Files' || t === 'application/x-meu-asset')) { e.preventDefault(); e.stopPropagation(); b.classList.add('me-alvo'); } });
			b.addEventListener('dragleave', () => b.classList.remove('me-alvo'));
			b.addEventListener('drop', (e) => {
				e.preventDefault();
				e.stopPropagation();
				const doConteudo = e.dataTransfer.getData('application/x-meu-asset');
				trocarImagem(terreno, camada, doConteudo || e.dataTransfer.files[0]);
			});
		}
		b.addEventListener('click', () => {
			pincel.ferramenta = 'pintar';
			pincel.material = camada;
			estado.editor.deselect();
			desenhar();
		});
		grade.append(b);
	}
	const itens = [elemento('div', 'me-subtitulo', 'Camadas de textura'), grade];
	if (pincel.ferramenta === 'pintar' && CAMADAS.includes(pincel.material)) {
		const nomes = [['', 'Padrão'], ...imagens.map((n) => [n, n])];
		itens.push(linha('Imagem da camada', selecao(nomes, dados.imagens?.[pincel.material] ?? '', (arquivo) => tentar(() => configurarTerreno(terreno, { camada: pincel.material, arquivo }, false)))));
		const seletor = elemento('input');
		seletor.type = 'file';
		seletor.hidden = true;
		seletor.accept = '.png,.jpg,.jpeg,.webp';
		const camada = pincel.material;
		seletor.addEventListener('change', () => trocarImagem(terreno, camada, seletor.files[0]));
		itens.push(botao(`Usar minha imagem em ${nomeDe(camada)}`, () => seletor.click(), { classe: 'me-largo', icone: 'imagem' }), seletor);
	}
	itens.push(linha('Tamanho da textura (m)', deslizante(dados.escala ?? 4, 1, 20, 0.5, (v) => { clearTimeout(paleta.espera); paleta.espera = setTimeout(() => tentar(() => configurarTerreno(terreno, { escala: v }, false)), 300); })));
	return itens;
}

/** Grama e flores: pincéis, preenchimento automático e aparência. */
function secaoDaVegetacao(terreno) {
	const d = completarVegetacao(terreno.userData.vegetacao);
	const mudar = (mudancas) => tentar(() => mudarVegetacao(terreno, mudancas, false));
	const grade = elemento('div', 'me-ferramentas');
	for (const [id, [nome, desenho]] of Object.entries(PINCEIS_DE_PLANTA)) grade.append(botao(nome, () => escolher(id), { classe: 'me-bloco' + (pincel.ferramenta === id ? ' me-destaque' : ''), icone: desenho }));
	const prontos = elemento('div', 'me-lados');
	prontos.append(
		botao('Cobrir de grama', () => mudar({ modo: 'cobrir', tipo: 'grama' }), { icone: 'grama' }),
		botao('Espalhar flores', () => mudar({ modo: 'cobrir', tipo: 'flores' }), { icone: 'flor' }));
	const itens = [elemento('div', 'me-subtitulo', 'Vegetação'), grade, prontos];
	if (!terreno.userData.vegetacao) return itens;
	const ajuste = (chave, min, max, passo) => deslizante(d[chave], min, max, passo, (v) => { clearTimeout(secaoDaVegetacao.espera); secaoDaVegetacao.espera = setTimeout(() => mudar({ [chave]: v }), 300); });
	const cor = (chave) => { const i = elemento('input', 'me-campo'); i.type = 'color'; i.value = d[chave]; i.addEventListener('change', () => mudar({ [chave]: i.value })); return i; };
	const seletor = elemento('input');
	seletor.type = 'file';
	seletor.hidden = true;
	seletor.accept = '.png,.webp';
	seletor.addEventListener('change', async () => {
		if (!seletor.files[0]) return;
		try {
			const textura = await enviarAsset(seletor.files[0]);
			await buscarImagens();
			mudar({ textura });
		} catch (e) {
			avisar(e.message, true);
		}
	});
	itens.push(
		linha('Altura (m)', ajuste('altura', 0.15, 1.5, 0.05)),
		linha('Densidade', ajuste('densidade', 0.2, 2.5, 0.1)),
		linha('Vento', ajuste('vento', 0, 3, 0.1)),
		linha('Cor da ponta', cor('cor')),
		linha('Cor da base', cor('corBase')),
		linha('Desenho da grama', selecao([['', 'Pronto'], ...imagens.map((n) => [n, n])], d.textura ?? '', (textura) => mudar({ textura }))),
		botao('Usar minha imagem de tufo', () => seletor.click(), { classe: 'me-largo', icone: 'imagem' }), seletor,
		botao('Remover a vegetação', () => mudar({ modo: 'limpar' }), { classe: 'me-largo', icone: 'lixeira' }));
	return itens;
}

const terrenos = () => estado.editor.scene.children.filter((o) => ehTerreno(o) || ehPlaneta(o));
const atual = () => terrenos().find((t) => t.uuid === atualId) ?? terrenos()[0] ?? null;

function tentar(fn) {
	try { fn(); } catch (e) { avisar(e.message, true); }
	desenhar();
}

function linha(rotulo, controle) {
	const l = elemento('label', 'me-linha');
	l.append(elemento('span', '', rotulo), controle);
	return l;
}

function selecao(opcoes, valor, aoMudar) {
	const s = elemento('select', 'me-campo');
	for (const [v, t] of opcoes) s.add(new Option(t, v, false, v === valor));
	s.addEventListener('change', () => aoMudar(s.value));
	return s;
}

function deslizante(valor, min, max, passo, aoMudar) {
	const caixa = elemento('span', 'me-deslizante');
	const i = elemento('input'), numero = elemento('b', '', valor);
	Object.assign(i, { type: 'range', min, max, step: passo, value: valor });
	i.addEventListener('input', () => { numero.textContent = i.value; aoMudar(Number(i.value)); });
	caixa.append(i, numero);
	return caixa;
}

/** Abre o painel já com o pincel de água na mão (usado pelo botão do fim do painel e pelo painel da água). */
export function abrirPincelDeAgua() {
	if (painel.hidden) alternarTerreno();
	pincel.ferramenta = 'agua';
	estado.editor.deselect();
	anel.visible = disco.visible = false;
	desenhar();
	painel.scrollTop = 0;
}

function escolher(ferramenta) {
	pincel.ferramenta = pincel.ferramenta === ferramenta ? null : ferramenta;
	if (!pincel.ferramenta) disco.visible = false;
	if (pincel.ferramenta) estado.editor.deselect(); // sem o controle de mover por cima do pincel
	anel.visible = disco.visible = false;
	desenhar();
}

const opcoesDeRelevo = (lista) => lista.map((r) => [r, nomeDe(r)]);

/** Pincel de água: pinta lagos e rios onde o mouse passar, em qualquer tipo de fase. */
function secaoDoPincelDeAgua(terreno) {
	const grade = elemento('div', 'me-ferramentas');
	for (const [id, [nome, desenho]] of Object.entries(PINCEIS_DE_AGUA)) grade.append(botao(nome, () => escolher(id), { classe: 'me-bloco' + (pincel.ferramenta === id ? ' me-destaque' : ''), icone: desenho }));
	const itens = [elemento('div', 'me-subtitulo', 'Água com pincel'), grade];
	if (!deAgua()) return itens;
	itens.push(linha('Raio do pincel (m)', deslizante(pincel.raio, 0.5, 12, 0.25, (v) => (pincel.raio = v))));
	if (pincel.ferramenta === 'agua' && !emDuasDimensoes()) itens.push(linha('Fundura (m)', deslizante(pincel.fundura, 0.2, 4, 0.1, (v) => (pincel.fundura = v))));
	itens.push(elemento('div', 'me-texto', emDuasDimensoes() ? 'Arraste na vista para pintar a água de lado.' : terreno ? 'Arraste sobre o relevo: o leito é cavado e a água entra. Para rios, passe o pincel pelo caminho.' : 'Arraste sobre o chão. Sem terreno a água fica rasa, por cima; com um terreno o leito é cavado.'));
	return itens;
}

/** Oceano em volta do planeta. */
function secaoDoOceano(planeta) {
	const d = planeta.userData.agua;
	const mudar = (mudancas) => tentar(() => mudarOceano(planeta, mudancas, false));
	const titulo = elemento('div', 'me-subtitulo', 'Oceano');
	if (!d || d.semMar) return [titulo, botao('Adicionar oceano', () => mudar({ comMar: true }), { classe: 'me-largo', icone: 'agua' })];
	const ajuste = (chave, min, max, passo) => deslizante(d[chave], min, max, passo, (v) => { clearTimeout(secaoDoOceano.espera); secaoDoOceano.espera = setTimeout(() => mudar({ [chave]: v }), 300); });
	return [titulo,
		linha('Estilo', selecao(Object.keys(ESTILOS).map((e) => [e, nomeDe(e)]), d.estilo, (estilo) => mudar({ estilo }))),
		linha('Nível do mar (m)', ajuste('nivel', -3, 3, 0.05)),
		linha('Ondas', ajuste('ondas', 0, 2, 0.05)),
		linha('Espuma', ajuste('espuma', 0, 1, 0.05)),
		linha('Transparência (m)', ajuste('clareza', 0.1, 8, 0.1)),
		linha('Qualidade', selecao([['alta', 'Alta'], ['leve', 'Leve']], d.qualidade, (qualidade) => mudar({ qualidade }))),
		botao('Remover o oceano', () => mudar({ remover: true }), { classe: 'me-largo', icone: 'lixeira' })];
}

/** Tamanho e relevo pronto do planeta escolhido. */
function secaoDoPlaneta(planeta) {
	let raio = planeta.geometry.dados.raio;
	return [
		elemento('div', 'me-subtitulo', 'Tamanho'),
		linha('Raio (m)', deslizante(raio, 4, 60, 1, (v) => (raio = v))),
		botao('Aplicar tamanho', () => tentar(() => redimensionarPlaneta(planeta, raio, false)), { classe: 'me-largo', icone: 'planeta' }),
		elemento('div', 'me-subtitulo', 'Relevo pronto'),
		linha('Tipo', selecao(opcoesDeRelevo(RELEVOS_DE_PLANETA), pincel.relevoDePlaneta, (v) => (pincel.relevoDePlaneta = v))),
		botao('Gerar de novo', () => tentar(() => {
			const dados = copiar(planeta.geometry.dados);
			gerarPlaneta(dados, pincel.relevoDePlaneta, { semente: Math.floor(Math.random() * 1000) });
			trocarGeometria(planeta, dados, `relevo de ${planeta.name}`, false);
		}), { icone: 'atualizar' }),
	];
}

async function faseDePlaneta() {
	try {
		const { fases } = await listarFases();
		let nome = 'Planeta';
		for (let n = 2; fases.some((f) => f.nome === nome); n++) nome = `Planeta ${n}`;
		alternarTerreno();
		await criarFase({ nome, base: 'planeta' });
		avisar(`Fase "${nome}" pronta: aperte Jogar`);
	} catch (e) {
		avisar(e.message, true);
	}
}

/** Um segundo planeta (uma lua) ao lado do último: o personagem é puxado pelo mais próximo. */
function outroPlaneta() {
	const planetas = terrenos().filter(ehPlaneta);
	const ultimo = planetas.at(-1);
	const raio = pincel.raioDePlaneta;
	const x = ultimo.position.x + ultimo.geometry.dados.raio * ultimo.scale.x + raio + 4;
	const novo = criarPlaneta({ nome: `planeta_${planetas.length + 1}`, raio, relevo: pincel.relevoDePlaneta, semente: planetas.length * 7 + 1, posicao: { x, y: ultimo.position.y, z: ultimo.position.z } }, false);
	atualId = novo.uuid;
	estado.editor.deselect();
}

function desenhar() {
	if (painel.hidden) return;
	const terreno = atual();
	atualId = terreno?.uuid ?? null;
	const redondo = ehPlaneta(terreno);
	if (redondo && pincel.ferramenta && !deAgua() && !PINCEIS_DE_PLANETA.includes(pincel.ferramenta)) pincel.ferramenta = 'subir';
	if (!terreno && !deAgua()) pincel.ferramenta = null;
	const cabecalho = elemento('div', 'me-cabecalho');
	const titulo = elemento('div', 'me-titulo me-com-icone');
	titulo.append(icone(redondo ? 'planeta' : 'terreno'), elemento('span', '', redondo ? 'Planeta' : 'Terreno'));
	cabecalho.append(titulo, botao('', alternarTerreno, { classe: 'me-quadrado', icone: 'fechar', titulo: 'Fechar' }));
	const itens = [cabecalho];
	if (terreno) {
		if (terrenos().length > 1) itens.push(linha('Editando', selecao(terrenos().map((t) => [t.uuid, t.name]), terreno.uuid, (v) => { atualId = v; desenhar(); })));
		const ferramentas = elemento('div', 'me-ferramentas');
		for (const [id, nome] of Object.entries(NOMES).filter(([id]) => !redondo || PINCEIS_DE_PLANETA.includes(id))) ferramentas.append(botao(nome, () => escolher(id), { classe: 'me-bloco' + (pincel.ferramenta === id ? ' me-destaque' : ''), icone: ICONE_DA_FERRAMENTA[id] }));
		itens.push(ferramentas, ...secaoDoPincelDeAgua(terreno));
		if (!deAgua()) itens.push(
			linha('Raio do pincel (m)', deslizante(pincel.raio, 0.25, 20, 0.25, (v) => (pincel.raio = v))),
			linha('Força', deslizante(pincel.forca, 0.5, 15, 0.5, (v) => (pincel.forca = v))));
		if (!deAgua()) itens.push(elemento('div', 'me-texto', pincel.ferramenta ? `Passe o mouse no ${redondo ? 'planeta' : 'terreno'} e segure o botão esquerdo. O círculo azul é o pincel.` : 'Escolha uma ferramenta ou uma camada para começar.'));
		itens.push(...paleta(terreno));
		if (!redondo) itens.push(...secaoDaVegetacao(terreno));
	}
	if (redondo) {
		itens.push(...secaoDoOceano(terreno), ...secaoDoPlaneta(terreno), elemento('div', 'me-subtitulo', 'Outro planeta'),
			linha('Raio do novo (m)', deslizante(pincel.raioDePlaneta, 4, 40, 1, (v) => (pincel.raioDePlaneta = v))),
			botao('Criar outro planeta', () => tentar(outroPlaneta), { classe: 'me-destaque', icone: 'mais' }));
		return painel.replaceChildren(...itens);
	}
	if (terreno) {
		const { dados } = terreno.geometry;
		itens.push(elemento('div', 'me-subtitulo', 'Detalhe'), linha(`Células de ${Math.round((dados.largura / (dados.nx - 1)) * 100)} cm`, botao('Mais detalhe', () => tentar(() => detalharTerreno(terreno, false)), { icone: 'mais' })));

		itens.push(elemento('div', 'me-subtitulo', 'Ampliar'));
		itens.push(linha('Metros', deslizante(pincel.ampliarMetros, 2, 40, 1, (v) => (pincel.ampliarMetros = v))));
		const lados = elemento('div', 'me-lados');
		for (const lado of LADOS) lados.append(botao(nomeDe(lado), () => tentar(() => ampliarTerreno(terreno, lado, pincel.ampliarMetros, false)), { icone: ICONE_DO_LADO[lado] }));
		itens.push(lados, elemento('div', 'me-subtitulo', 'Relevo pronto'));
		itens.push(linha('Tipo', selecao(RELEVOS.map((r) => [r, nomeDe(r)]), pincel.relevo, (v) => (pincel.relevo = v))));
		itens.push(botao('Gerar de novo', () => tentar(() => {
			const dados = copiar(terreno.geometry.dados);
			gerarRelevo(dados, pincel.relevo, { semente: Math.floor(Math.random() * 1000) });
			trocarGeometria(terreno, dados, `relevo de ${terreno.name}`, false);
		}), { icone: 'atualizar' }));
		itens.push(elemento('div', 'me-subtitulo', 'Outro terreno'));
	} else {
		itens.push(...secaoDoPincelDeAgua(null), elemento('div', 'me-subtitulo', 'Terreno'), elemento('div', 'me-texto', 'Esta fase ainda não tem terreno. Ao criar um, o chão plano sai junto (Ctrl+Z desfaz).'));
	}
	itens.push(linha('Lado (metros)', deslizante(pincel.tamanho, 10, 120, 5, (v) => (pincel.tamanho = v))));
	if (!terreno) itens.push(linha('Relevo', selecao(RELEVOS.map((r) => [r, nomeDe(r)]), pincel.relevo, (v) => (pincel.relevo = v))));
	itens.push(botao('Criar terreno', () => tentar(() => {
		const novo = criarTerreno({ nome: terrenos().length ? `terreno_${terrenos().length + 1}` : 'terreno', largura: pincel.tamanho, profundidade: pincel.tamanho, relevo: pincel.relevo }, false);
		atualId = novo.uuid;
		pincel.ferramenta = 'subir'; // o pincel já fica na mão
		estado.editor.deselect();
	}), { classe: 'me-destaque', icone: 'mais' }));
	itens.push(elemento('div', 'me-subtitulo', 'Água'), elemento('div', 'me-texto', 'Para lagos e rios, pinte com o pincel. Já o retângulo aparece no centro da vista, um pouco acima do chão: cave o terreno e ajuste o nível movendo o objeto.'),
		botao('Pintar água com o pincel', abrirPincelDeAgua, { classe: 'me-largo me-destaque', icone: 'agua' }),
		botao('Adicionar um retângulo de água', () => tentar(() => {
			const nova = criarAguaNaCena({ nome: 'agua', largura: terreno ? Math.min(60, Math.round(terreno.geometry.dados.largura)) : 20, profundidade: terreno ? Math.min(60, Math.round(terreno.geometry.dados.profundidade)) : 20 }, false);
			alternarTerreno(); // o painel do objeto aparece, com os ajustes da água
			estado.editor.select(nova);
		}), { classe: 'me-largo', icone: 'agua' }));
	itens.push(elemento('div', 'me-subtitulo', 'Planeta'), elemento('div', 'me-texto', 'Uma fase nova, já jogável, em que se anda em volta de uma bola.'),
		botao('Nova fase de planeta', faseDePlaneta, { classe: 'me-largo', icone: 'planeta' }));
	painel.replaceChildren(...itens);
}

export function alternarTerreno() {
	painel.hidden = !painel.hidden;
	if (painel.hidden) { anel.visible = disco.visible = false; estado.editor.signals.cameraChanged.dispatch(estado.editor.camera); }
	document.body.classList.toggle('me-terreno-aberto', !painel.hidden);
	if (!painel.hidden) {
		if (atual()) pincel.ferramenta ??= 'subir';
		if (pincel.ferramenta) estado.editor.deselect();
		buscarImagens();
	}
	desenhar();
}

const mudarPlantas = (terreno, vegetacao) => definirDado(terreno, 'vegetacao', vegetacao, false);

function montarPincel() {
	const { editor } = estado;
	const area = document.getElementById('viewport');
	const raio = new THREE.Raycaster();
	const mouse = new THREE.Vector2();
	let traco = null;

	anel = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3)), new THREE.LineBasicMaterial({ color: '#4c63f0', depthTest: false }));
	anel.visible = false;
	anel.frustumCulled = false;
	anel.renderOrder = 999;
	editor.sceneHelpers.add(anel);
	// miolo translúcido, para o pincel ficar fácil de ver
	const indices = [];
	for (let n = 0; n < 64; n++) indices.push(64, n, (n + 1) % 64);
	disco = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(65 * 3), 3)), new THREE.MeshBasicMaterial({ color: '#4c63f0', transparent: true, opacity: 0.22, depthTest: false, side: THREE.DoubleSide }));
	disco.geometry.setIndex(indices);
	disco.visible = false;
	disco.frustumCulled = false;
	disco.renderOrder = 998;
	disco.raycast = () => {};
	editor.sceneHelpers.add(disco);

	const redesenhar = () => editor.signals.cameraChanged.dispatch(editor.camera);

	/** Onde o pincel de água toca: no 2D, o plano de frente; no 3D, o relevo, o chão ou o nível zero. */
	function toqueDeAgua() {
		if (emDuasDimensoes()) {
			const ponto = raio.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
			return ponto && { terreno: null, ponto, normal: new THREE.Vector3(0, 0, 1) };
		}
		const achados = raio.intersectObjects(editor.scene.children, true).filter((a) => a.object.isMesh && a.object.visible && !a.object.userData.particula);
		const achado = achados.find((a) => ehTerreno(a.object) || ehPlaneta(a.object)) ?? achados[0];
		if (achado) {
			const normal = ehPlaneta(achado.object) ? achado.point.clone().sub(achado.object.getWorldPosition(new THREE.Vector3())).normalize() : new THREE.Vector3(0, 1, 0);
			return { terreno: achado.object, ponto: achado.point, normal };
		}
		const ponto = raio.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
		return ponto && { terreno: null, ponto, normal: new THREE.Vector3(0, 1, 0) };
	}

	function toque(e) {
		const r = area.getBoundingClientRect();
		mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
		raio.setFromCamera(mouse, editor.viewportCamera);
		if (deAgua()) return toqueDeAgua();
		const terreno = atual();
		if (!terreno) return null;
		const achado = raio.intersectObject(terreno, false)[0];
		return achado && { terreno, ponto: achado.point, local: terreno.worldToLocal(achado.point.clone()) };
	}

	function desenharAnel(t) {
		const p = anel.geometry.attributes.position;
		if (deAgua()) {
			const lado = new THREE.Vector3(1, 0, 0).cross(t.normal);
			if (lado.lengthSq() < 0.01) lado.set(0, 0, 1).cross(t.normal);
			lado.normalize();
			const outro = t.normal.clone().cross(lado);
			const v = new THREE.Vector3(), miolo = disco.geometry.attributes.position;
			for (let n = 0; n < 64; n++) {
				v.copy(t.ponto).addScaledVector(t.normal, 0.2).addScaledVector(lado, Math.cos((n / 64) * Math.PI * 2) * pincel.raio).addScaledVector(outro, Math.sin((n / 64) * Math.PI * 2) * pincel.raio);
				p.setXYZ(n, v.x, v.y, v.z);
				miolo.setXYZ(n, v.x, v.y, v.z);
			}
			v.copy(t.ponto).addScaledVector(t.normal, 0.2);
			miolo.setXYZ(64, v.x, v.y, v.z);
			p.needsUpdate = miolo.needsUpdate = true;
			anel.visible = disco.visible = true;
			return;
		}
		const { dados } = t.terreno.geometry;
		const redondo = ehPlaneta(t.terreno);
		// No planeta o anel deita sobre a bola; no terreno, acompanha a altura de cada ponto.
		const alcance = t.local.length();
		const lado = new THREE.Vector3(0, 0, 1).cross(t.local).normalize();
		if (!lado.lengthSq()) lado.set(1, 0, 0);
		const outro = t.local.clone().normalize().cross(lado);
		const alturaEm = (x, z) => {
			const i = Math.round(THREE.MathUtils.clamp(x / dados.largura + 0.5, 0, 1) * (dados.nx - 1));
			const j = Math.round(THREE.MathUtils.clamp(z / dados.profundidade + 0.5, 0, 1) * (dados.nz - 1));
			return dados.alturas[j * dados.nx + i];
		};
		const v = new THREE.Vector3();
		for (let n = 0; n < 64; n++) {
			const c = (Math.cos((n / 64) * Math.PI * 2) * pincel.raio) / t.terreno.scale.x;
			const s = (Math.sin((n / 64) * Math.PI * 2) * pincel.raio) / t.terreno.scale.x;
			if (redondo) t.terreno.localToWorld(v.copy(t.local).addScaledVector(lado, c).addScaledVector(outro, s).setLength(alcance + 0.12));
			else t.terreno.localToWorld(v.set(t.local.x + c, alturaEm(t.local.x + c, t.local.z + s) + 0.08, t.local.z + s));
			p.setXYZ(n, v.x, v.y, v.z);
		}
		p.needsUpdate = true;
		anel.visible = true;
		const miolo = disco.geometry.attributes.position;
		for (let n = 0; n < 64; n++) miolo.setXYZ(n, p.getX(n), p.getY(n), p.getZ(n));
		if (redondo) t.terreno.localToWorld(v.copy(t.local).setLength(alcance + 0.12));
		else t.terreno.localToWorld(v.set(t.local.x, alturaEm(t.local.x, t.local.z) + 0.08, t.local.z));
		miolo.setXYZ(64, v.x, v.y, v.z);
		miolo.needsUpdate = true;
		disco.visible = true;
	}

	function aplicar() {
		if (!traco) return;
		if (traco.agua) {
			const t = traco.toque, agora = performance.now();
			// só quando o mouse andou o bastante (ou na primeira vez), no máximo umas oito vezes por segundo
			if (t && agora - traco.antes > 120 && (!traco.ultimo || traco.ultimo.distanceTo(t.ponto) > pincel.raio * 0.3)) {
				traco.antes = agora;
				traco.ultimo = t.ponto.clone();
				try { traco.agua.passar(t.ponto, t.terreno); } catch (e) { avisar(e.message, true); return terminar(); }
				redesenhar();
			}
			return requestAnimationFrame(aplicar);
		}
		const agora = performance.now();
		const dt = Math.min((agora - traco.antes) / 1000, 0.1);
		traco.antes = agora;
		if (traco.alvo && traco.grade) {
			// Plantas: o mapa vai direto no terreno enquanto o traço dura; o desfazer é gravado ao soltar.
			const arrancando = pincel.ferramenta === 'arrancar';
			pincelarVegetacao(traco.grade, { camada: arrancando ? 'tudo' : pincel.ferramenta === 'florir' ? 'flores' : 'grama', x: traco.alvo.x, z: traco.alvo.z, raio: pincel.raio / traco.terreno.scale.x, quanto: arrancando ? -Math.min(1, pincel.forca * dt) : Math.min(1, pincel.forca / 8) });
			if (agora - traco.gravado > 120) {
				traco.gravado = agora;
				traco.terreno.userData = { ...traco.terreno.userData, vegetacao: { ...traco.base, mapa: fecharMapa(traco.grade) } };
			}
			traco.mudou = true;
			redesenhar();
		} else if (traco.alvo) {
			const geometria = traco.terreno.geometry;
			const passada = { acao: pincel.ferramenta, raio: pincel.raio / traco.terreno.scale.x, intensidade: pincel.forca * dt * (pincel.ferramenta === 'suavizar' || pincel.ferramenta === 'aplanar' ? 1.5 : 1), altura: traco.altura, material: pincel.material };
			if (ehPlaneta(traco.terreno)) pincelarPlaneta(geometria.dados, { ...passada, ponto: traco.alvo });
			else pincelar(geometria.dados, { ...passada, x: traco.alvo.x, z: traco.alvo.z });
			geometria.atualizar();
			traco.mudou = true;
			redesenhar();
		}
		requestAnimationFrame(aplicar);
	}

	function terminar() {
		if (!traco) return;
		if (traco.agua) {
			const { agua } = traco;
			traco = null;
			try { agua.fechar(false); } catch (e) { avisar(e.message, true); }
			redesenhar();
			return desenhar();
		}
		const { terreno, antesDoTraco, mudou } = traco;
		const { grade, base, original } = traco;
		traco = null;
		if (!mudou) return;
		if (grade) {
			terreno.userData = original; // o "desfazer" volta a este estado
			mudarPlantas(terreno, { ...base, mapa: fecharMapa(grade) });
			return desenhar();
		}
		const depois = copiar(terreno.geometry.dados);
		terreno.geometry.dados.alturas.set(antesDoTraco.alturas); // o "desfazer" volta a este estado
		terreno.geometry.dados.pintura.set(antesDoTraco.pintura);
		terreno.geometry.atualizar();
		trocarGeometria(terreno, depois, `${tituloDoPincel(pincel.ferramenta).toLowerCase()} ${terreno.name}`, false);
		redesenhar();
	}

	const ativo = () => !painel.hidden && pincel.ferramenta && !estado.jogando;
	area.addEventListener('pointerdown', (e) => {
		if (!ativo() || e.button !== 0 || e.target.tagName !== 'CANVAS') return;
		const t = toque(e);
		if (!t) return;
		e.preventDefault();
		e.stopPropagation();
		e.target.setPointerCapture(e.pointerId);
		if (deAgua()) {
			traco = { agua: abrirTracoDeAgua({ raio: pincel.raio, fundura: pincel.fundura, apagar: pincel.ferramenta === 'secar' }), toque: t, antes: 0 };
			return aplicar();
		}
		traco = { terreno: t.terreno, alvo: t.local, altura: ehPlaneta(t.terreno) ? t.local.length() - t.terreno.geometry.dados.raio : t.local.y, antes: performance.now() - 33, antesDoTraco: copiar(t.terreno.geometry.dados), mudou: false };
		if (PINCEIS_DE_PLANTA[pincel.ferramenta]) {
			const base = completarVegetacao(t.terreno.userData.vegetacao);
			Object.assign(traco, { base, original: t.terreno.userData, grade: abrirMapa(base, t.terreno.geometry.dados), gravado: 0 });
		}
		aplicar();
	}, true);
	area.addEventListener('pointermove', (e) => {
		if (!ativo()) return;
		const t = toque(e);
		if (traco?.agua) traco.toque = t;
		else if (traco) traco.alvo = t?.local ?? null;
		if (t) desenharAnel(t);
		else anel.visible = disco.visible = false;
		redesenhar();
	}, true);
	window.addEventListener('pointerup', terminar, true);
}

export function montarTerreno() {
	painel = elemento('div', 'me-vidro me-painel me-painel-terreno');
	painel.hidden = true;
	document.body.appendChild(painel);
	painelLateral(painel, alternarTerreno);
	montarPincel();
	// Mantém as camadas ligadas em todo terreno da cena aberta (criado, carregado ou alterado).
	const vestir = () => { let mudou = false; estado.editor.scene.traverse((o) => { mudou = vestirTerreno(o) || mudou; }); if (mudou) estado.editor.signals.cameraChanged.dispatch(estado.editor.camera); };
	setInterval(vestir, 500);
	window.addEventListener('me-textura', () => estado.editor.signals.cameraChanged.dispatch(estado.editor.camera));
	aoMudarFases.ouvir(vestir);
	for (const s of [estado.editor.signals.objectAdded, estado.editor.signals.materialChanged, estado.editor.signals.historyChanged]) s.add(vestir);
	aoMudarFases.ouvir(() => { atualId = null; desenhar(); });
	const { signals } = estado.editor;
	for (const s of [signals.objectAdded, signals.objectRemoved]) s.add(() => desenhar());
	signals.startPlayer.add(() => { if (!painel.hidden) alternarTerreno(); });
}
