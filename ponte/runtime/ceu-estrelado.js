// Textura do céu de estrelas ("Espaço" e "Noite"). A imagem é pintada em ceu-pixels.js: cerca de meio segundo de conta.
// O jogo pinta num Worker, para a troca de fase não travar; o editor, que precisa dela na hora, pinta aqui mesmo.
import * as THREE from 'three';
import { pintarCeu } from './ceu-pixels.js';

function novaTela(largura, altura) {
	const tela = document.createElement('canvas');
	tela.width = largura;
	tela.height = altura;
	return tela;
}

function vestir(tela) {
	const textura = new THREE.CanvasTexture(tela);
	textura.mapping = THREE.EquirectangularReflectionMapping;
	textura.colorSpace = THREE.SRGBColorSpace;
	textura.wrapS = THREE.RepeatWrapping;
	return textura;
}

/** clima = { vazio, alto, horizonte, chao } (ver CLIMAS em iluminacao.js). */
export const criarCeuEstrelado = (clima) => vestir(pintarCeu(clima, novaTela));

/** O mesmo céu, pintado num Worker. Sem Worker ou OffscreenCanvas, ou se ele falhar, pinta aqui. */
export async function prepararCeuEstrelado({ vazio, alto, horizonte, chao }) {
	const clima = { vazio, alto, horizonte, chao };
	if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return criarCeuEstrelado(clima);
	let worker, prazo;
	try {
		worker = new Worker(new URL('./ceu-worker.js', import.meta.url), { type: 'module' });
		const imagem = await new Promise((resolve, reject) => {
			prazo = setTimeout(() => reject(new Error('Tempo excedido ao pintar o céu')), 15000);
			worker.onmessage = ({ data }) => (data.erro ? reject(new Error(data.erro)) : resolve(data));
			worker.onerror = (e) => { e.preventDefault(); reject(new Error(e.message)); };
			worker.postMessage(clima);
		});
		// Passa para um canvas: o WebGL não inverte ImageBitmap, e o céu sairia de cabeça para baixo.
		const tela = novaTela(imagem.width, imagem.height);
		tela.getContext('2d').drawImage(imagem, 0, 0);
		imagem.close();
		return vestir(tela);
	} catch (erro) {
		console.warn('Pintando o céu na linha principal.', erro);
		return criarCeuEstrelado(clima);
	} finally {
		clearTimeout(prazo);
		worker?.terminate();
	}
}
