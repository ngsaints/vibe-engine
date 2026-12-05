// Ações do grupo "agua" (registro: compartilhado/acoes.mjs). A interface usa as mesmas funções.
import * as THREE from 'three';
import { AddObjectCommand } from '../../editor/js/commands/AddObjectCommand.js';
import { estado, achar, descrever, executar, definirDado, mesclar } from '../comum.js';
import { ESTILOS, completarAgua, ehOceano } from '../runtime/agua.js';
import { nivelPadrao } from '../runtime/agua-planeta.js';

/** Altura do chão num ponto da cena (só terrenos); sem terreno, 0. */
function chaoEm(x, z) {
	const terrenos = estado.editor.scene.children.filter((o) => o.geometry?.type === 'TerrenoGeometry');
	const raio = new THREE.Raycaster(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
	return raio.intersectObjects(terrenos, false)[0]?.point.y ?? 0;
}

const limpar = (dados) => Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== undefined));

/** Liga, ajusta ou (com remover) tira o oceano de um planeta. */
export function mudarOceano(planeta, { estilo, remover, ...ajustes } = {}, daIA = true) {
	if (!ehOceano(planeta)) throw new Error(`"${planeta.name}" não é um planeta.`);
	if (remover) return definirDado(planeta, 'agua', undefined, daIA);
	const atual = planeta.userData.agua;
	const escolhido = estilo ?? atual?.estilo ?? 'tropical';
	const doEstilo = ESTILOS[escolhido];
	// o mar de um planeta tem menos de um metro de fundo: precisa fechar a cor bem antes que um lago
	const base = estilo || !atual ? { estilo: escolhido, ...doEstilo, clareza: Math.min(doEstilo.clareza ?? 1, 0.7), espuma: (doEstilo.espuma ?? 0.5) * 0.7 } : {};
	const { largura, profundidade, ...dados } = completarAgua({ ...(atual ?? {}), ...base, ...limpar(ajustes) });
	dados.nivel ??= nivelPadrao(planeta.geometry);
	definirDado(planeta, 'agua', dados, daIA);
	return dados;
}

export function criarAguaNaCena({ nome = 'agua', posicao, estilo = 'lago', ...ajustes } = {}, daIA = true) {
	const { editor } = estado;
	const centro = editor.controls.center;
	const objeto = new THREE.Group();
	objeto.name = nome;
	const p = mesclar(new THREE.Vector3(centro.x, 0, centro.z), posicao);
	if (posicao?.y === undefined) p.y = chaoEm(p.x, p.z) + 0.3;
	objeto.position.copy(p);
	objeto.userData.agua = completarAgua({ estilo, ...ESTILOS[estilo], ...limpar(ajustes) });
	executar([new AddObjectCommand(editor, objeto)], `água ${nome}`, daIA);
	return objeto;
}

export function mudarAgua(objeto, { estilo, ...ajustes }, daIA = true) {
	if (!objeto.userData.agua) throw new Error(`"${objeto.name}" não é água.`);
	const dados = completarAgua({ ...objeto.userData.agua, ...(estilo ? { estilo, ...ESTILOS[estilo] } : {}), ...limpar(ajustes) });
	definirDado(objeto, 'agua', dados, daIA);
	return dados;
}

export default {
	criar_agua({ objeto: ref, posicao, nome, ...opcoes }) {
		if (!ref) {
			const novo = criarAguaNaCena({ ...opcoes, nome, posicao });
			return { ...descrever(novo), agua: novo.userData.agua };
		}
		const objeto = achar(ref);
		if (posicao) throw new Error('Para mover a água use alterar_objeto.');
		if (ehOceano(objeto)) return { planeta: objeto.name, oceano: mudarOceano(objeto, opcoes) };
		if (opcoes.nivel !== undefined) throw new Error('nivel vale para planeta; em água plana, mova o objeto (posição y).');
		return { objeto: objeto.name, agua: mudarAgua(objeto, opcoes) };
	},
};
