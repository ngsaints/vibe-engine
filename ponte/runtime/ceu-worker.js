// Pinta o céu estrelado fora da linha que desenha o jogo (chamado por ceu-estrelado.js).
import { pintarCeu } from './ceu-pixels.js';

self.onmessage = ({ data }) => {
	try {
		const imagem = pintarCeu(data, (largura, altura) => new OffscreenCanvas(largura, altura)).transferToImageBitmap();
		self.postMessage(imagem, [imagem]);
	} catch (erro) {
		self.postMessage({ erro: String(erro) });
	}
};
