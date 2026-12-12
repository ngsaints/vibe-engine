// Ações do grupo "camera" (registro: compartilhado/acoes.mjs). O painel usa a mesma função.
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, achar, executar } from '../comum.js';
import { alvoDaCamera } from '../runtime/camera.js';
import { adivinhar } from '../runtime/animacoes.js';
import { padroes, validar } from '../../compartilhado/sdk.mjs';

const conferir = (nome, dados) => {
	const erro = validar(nome, dados);
	if (erro) throw new Error(erro);
	return dados;
};

/** Define o personagem principal: é quem a câmera segue. Sem física nem script, ganha o controle pronto. */
export function definirPrincipal(objeto, daIA = true) {
	const { editor } = estado;
	if (objeto.parent !== editor.scene || objeto.isLight || objeto.isCamera) throw new Error('O personagem principal precisa ser um objeto da raiz da cena.');
	const comandos = [];
	if (objeto.userData.fisica?.tipo !== 'personagem') {
		const dados = { ...objeto.userData, fisica: { ...objeto.userData.fisica, tipo: 'personagem' } };
		delete dados.fisica.forma;
		if (!editor.scripts[objeto.uuid]?.length) dados.controle = { ...padroes('controle') };
		if (objeto.animations.length && !editor.scripts[objeto.uuid]?.length) dados.animacao ??= adivinhar(objeto.animations.map((a) => a.name));
		comandos.push(new SetValueCommand(editor, objeto, 'userData', dados));
	}
	const cena = { ...editor.scene.userData, principal: objeto.uuid };
	if (cena.camera?.alvo) cena.camera = { ...cena.camera, alvo: undefined };
	comandos.push(new SetValueCommand(editor, editor.scene, 'userData', cena));
	executar(comandos, `personagem principal: ${objeto.name}`, daIA);
	return { principal: objeto.name };
}

export function mudarCamera({ tipo, objeto, distancia, altura, suavidade }, daIA = true) {
	const { editor } = estado;
	const atual = editor.scene.userData.camera ?? {};
	const novoTipo = tipo ?? atual.tipo ?? 'vista';
	conferir('camera', { tipo: novoTipo });
	let dados;
	if (novoTipo === 'fixa') {
		// Guarda a vista de agora: mexer no editor depois não muda a câmera do jogo.
		const c = editor.viewportCamera;
		dados = { tipo: 'fixa', vista: tipo === undefined && atual.vista ? atual.vista : { posicao: c.position.toArray(), rotacao: c.quaternion.toArray(), zoom: c.zoom } };
	} else if (novoTipo !== 'vista') {
		dados = { tipo: novoTipo };
		// Sem "objeto", a câmera segue o personagem principal.
		if (objeto) dados.alvo = achar(objeto).uuid;
		else if (atual.alvo) dados.alvo = atual.alvo;
		if (!alvoDaCamera(editor.scene, dados)) throw new Error('Defina primeiro o personagem principal desta fase.');
		const mesmoTipo = atual.tipo === novoTipo;
		for (const [chave, valor] of Object.entries({ distancia, altura, suavidade })) {
			const final = valor ?? (mesmoTipo ? atual[chave] : undefined);
			if (final !== undefined) dados[chave] = final;
		}
	}
	const userData = { ...editor.scene.userData };
	if (dados) userData.camera = conferir('camera', dados);
	else delete userData.camera;
	executar([new SetValueCommand(editor, editor.scene, 'userData', userData)], 'câmera do jogo', daIA);
	const alvo = dados && dados.tipo !== 'fixa' && alvoDaCamera(editor.scene, dados);
	return { tipo: novoTipo, segue: alvo?.name, distancia: dados?.distancia, altura: dados?.altura };
}

export default {
	configurar_camera({ principal, ...opcoes }) {
		const definido = principal ? definirPrincipal(achar(principal)) : {};
		if (principal && !Object.values(opcoes).some((v) => v !== undefined)) return definido;
		return { ...definido, ...mudarCamera(opcoes) };
	},
};
