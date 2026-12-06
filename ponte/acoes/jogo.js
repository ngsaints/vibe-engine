// Ações do grupo "jogo" (registro: compartilhado/acoes.mjs).
import { APP } from '../../editor/js/libs/app.js';
import { estado, consoleBuffer, vetor, graus } from '../comum.js';
import { fotografar } from '../runtime/foto.js';
import { assetsDaInterface } from '../runtime/hud.js';

export default {
	// Roda o jogo numa cópia, segura as teclas pedidas e informa o que se moveu. A cena não é alterada.
	async testar_jogo({ teclas = [], segundos = 1, clicar = [] }) {
		const { editor } = estado;
		if (estado.jogando) throw new Error('O jogo está rodando no editor. Pare antes de testar.');
		const permitidas = /^(Arrow(Up|Down|Left|Right)|Key[A-Z]|Digit\d|Space|Enter|Tab|Shift(Left|Right))$/;
		for (const t of teclas) if (!permitidas.test(t)) throw new Error('Tecla não permitida no teste: ' + t);
		const jogador = new APP.Player();
		let cena, camera;
		const definirCena = jogador.setScene, definirCamera = jogador.setCamera;
		jogador.setScene = (v) => { cena = v; definirCena.call(jogador, v); };
		jogador.setCamera = (v) => { camera = v; definirCamera.call(jogador, v); };
		jogador.dom.style.cssText = 'position:fixed;left:10px;top:46px;z-index:999;border:2px solid #2e7d32';
		document.body.appendChild(jogador.dom);
		const inicioConsole = consoleBuffer.length;
		const evento = (tipo, codigo) => document.dispatchEvent(new KeyboardEvent(tipo, { code: codigo, key: codigo, bubbles: true }));
		estado.jogando = true;
		try {
			await jogador.load(JSON.parse(JSON.stringify(editor.toJSON())));
			jogador.setSize(480, 300);
			const alvos = () => {
				const lista = [];
				cena.traverse((o) => { if (editor.scripts[o.uuid]?.length || ['dinamico', 'personagem'].includes(o.userData.fisica?.tipo) || o.userData.sprite || o.userData.movimento || o.userData.animacao) lista.push(o); });
				return lista;
			};
			const medir = () => alvos().map((o) => ({ nome: o.name, posicao: vetor(o.position), rotacaoGraus: graus(o.rotation), ...(o.userData.sprite ? { quadro: o.userData.sprite.quadro, animacao: o.userData.sprite.atual } : {}), ...(o.userData.animacao?.tocar ? { tocando: o.userData.animacao.tocar } : {}), ...(o.userData.fisica?.tipo === 'personagem' ? { noChao: o.userData.fisica.noChao } : {}) }));
			const antes = medir();
			// Quadros simulados a 60 por segundo: o resultado não depende de a aba estar visível.
			jogador.play(true);
			const passo = 1000 / 60;
			let corrido = 0;
			const quadro = async (segurando = []) => {
				jogador.passo(++corrido * passo, passo);
				if (jogador.troca) {
					await jogador.troca;
					segurando.forEach((t) => evento('keydown', t)); // os scripts da fase nova também veem a tecla segurada
				}
				if (corrido % 120 === 0) await new Promise((ok) => setTimeout(ok));
			};
			const naoClicou = [];
			for (const nome of clicar) {
				await quadro();
				if (!window.jogo.clicar(nome)) naoClicou.push(nome);
				await quadro();
			}
			teclas.forEach((t) => evento('keydown', t));
			const quadros = Math.round(Math.min(segundos, 20) * 60);
			for (let i = 1; i <= quadros; i++) await quadro(teclas);
			const depois = medir();
			const interfaceNoFim = window.jogo?.interface?.();
			await assetsDaInterface(cena);
			await quadro();
			const porCima = await jogador.interface()?.atualizar();
			const imagem = fotografar(() => jogador.render(0), jogador.canvas, porCima);
			teclas.forEach((t) => evento('keyup', t));
			jogador.stop();
			const comInterface = interfaceNoFim && (interfaceNoFim.abertas.length || interfaceNoFim.pausado || clicar.length);
			return { quadros, fase: window.jogo?.fase, antes, depois, ...(comInterface ? { interface: interfaceNoFim } : {}), ...(naoClicou.length ? { naoClicou } : {}), console: consoleBuffer.slice(inicioConsole), imagem };
		} finally {
			estado.jogando = false;
			jogador.dispose();
			jogador.dom.remove();
		}
	},

	ler_console() {
		return consoleBuffer.slice(-50);
	},
};
