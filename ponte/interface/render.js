// Menu Render: foto e vídeo do jogo. Usam o mesmo reprodutor do "Jogar", então saem com terreno,
// céu, água, grama, partículas e efeitos (o Render original do three.js não conhece nada disso).
import { APP } from '../../editor/js/libs/app.js';
import { estado, avisar, elemento, botao } from '../comum.js';
import { janela, mostrar, fechar, cabecalho, campo, escolha, entrada } from './projeto.js';
import { alternarJogo } from './barra.js';
import { juntar } from '../runtime/foto.js';
import { assetsDaInterface, telasDa } from '../runtime/hud.js';

const TAMANHOS = [['1920x1080', 'Full HD (1920 × 1080)'], ['1280x720', 'HD (1280 × 720)'], ['1080x1080', 'Quadrado (1080 × 1080)'], ['1080x1920', 'Vertical (1080 × 1920)']];
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const nomeDoArquivo = (extensao) => `${estado.jogo?.nome ?? 'jogo'}-${estado.fase?.nome ?? 'fase'}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').toLowerCase() + '.' + extensao;

function baixar(endereco, nome) {
	const a = elemento('a');
	a.href = endereco;
	a.download = nome;
	a.click();
}

/** Uma cópia do jogo, pronta para desenhar no tamanho pedido. camera: 'jogo' ou 'vista' (a do editor). */
async function abrirJogo(tamanho, camera) {
	const { editor } = estado;
	if (estado.jogando) alternarJogo();
	editor.deselect(); // teclas apertadas durante a gravação não mexem na seleção
	const [largura, altura] = tamanho.split('x').map(Number);
	const projeto = { ...editor.toJSON(), history: undefined };
	if (camera === 'vista') {
		const raiz = projeto.scene.object;
		projeto.camera = editor.viewportCamera.toJSON();
		projeto.scene = { ...projeto.scene, object: { ...raiz, userData: { ...raiz.userData, camera: { tipo: 'vista' } } } };
	}
	await assetsDaInterface(editor.scene);
	const jogador = new APP.Player();
	await jogador.load(projeto);
	jogador.setPixelRatio(1);
	jogador.setSize(largura, altura);
	if (!editor.scene.background) jogador.setClearColor(editor.viewportColor);
	return jogador;
}

function descartar(jogador) {
	jogador.stop();
	jogador.dispose();
}

const opcoes = () => ({ tamanho: escolha(TAMANHOS), camera: escolha([['jogo', 'A câmera do jogo'], ['vista', 'A vista de agora no editor']]), interfaceDoJogo: escolha([['sim', 'Aparece'], ['nao', 'Fica de fora']]) });
/** Só oferece a escolha quando a fase tem menus ou placar. */
const campoDaInterface = (controle) => (telasDa(estado.editor.scene).length ? [campo('Interface do jogo', controle)] : []);

function foto() {
	const { tamanho, camera, interfaceDoJogo } = opcoes();
	janela('camera', 'Foto do jogo', [campo('Tamanho', tamanho), campo('Câmera', camera), ...campoDaInterface(interfaceDoJogo), elemento('div', 'me-texto', 'Uma imagem PNG com tudo o que aparece ao Jogar.')], {
		confirmar: 'Fotografar',
		async aoConfirmar() {
			const jogador = await abrirJogo(tamanho.value, camera.value);
			let imagem;
			try {
				jogador.play(true); // os quadros avançam na mão
				// um pouco de jogo antes da foto: imagens terminam de carregar e as partículas se espalham
				for (let i = 1; i <= 45; i++) { jogador.passo(i * 33, 33); await espera(25); }
				const porCima = interfaceDoJogo.value === 'sim' && (await jogador.interface()?.atualizar());
				jogador.render(1.5);
				imagem = (porCima ? juntar(jogador.canvas, porCima) : jogador.canvas).toDataURL('image/png'); // na mesma tarefa do desenho
			} finally {
				descartar(jogador);
			}
			const caixa = elemento('div', 'me-vidro me-painel me-janela me-janela-larga');
			const previa = elemento('img', 'me-previa');
			previa.src = imagem;
			const rodape = elemento('div', 'me-rodape');
			rodape.append(botao('Fechar', fechar), botao('Salvar PNG', () => baixar(imagem, nomeDoArquivo('png')), { classe: 'me-destaque', icone: 'imagem' }));
			caixa.append(cabecalho('certo', 'Foto pronta'), previa, rodape);
			mostrar(caixa);
		},
	});
}

/** Formatos que o navegador sabe gravar, do mais aceito para o menos. */
const formatoDeVideo = () => ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm'].find((f) => window.MediaRecorder?.isTypeSupported(f));

function video() {
	const formato = formatoDeVideo();
	if (!formato) return avisar('Este navegador não grava vídeo.', true);
	const { tamanho, camera, interfaceDoJogo } = opcoes();
	tamanho.value = '1280x720';
	const segundos = entrada(10), quadros = escolha([['30', '30 por segundo'], ['60', '60 por segundo']]);
	const palco = elemento('div', 'me-previa');
	const aviso = elemento('div', 'me-texto', 'O jogo roda e é gravado em tempo real. Dá para controlar o personagem pelo teclado enquanto grava.');
	janela('filme', 'Vídeo do jogo', [campo('Tamanho', tamanho), campo('Câmera', camera), ...campoDaInterface(interfaceDoJogo), campo('Duração (segundos)', segundos), campo('Quadros', quadros), aviso, palco], {
		confirmar: 'Gravar',
		async aoConfirmar() {
			const duracao = Number(String(segundos.value).replace(',', '.'));
			if (!(duracao >= 1 && duracao <= 120)) throw new Error('Escolha de 1 a 120 segundos.');
			const jogador = await abrirJogo(tamanho.value, camera.value);
			try {
				palco.replaceChildren(jogador.dom);
				document.activeElement?.blur(); // as teclas vão para o jogo
				// Com a interface, o que se grava é a soma dos dois desenhos, copiada a cada quadro.
				const camada = jogador.interface();
				const comInterface = interfaceDoJogo.value === 'sim' && !!camada && telasDa(estado.editor.scene).length > 0;
				if (!comInterface && camada) camada.elemento.style.visibility = 'hidden';
				const gravado = comInterface ? juntar(jogador.canvas, await camada.atualizar()) : jogador.canvas;
				const gravador = new MediaRecorder(gravado.captureStream(Number(quadros.value)), { mimeType: formato, videoBitsPerSecond: 12_000_000 });
				const partes = [];
				gravador.ondataavailable = (e) => e.data.size && partes.push(e.data);
				const fim = new Promise((ok) => (gravador.onstop = ok));
				jogador.play();
				// Registrada depois do laço do jogo, a cópia roda no mesmo quadro, logo após o desenho.
				let gravando = comInterface;
				// O retrato da interface se refaz quando algo muda nela; entre um e outro, vale o anterior.
				const copiar = () => { if (!gravando) return; camada.atualizar(); juntar(jogador.canvas, camada.canvas, gravado); requestAnimationFrame(copiar); };
				requestAnimationFrame(copiar);
				gravador.start(250);
				const comeco = performance.now();
				while (performance.now() - comeco < duracao * 1000 && palco.isConnected) {
					aviso.textContent = `Gravando... ${Math.ceil(duracao - (performance.now() - comeco) / 1000)} s`;
					await espera(200);
				}
				gravando = false;
				gravador.stop();
				await fim;
				if (!palco.isConnected) return; // a janela foi fechada: gravação cancelada
				const blob = new Blob(partes, { type: formato.split(';')[0] });
				const endereco = URL.createObjectURL(blob);
				const nome = nomeDoArquivo(formato.startsWith('video/mp4') ? 'mp4' : 'webm');
				const caixa = elemento('div', 'me-vidro me-painel me-janela me-janela-larga');
				const previa = elemento('video', 'me-previa');
				Object.assign(previa, { src: endereco, controls: true, loop: true, muted: true, autoplay: true });
				const rodape = elemento('div', 'me-rodape');
				rodape.append(botao('Fechar', fechar), botao('Salvar vídeo', () => baixar(endereco, nome), { classe: 'me-destaque', icone: 'filme' }));
				caixa.append(cabecalho('certo', 'Vídeo pronto'), previa, elemento('div', 'me-texto', `${nome} · ${(blob.size / 1e6).toFixed(1).replace('.', ',')} MB`), rodape);
				mostrar(caixa);
			} finally {
				descartar(jogador);
			}
		},
	});
}

/** Troca as opções do menu Render pelas nossas. */
export function montarRender() {
	const titulo = estado.editor.strings.getKey('menubar/render');
	const menu = [...document.querySelectorAll('#menubar .menu')].find((m) => m.querySelector('.title')?.textContent === titulo);
	const lista = menu?.querySelector('.options');
	if (!lista) return console.warn('Menu Render não encontrado.');
	const item = (rotulo, acao) => {
		const e = elemento('div', 'option', rotulo);
		e.addEventListener('click', acao);
		return e;
	};
	lista.replaceChildren(item('Foto do jogo...', foto), item('Vídeo do jogo...', video));
}
