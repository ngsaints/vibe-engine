// Ações do grupo "scripts" (registro: compartilhado/acoes.mjs).
import { AddScriptCommand } from '../../editor/js/commands/AddScriptCommand.js';
import { RemoveScriptCommand } from '../../editor/js/commands/RemoveScriptCommand.js';
import { SetScriptValueCommand } from '../../editor/js/commands/SetScriptValueCommand.js';
import { estado, achar, executar } from '../comum.js';
import { MODELOS_DE_SCRIPT } from '../runtime/modelos-script.js';

const versao = (texto) => { let h = 2166136261; for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619); return (h >>> 0).toString(16); };

export function acharScript(objeto, nome) {
	const lista = estado.editor.scripts[objeto.uuid] ?? [];
	return nome === undefined && lista.length === 1 ? lista[0] : lista.find((s) => s.name === nome);
}

function conferirSintaxe(codigo) {
	// Mesmos parâmetros que o Play do editor fornece aos scripts.
	new Function('player,renderer,scene,camera,init,start,stop,keydown,keyup,pointerdown,pointerup,pointermove,update', codigo + '\nreturn {};');
}

export default {
	ler_script({ objeto: ref }) {
		const objeto = achar(ref);
		return (estado.editor.scripts[objeto.uuid] ?? []).map((s) => ({ nome: s.name, versao: versao(s.source), codigo: s.source }));
	},

	salvar_script({ objeto: ref, nome, codigo: enviado, modelo, versao: base }) {
		const { editor } = estado;
		const objeto = achar(ref);
		const codigo = enviado ?? MODELOS_DE_SCRIPT[modelo]?.codigo;
		if (!codigo) throw new Error('Envie codigo ou modelo.');
		conferirSintaxe(codigo);
		const script = acharScript(objeto, nome);
		if (!script) {
			executar([new AddScriptCommand(editor, objeto, { name: nome, source: codigo })], `criar script ${nome}`);
		} else {
			if (base !== versao(script.source)) throw new Error('O script mudou (ou a versão não foi informada). Leia com ler_script e envie a versao atual.');
			executar([new SetScriptValueCommand(editor, objeto, script, 'source', codigo)], `editar script ${nome}`);
		}
		return { objeto: objeto.name, nome, versao: versao(codigo) };
	},

	remover_script({ objeto: ref, nome }) {
		const objeto = achar(ref);
		const script = acharScript(objeto, nome);
		if (!script) throw new Error('Script não encontrado.');
		executar([new RemoveScriptCommand(estado.editor, objeto, script)], `remover script ${script.name}`);
		return { removido: script.name };
	},
};
