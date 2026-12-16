import { montarMalhas } from './colisoes.js';

self.onmessage = async ({ data: { rapier, gravidade, malhas } }) => {
	let mundo;
	try {
		const R = (await import(rapier)).default;
		await R.init();
		mundo = montarMalhas(R, gravidade, malhas);
		const bytes = mundo.takeSnapshot();
		self.postMessage(bytes, [bytes.buffer]);
	} catch (erro) {
		self.postMessage({ erro: String(erro) });
	} finally {
		mundo?.free();
	}
};
