// Troca de animação automática conforme o movimento (modelos 3D e sprites 2D).
// Objetos com clipes: objeto.userData.animacao = { parado, andando, correndo, pulando, tocar }  (nomes das animações)
// Sprites com controle: usam os quadros chamados parado, andando, correndo e pulando, se existirem.
// Em scripts: this.userData.animacao.tocar = 'Dance'  (null volta ao automático)
// Clipes feitos no editor (runtime/clipes.js): o do objeto inteiro soma por cima de onde ele estiver.
import * as THREE from 'three';
import { separar, somarAoObjeto } from './clipes.js';
import { componente } from '../../compartilhado/componentes.mjs';

export const ESTADOS = Object.keys(componente('animacao').campos).filter((c) => c !== 'tocar');

const PISTAS = { parado: /idle|parad|breath|stand(?!ing up)/i, andando: /walk|andar|andando|caminh/i, correndo: /run|corr|sprint/i, pulando: /jump|pul/i };

/** Adivinha qual animação serve para cada estado pelo nome. */
export function adivinhar(nomes) {
	const mapa = {};
	for (const estado of ESTADOS) {
		const candidatos = nomes.filter((n) => PISTAS[estado].test(n)).sort((a, b) => a.length - b.length);
		if (candidatos.length) mapa[estado] = candidatos[0];
	}
	return mapa;
}

/** Onde o objeto está sem contar o que a própria animação somou: ela não vale como "andar". */
function semAnimacao(item) {
	const p = item.objeto.position.clone();
	const somado = item.guardado.get('position');
	return somado ? p.sub(new THREE.Vector3().fromArray(somado)) : p;
}

function situacao(item, dt) {
	const o = item.objeto;
	const agora = semAnimacao(item);
	const andou = agora.clone().sub(item.antes);
	const cima = o.userData.cima; // em planetas, "para cima" muda de lugar para lugar
	if (cima) andou.addScaledVector(cima, -andou.dot(cima));
	else andou.y = 0;
	const velocidade = andou.length() / Math.max(dt, 1e-4);
	item.antes.copy(agora);
	item.suave += (velocidade - item.suave) * Math.min(1, dt * 15);
	if (o.userData.fisica?.tipo === 'personagem' && o.userData.fisica.noChao === false) { item.noAr += dt; } else item.noAr = 0;
	if (item.noAr > 0.08) return 'pulando';
	if (item.suave > 4.8) return 'correndo';
	return item.suave > 0.25 ? 'andando' : 'parado';
}

function trocar(item, nome) {
	item.nome = nome;
	const clipe = nome ? item.objeto.animations.find((c) => c.name === nome) : null;
	if (!clipe) {
		item.acao?.fadeOut(0.2);
		item.acao = null;
		item.trilhas = [];
		return;
	}
	if (!item.separados.has(clipe)) item.separados.set(clipe, separar(clipe));
	const { mixer, doObjeto } = item.separados.get(clipe);
	const nova = item.mixer.clipAction(mixer).reset();
	nova.setLoop(clipe.userData?.repetir === false ? THREE.LoopOnce : THREE.LoopRepeat);
	nova.clampWhenFinished = true;
	nova.fadeIn(item.acao ? 0.2 : 0).play();
	if (item.acao !== nova) item.acao?.fadeOut(0.2);
	item.acao = nova;
	item.trilhas = doObjeto;
}

export function criarAnimacoes(cena) {
	const itens = [];
	cena.traverse((o) => {
		const clipes = !!o.userData.animacao && o.animations.length > 0;
		const quadros = !!(o.userData.sprite && o.userData.controle);
		if (clipes || quadros) itens.push({ objeto: o, mixer: clipes ? new THREE.AnimationMixer(o) : null, quadros, antes: o.position.clone(), suave: 0, noAr: 0, nome: undefined, acao: null, trilhas: [], separados: new Map(), guardado: new Map() });
	});
	if (!itens.length) return null;
	return {
		atualizar(dt) {
			for (const item of itens) {
				const o = item.objeto;
				const estado = situacao(item, dt);
				if (item.quadros) {
					const a = o.userData.sprite.animacoes ?? {};
					const nome = [estado, estado === 'correndo' ? 'andando' : null, 'parado'].find((n) => n && a[n]);
					if (nome) o.userData.sprite.atual = nome;
				}
				if (!item.mixer) continue;
				const mapa = o.userData.animacao;
				const nome = mapa.tocar || mapa[estado] || (estado === 'correndo' && mapa.andando) || mapa.parado || null;
				if (nome !== item.nome) trocar(item, nome);
				item.mixer.update(Math.min(dt, 0.1));
				if (item.trilhas.length || item.guardado.size) somarAoObjeto(o, item.trilhas, item.acao?.time ?? 0, item.guardado);
			}
		},
		parar() {
			for (const item of itens) {
				item.mixer?.stopAllAction();
				if (item.guardado.size) somarAoObjeto(item.objeto, [], 0, item.guardado);
			}
		},
	};
}
