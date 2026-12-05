// Menu "Efeitos" (partículas) e a prévia animada delas dentro do editor.
import { estado, avisar, elemento, botao, botaoFechar } from '../comum.js';
import { TIPOS, criarEmissor } from '../runtime/particulas.js';
import { nomeDe } from './tema.js';
import { criarParticulasNaCena } from '../acoes/efeitos.js';

let menu;

export function alternarEfeitos() {
	menu.hidden = !menu.hidden;
}

function montarPrevia() {
	const { editor } = estado;
	const vivos = new Map(); // uuid -> { emissor, chave }
	let antes = performance.now();
	setInterval(() => {
		const agora = performance.now();
		const dt = Math.min((agora - antes) / 1000, 0.1);
		antes = agora;
		const presentes = new Set();
		if (!estado.jogando && !document.hidden) {
			editor.scene.traverse((objeto) => {
				const dados = objeto.userData.particulas;
				if (!dados || !objeto.visible) return;
				presentes.add(objeto.uuid);
				const chave = JSON.stringify(dados);
				let vivo = vivos.get(objeto.uuid);
				if (vivo?.chave !== chave) {
					vivo?.emissor.descartar();
					vivo = { emissor: criarEmissor(dados), chave, desdeEstouro: 0 };
					vivo.emissor.pontos.matrixAutoUpdate = false;
					editor.sceneHelpers.add(vivo.emissor.pontos);
					vivos.set(objeto.uuid, vivo);
				}
				// Estouros se repetem na prévia para dar para ver.
				if (TIPOS[dados.tipo]?.estouro && (vivo.desdeEstouro += dt) > 2) { vivo.desdeEstouro = 0; vivo.emissor.estourar(); }
				objeto.updateWorldMatrix(true, false);
				vivo.emissor.pontos.matrix.copy(objeto.matrixWorld);
				vivo.emissor.pontos.matrixWorldNeedsUpdate = true;
				vivo.emissor.atualizar(dt, dados.ativo !== false);
			});
		}
		const sumiram = [...vivos.keys()].filter((id) => !presentes.has(id));
		for (const id of sumiram) { vivos.get(id).emissor.descartar(); vivos.delete(id); }
		if (vivos.size || sumiram.length) editor.signals.cameraChanged.dispatch(editor.camera); // redesenha a vista
	}, 33);
}

export function montarEfeitos() {
	menu = elemento('div', 'me-vidro me-painel me-menu me-menu-efeitos');
	menu.hidden = true;
	const topo = elemento('div', 'me-cabecalho');
	topo.append(elemento('div', 'me-subtitulo', 'Partículas'), botaoFechar(alternarEfeitos));
	menu.append(topo);
	const grade = elemento('div', 'me-grade-efeitos');
	for (const tipo of Object.keys(TIPOS)) {
		grade.append(botao(nomeDe(tipo), () => {
			menu.hidden = true;
			try { estado.editor.select(criarParticulasNaCena({ tipo }, false)); } catch (e) { avisar(e.message, true); }
		}, { classe: 'me-bloco me-cor-' + tipo, icone: tipo }));
	}
	menu.append(grade, elemento('div', 'me-texto', 'Aparece no centro da vista. No painel do objeto você muda cor, tamanho e velocidade, ou usa uma imagem sua. A luz do efeito aparece ao Jogar.'));
	document.body.appendChild(menu);
	estado.editor.signals.startPlayer.add(() => (menu.hidden = true));
	montarPrevia();
}
