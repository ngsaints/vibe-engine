// Ações do grupo "fisica" (registro: compartilhado/acoes.mjs). A simulação roda em runtime/fisica.js.
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, achar, executar } from '../comum.js';
import { adivinhar } from '../runtime/animacoes.js';
import { padroes, validar } from '../../compartilhado/sdk.mjs';

const conferir = (nome, dados) => {
	const erro = validar(nome, dados);
	if (erro) throw new Error(erro);
	return dados;
};

/** Usada pela ação e pelo painel de propriedades. */
export function mudarFisica(objeto, { tipo, forma, massa, atrito, quique, gravidade, controle, velocidade, pulo }, daIA = true) {
	if (objeto.parent !== estado.editor.scene) throw new Error('A física só vale para objetos direto na raiz da cena.');
	if (objeto.isLight || objeto.isCamera) throw new Error('Luzes e câmeras não têm física.');
	const novo = { ...objeto.userData };
	let dados = null;
	if (tipo === 'nenhuma') delete novo.fisica;
	else {
		dados = { ...objeto.userData.fisica, tipo };
		for (const [chave, valor] of Object.entries({ forma, massa, atrito, quique, gravidade })) if (valor !== undefined) dados[chave] = valor;
		novo.fisica = conferir('fisica', dados);
	}
	// Controle pronto (teclado) só faz sentido em personagem.
	if (controle === false || tipo !== 'personagem') delete novo.controle;
	else if (controle || velocidade !== undefined || pulo !== undefined) {
		novo.controle = { ...padroes('controle'), ...novo.controle };
		if (velocidade !== undefined) novo.controle.velocidade = velocidade;
		if (pulo !== undefined) novo.controle.pulo = pulo;
		conferir('controle', novo.controle);
		if (objeto.animations.length && !novo.animacao) novo.animacao = adivinhar(objeto.animations.map((a) => a.name));
	}
	executar([new SetValueCommand(estado.editor, objeto, 'userData', novo)], `física de ${objeto.name}`, daIA);
	return novo.controle ? { ...dados, controle: novo.controle } : dados;
}

export default {
	configurar_fisica({ objeto: ref, ...opcoes }) {
		const objeto = achar(ref);
		return { objeto: objeto.name, fisica: mudarFisica(objeto, opcoes) };
	},
};
