// Troca de animação automática conforme o movimento (modelos 3D e sprites 2D).
// Modelos: objeto.userData.animacao = { parado, andando, correndo, pulando, tocar }  (nomes das animações)
// Sprites com controle: usam as animações chamadas parado, andando, correndo e pulando, se existirem.
// Em scripts: this.userData.animacao.tocar = 'Dance'  (null volta ao automático)
import * as THREE from 'three';

export const ESTADOS = ['parado', 'andando', 'correndo', 'pulando'];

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

function situacao(item, dt) {
	const o = item.objeto;
	const andou = o.position.clone().sub(item.antes);
	const cima = o.userData.cima; // em planetas, "para cima" muda de lugar para lugar
	if (cima) andou.addScaledVector(cima, -andou.dot(cima));
	else andou.y = 0;
	const velocidade = andou.length() / Math.max(dt, 1e-4);
	item.antes.copy(o.position);
	item.suave += (velocidade - item.suave) * Math.min(1, dt * 15);
	if (o.userData.fisica?.tipo === 'personagem' && o.userData.fisica.noChao === false) { item.noAr += dt; } else item.noAr = 0;
	if (item.noAr > 0.08) return 'pulando';
	if (item.suave > 4.8) return 'correndo';
	return item.suave > 0.25 ? 'andando' : 'parado';
}

export function criarAnimacoes(cena) {
	const itens = [];
	cena.traverse((o) => {
		const modelo = o.userData.animacao && o.animations.length;
		const sprite = o.userData.sprite && o.userData.controle;
		if (modelo || sprite) itens.push({ objeto: o, mixer: modelo ? new THREE.AnimationMixer(o) : null, antes: o.position.clone(), suave: 0, noAr: 0, nome: null, acao: null });
	});
	if (!itens.length) return null;
	return {
		atualizar(dt) {
			for (const item of itens) {
				const o = item.objeto;
				const estado = situacao(item, dt);
				if (!item.mixer) {
					const a = o.userData.sprite.animacoes ?? {};
					const nome = [estado, estado === 'correndo' ? 'andando' : null, 'parado'].find((n) => n && a[n]);
					if (nome) o.userData.sprite.atual = nome;
					continue;
				}
				const mapa = o.userData.animacao;
				const nome = mapa.tocar || mapa[estado] || (estado === 'correndo' && mapa.andando) || mapa.parado;
				if (nome !== item.nome) {
					const clipe = o.animations.find((c) => c.name === nome);
					item.nome = nome;
					if (clipe) {
						const nova = item.mixer.clipAction(clipe).reset().fadeIn(0.2).play();
						item.acao?.fadeOut(0.2);
						item.acao = nova;
					}
				}
				item.mixer.update(Math.min(dt, 0.1));
			}
		},
		parar() { for (const item of itens) item.mixer?.stopAllAction(); },
	};
}
