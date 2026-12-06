// Autocompletar do editor de código para o que só o nosso motor tem: jogo, scene, camera, renderer, player e "this".
// O editor original já completa o three.js com o Tern; aqui entram as definições do motor (compartilhado/tipos-script.mjs)
// e um plugin do Tern que diz que "this", nas funções do script, é um objeto da cena (THREE.Object3D).
// O editor original chama isto em vendor/three/editor/js/Script.js (veja a tabela do MAPA.md).
import { gerarTern } from '../../compartilhado/tipos-script.mjs';

export const defsDoMotor = gerarTern();
export const NOME_DO_PLUGIN = 'vibe_script';

/** Tern guarda as definições do three.js sob o nome que elas mesmas declaram em "!name". */
function objeto3d(infer, cx) {
	for (const def of Object.values(cx.definitions ?? {})) {
		const ctor = def?.props?.THREE?.getType?.()?.props?.Object3D?.getType?.();
		const proto = ctor?.getProp?.('prototype')?.getType?.();
		if (proto) return infer.getInstance(proto);
	}
	return null;
}

/** Nas funções declaradas no alto do arquivo, "this" é o dono do script: um THREE.Object3D. */
export function registrarPlugin(tern) {
	tern.registerPlugin(NOME_DO_PLUGIN, (server) => {
		const infer = tern.infer ?? window.tern?.infer;
		server.on('postInfer', (ast) => {
			const cx = infer.cx();
			const tipo = objeto3d(infer, cx);
			if (!tipo) return;
			for (const no of ast.body) {
				if (no.type !== 'FunctionDeclaration') continue;
				const funcao = no.body?.scope?.fnType;
				if (funcao?.self) funcao.self.addType(tipo);
			}
		});
	});
}
