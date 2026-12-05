// Navegador de conteúdo (estilo Unreal): lista os assets do projeto, envia arquivos e arrasta para a cena.
import * as THREE from 'three';
import { estado, avisar, chamar, elemento, botao, urlAsset } from '../comum.js';
import { colocarAsset, carregarModelo } from '../acoes/assets.js';
import { icone } from './tema.js';
import { aplicarTextura } from '../acoes/texturas.js';
import { mudarComCeu } from '../acoes/iluminacao.js';
import { temPlaneta, planetaDe, cimaEm, superficie } from '../runtime/planeta.js';

const ALTURA = 176;
const MARGEM = 12;
const TIPO_ARRASTE = 'application/x-meu-asset';
let painel, grade, abas, aberto = false, assinatura = '', filtro = 'tudo';
const ABAS = [['tudo', 'Tudo'], ['modelo', 'Modelos'], ['imagem', 'Texturas'], ['ceu', 'Céus'], ['fonte', 'Fontes'], ['som', 'Sons']];
const miniaturas = new Map();
let filaMiniaturas = Promise.resolve();
let pintor;

function miniaturaDeModelo(arquivo, img) {
	if (miniaturas.has(arquivo)) return (img.src = miniaturas.get(arquivo));
	filaMiniaturas = filaMiniaturas.then(async () => {
		const modelo = await carregarModelo(arquivo);
		pintor ??= new THREE.WebGLRenderer({ antialias: true, alpha: true });
		pintor.setSize(96, 96);
		const cena = new THREE.Scene();
		cena.add(new THREE.HemisphereLight('#ffffff', '#555555', 3), modelo);
		modelo.updateMatrixWorld(true);
		const caixa = new THREE.Box3().setFromObject(modelo);
		const centro = caixa.getCenter(new THREE.Vector3());
		const raio = caixa.getSize(new THREE.Vector3()).length() / 2 || 1;
		const camera = new THREE.PerspectiveCamera(35, 1, raio / 100, raio * 20);
		camera.position.copy(centro).add(new THREE.Vector3(0.6, 0.4, 1).normalize().multiplyScalar(raio * 3.2));
		camera.lookAt(centro);
		pintor.render(cena, camera);
		if (caixa.isEmpty()) throw new Error('arquivo só de animação');
		miniaturas.set(arquivo, pintor.domElement.toDataURL());
		img.src = miniaturas.get(arquivo);
	}).catch((e) => {
		console.warn('Sem miniatura para ' + arquivo, e.message);
		img.replaceWith(icone('filme', 'me-grande'));
	});
}

function cartao({ nome, tipo }) {
	const c = elemento('div', 'me-cartao');
	const parado = tipo === 'som' || tipo === 'fonte'; // não vão para a cena
	c.draggable = !parado;
	c.title = tipo === 'fonte' ? `${nome}\nFonte para menus e placar: escolha no painel Interface` : tipo === 'som' ? `${nome} (sons ainda não vão para a cena)` : `${nome}\n${tipo === 'ceu' ? 'Dê dois cliques ou arraste para a cena: vira o céu da fase' : 'Arraste para a cena ou dê dois cliques'}`;
	const quadro = elemento('div', 'me-miniatura');
	if (parado || tipo === 'ceu') quadro.append(icone(tipo === 'fonte' ? 'texto' : tipo === 'som' ? 'som' : 'luz', 'me-grande'));
	else {
		const img = elemento('img');
		img.draggable = false;
		if (tipo === 'imagem') img.src = urlAsset(nome);
		else miniaturaDeModelo(nome, img);
		quadro.appendChild(img);
	}
	c.append(quadro, elemento('div', 'me-nome', nome.replace(/\.\w+$/, '')), elemento('div', 'me-formato', nome.split('.').pop()));
	c.addEventListener('dragstart', (e) => { e.dataTransfer.setData(TIPO_ARRASTE, nome); e.dataTransfer.effectAllowed = 'copy'; });
	if (!parado) c.addEventListener('dblclick', () => colocar(nome, estado.editor.controls.center.clone().setY(0), true));
	return c;
}

async function atualizar() {
	if (!aberto) return;
	const dados = await chamar('/api/assets').catch(() => null);
	if (!dados) return;
	const nova = JSON.stringify([dados.assets, filtro]);
	if (nova === assinatura) return;
	assinatura = nova;
	abas.replaceChildren(...ABAS.map(([id, nome]) => {
		const quantos = dados.assets.filter((a) => id === 'tudo' || a.tipo === id).length;
		const aba = elemento('button', 'me-aba' + (filtro === id ? ' me-escolhida' : ''));
		aba.type = 'button';
		aba.append(elemento('span', '', nome), elemento('span', 'me-contagem', String(quantos)));
		aba.addEventListener('click', () => { filtro = id; atualizar(); });
		return aba;
	}));
	const visiveis = dados.assets.filter((a) => filtro === 'tudo' || a.tipo === filtro);
	grade.replaceChildren(...(visiveis.length ? visiveis.map(cartao) : [elemento('div', 'me-texto', 'Solte arquivos aqui: GLB, FBX (Mixamo), PNG, JPG, WEBP, HDR, EXR, MP3, OGG, WAV.')]));
}

async function enviar(arquivos) {
	for (const arquivo of arquivos) {
		try {
			const r = await fetch('/api/assets?nome=' + encodeURIComponent(arquivo.name), { method: 'POST', headers: { 'x-meu-editor': '1' }, body: arquivo });
			const dados = await r.json();
			if (!dados.ok) throw new Error(dados.erro);
			avisar('Adicionado ao Conteúdo: ' + dados.nome);
		} catch (e) {
			avisar(e.message, true);
		}
	}
	atualizar();
}

function usarComoCeu(arquivo) {
	mudarComCeu({ ceu: arquivo }, false)
		.then((r) => avisar(r.aviso ?? 'Céu da fase: ' + arquivo, !!r.aviso))
		.catch((e) => avisar(e.message, true));
}

/** noCentro: sem um lugar apontado (dois cliques), no planeta o objeto vai para o lado virado para a câmera. */
function colocar(arquivo, ponto, noCentro = false) {
	if (/\.(hdr|exr)$/i.test(arquivo)) return usarComoCeu(arquivo);
	const { editor } = estado;
	const planeta = temPlaneta(editor.scene) ? planetaDe(editor.scene, ponto) : undefined;
	if (planeta && noCentro) ponto = superficie(planeta, cimaEm(planeta, editor.camera.position));
	colocarAsset(arquivo, { posicao: { x: ponto.x, y: ponto.y, z: ponto.z }, apoiar: true, planeta, daIA: false })
		.catch((e) => avisar(`Não consegui colocar ${arquivo}: ${e.message}`, true));
}

/** Imagem solta em cima de um objeto: pergunta se vira textura dele ou um sprite. */
function escolherUso(evento, arquivo, ponto, objeto) {
	document.querySelector('.me-menu-soltar')?.remove();
	const menu = elemento('div', 'me-vidro me-painel me-menu-soltar');
	const fechar = () => menu.remove();
	menu.append(
		elemento('div', 'me-titulo', arquivo),
		botao(`Textura de "${objeto.name || objeto.type}"`, () => { fechar(); aplicarTextura(objeto, { arquivo }, false).catch((e) => avisar(e.message, true)); }, { classe: 'me-destaque', icone: 'imagem' }),
		botao('Colocar como sprite 2D', () => { fechar(); colocar(arquivo, ponto); }, { icone: 'mais' }),
		botao('Usar como céu 360°', () => { fechar(); usarComoCeu(arquivo); }, { icone: 'luz' }),
		botao('Cancelar', fechar));
	document.body.appendChild(menu);
	menu.style.left = Math.min(evento.clientX, innerWidth - menu.offsetWidth - 12) + 'px';
	menu.style.top = Math.min(evento.clientY, innerHeight - menu.offsetHeight - 12) + 'px';
}

/** Ponto e objeto da cena sob o mouse; sem objeto, usa o plano do chão. */
function alvoSob(evento, area) {
	const { editor } = estado;
	const r = area.getBoundingClientRect();
	const mouse = new THREE.Vector2(((evento.clientX - r.left) / r.width) * 2 - 1, -((evento.clientY - r.top) / r.height) * 2 + 1);
	const raio = new THREE.Raycaster();
	raio.setFromCamera(mouse, editor.viewportCamera);
	const toque = raio.intersectObjects(editor.scene.children, true).find((i) => i.object.isMesh);
	if (toque) {
		let objeto = toque.object;
		while (objeto.parent && objeto.parent !== editor.scene) objeto = objeto.parent;
		return { ponto: toque.point, objeto };
	}
	const plano = editor.scene.userData.modo === '2d' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
	return { ponto: raio.ray.intersectPlane(new THREE.Plane(plano, 0), new THREE.Vector3()) ?? editor.controls.center.clone().setY(0) };
}

function posicionar() {
	const lateral = document.getElementById('sidebar');
	const base = document.getElementById('animation')?.offsetHeight || 36;
	painel.hidden = !aberto;
	painel.style.right = lateral.offsetWidth + MARGEM + 'px';
	painel.style.bottom = base + MARGEM + 'px';
	const ferramentas = document.getElementById('toolbar');
	if (ferramentas) ferramentas.style.bottom = aberto ? base + ALTURA + MARGEM * 2 + 'px' : base > 36 ? base + 20 + 'px' : '';
}

export function alternarNavegador() {
	aberto = !aberto;
	posicionar();
	atualizar();
}

/** Abre o Conteúdo (ou atualiza, se já estiver aberto). */
export function mostrarNavegador() {
	if (!aberto) return alternarNavegador();
	atualizar();
}

export function montarNavegador() {
	painel = elemento('div', 'me-vidro me-conteudo');
	painel.hidden = true;
	const seletor = elemento('input');
	seletor.type = 'file';
	seletor.hidden = true;
	seletor.multiple = true;
	seletor.accept = '.glb,.gltf,.fbx,.png,.jpg,.jpeg,.webp,.hdr,.exr,.ttf,.otf,.woff,.woff2,.mp3,.ogg,.wav';
	seletor.addEventListener('change', () => { enviar([...seletor.files]); seletor.value = ''; });
	const topo = elemento('div', 'me-conteudo-topo');
	abas = elemento('div', 'me-abas');
	topo.append(elemento('b', 'me-titulo-curto', 'Conteúdo'), abas,
		botao('Importar arquivos', () => seletor.click(), { classe: 'me-destaque', icone: 'mais' }),
		elemento('span', 'me-texto', 'Arraste para a cena'),
		botao('', alternarNavegador, { classe: 'me-quadrado', icone: 'fechar', titulo: 'Fechar' }),
		seletor);
	grade = elemento('div', 'me-grade');
	painel.append(topo, grade);
	document.body.appendChild(painel);

	// Arquivos do computador soltos no painel entram no Conteúdo (e não direto na cena).
	painel.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); });
	painel.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); if (e.dataTransfer.files.length) enviar([...e.dataTransfer.files]); });

	const area = document.getElementById('viewport');
	area.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes(TIPO_ARRASTE)) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; } });
	area.addEventListener('drop', (e) => {
		const arquivo = e.dataTransfer.getData(TIPO_ARRASTE);
		if (!arquivo) return;
		e.preventDefault();
		e.stopPropagation();
		const { ponto, objeto } = alvoSob(e, area);
		if (objeto && /\.(png|jpe?g|webp)$/i.test(arquivo)) escolherUso(e, arquivo, ponto, objeto);
		else colocar(arquivo, ponto);
	});

	new ResizeObserver(() => { if (aberto) posicionar(); }).observe(document.getElementById('sidebar'));
	const { signals } = estado.editor;
	signals.animationPanelChanged.add(() => { if (aberto) posicionar(); });
	window.addEventListener('resize', () => { if (aberto) posicionar(); });
	setInterval(atualizar, 3000);
}
