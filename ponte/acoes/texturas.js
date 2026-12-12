// Ações do grupo "texturas" (registro: compartilhado/acoes.mjs). O painel e o arrastar usam a mesma função.
import * as THREE from 'three';
import { SetMaterialCommand } from '../../editor/js/commands/SetMaterialCommand.js';
import { SetValueCommand } from '../../editor/js/commands/SetValueCommand.js';
import { estado, achar, executar, urlAsset } from '../comum.js';
import { ehTerreno } from '../runtime/terreno.js';
import { validar } from '../../compartilhado/sdk.mjs';

// As chaves devem bater com os campos do componente "textura" em compartilhado/componentes.mjs (conferido pelo verificar.mjs).
export const USOS = { cor: 'map', relevo: 'normalMap', rugosidade: 'roughnessMap' };

function malhasDe(objeto) {
	if (objeto.isSprite) return [objeto];
	const lista = [];
	objeto.traverse((o) => { if (o.isMesh) lista.push(o); });
	if (!lista.length) throw new Error('Esse objeto não tem superfície para receber textura.');
	return lista;
}

async function carregar(arquivo, uso) {
	if (!/\.(png|jpe?g|webp)$/i.test(arquivo)) throw new Error('Textura precisa ser PNG, JPG ou WEBP.');
	const textura = await new THREE.TextureLoader().loadAsync(urlAsset(arquivo));
	textura.name = arquivo;
	if (uso === 'cor') textura.colorSpace = THREE.SRGBColorSpace;
	return textura;
}

/** Aplica, troca a repetição ou remove (remover: true) uma textura do objeto e das malhas dentro dele. */
export async function aplicarTextura(objeto, { arquivo, uso = 'cor', repetir, remover = false }, daIA = true) {
	const campo = USOS[uso];
	if (!campo) throw new Error('Uso desconhecido: ' + uso);
	const atual = objeto.userData.textura?.[uso];
	if (!remover && !arquivo && !atual) throw new Error('Informe o arquivo da textura.');
	// No terreno, a imagem se repete a cada 4 metros; nos demais objetos, uma vez.
	const vezes = repetir ?? atual?.repetir ?? (ehTerreno(objeto) ? Math.max(1, Math.round(objeto.geometry.dados.largura / 4)) : 1);
	const nome = arquivo ?? atual?.arquivo;
	if (!remover) {
		const erro = validar('textura', { [uso]: { arquivo: nome, repetir: vezes } });
		if (erro) throw new Error(erro);
	}
	const nova = remover ? null : await carregar(nome, uso);
	if (nova) {
		nova.wrapS = nova.wrapT = THREE.RepeatWrapping;
		nova.repeat.set(vezes, vezes);
	}

	const clones = new Map(); // malhas que dividiam um material continuam dividindo
	const preparar = (original) => {
		if (clones.has(original)) return clones.get(original);
		if (!(campo in original)) throw new Error(`O material desse objeto não aceita textura de ${uso}.`);
		const material = original.clone();
		if (campo === 'map') {
			material.userData = { ...material.userData };
			if (nova) {
				material.userData.antes ??= { cor: material.color.getHex(), cores: material.vertexColors };
				material.color.set('#ffffff'); // a textura aparece com as cores dela
				material.vertexColors = false;
			} else if (material.userData.antes) {
				material.color.setHex(material.userData.antes.cor);
				material.vertexColors = material.userData.antes.cores;
				delete material.userData.antes;
			}
		}
		material[campo] = nova;
		material.needsUpdate = true;
		clones.set(original, material);
		return material;
	};

	const comandos = [];
	for (const malha of malhasDe(objeto)) {
		if (Array.isArray(malha.material)) malha.material.forEach((m, i) => comandos.push(new SetMaterialCommand(estado.editor, malha, preparar(m), i)));
		else comandos.push(new SetMaterialCommand(estado.editor, malha, preparar(malha.material)));
	}
	const registro = { ...objeto.userData.textura };
	if (remover) delete registro[uso];
	else registro[uso] = { arquivo: nome, repetir: vezes };
	if (Object.keys(registro).length) {
		const erro = validar('textura', registro);
		if (erro) throw new Error(erro);
	}
	const dados = { ...objeto.userData, textura: registro };
	if (!Object.keys(registro).length) delete dados.textura;
	comandos.push(new SetValueCommand(estado.editor, objeto, 'userData', dados));
	executar(comandos, `textura de ${objeto.name}`, daIA);
	return { objeto: objeto.name, textura: registro };
}

export default {
	async aplicar_textura({ objeto, ...opcoes }) {
		return aplicarTextura(achar(objeto), opcoes);
	},
};
