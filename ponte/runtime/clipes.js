// Animação por quadros-chave, como a janela Animation da Unity: os clipes são THREE.AnimationClip em objeto.animations
// (vão no arquivo da fase e no GLB). Partes e ossos guardam valores absolutos; o objeto inteiro (trilhas sem nome de nó)
// guarda o quanto se afasta de onde está (clipe.userData.relativo), para a animação acompanhar o objeto aonde for.
import * as THREE from 'three';

export const PROPRIEDADES = {
	position: { nome: 'Posição', tamanho: 3, Trilha: THREE.VectorKeyframeTrack, neutro: [0, 0, 0] },
	quaternion: { nome: 'Giro', tamanho: 4, Trilha: THREE.QuaternionKeyframeTrack, neutro: [0, 0, 0, 1] },
	scale: { nome: 'Tamanho', tamanho: 3, Trilha: THREE.VectorKeyframeTrack, neutro: [1, 1, 1] },
	'material.rotation': { nome: 'Giro', tamanho: 1, Trilha: THREE.NumberKeyframeTrack, neutro: [0] }, // sprites
};
export const MESMO_TEMPO = 1 / 120; // dois quadros mais próximos que isto são o mesmo

const nomeDeTrilha = (alvo, propriedade) => `${alvo}.${propriedade}`;
/** { alvo, propriedade } de uma trilha; alvo vazio é o próprio objeto. */
export function lerNome(trilha) {
	const material = trilha.name.endsWith('.material.rotation');
	const corte = material ? trilha.name.length - '.material.rotation'.length : trilha.name.lastIndexOf('.');
	return { alvo: trilha.name.slice(0, corte), propriedade: material ? 'material.rotation' : trilha.name.slice(corte + 1) };
}

// ---------- partes ----------

const ignorado = (o) => o.userData.ui || o.userData.particula;

/** O objeto, as peças e os ossos dele. alvo é o nome que as trilhas usam. */
export function partesDe(objeto) {
	const nomes = new Map();
	objeto.traverse((o) => nomes.set(o.name, (nomes.get(o.name) ?? 0) + 1));
	const lista = [{ no: objeto, alvo: '', nivel: 0, tipo: 'objeto' }];
	const descer = (pai, nivel) => {
		for (const o of pai.children) {
			if (ignorado(o)) continue;
			// Sem nome próprio (ou repetido), a trilha usa o identificador.
			const limpo = o.name && nomes.get(o.name) === 1 && THREE.PropertyBinding.sanitizeNodeName(o.name) === o.name && o.name !== objeto.name;
			lista.push({ no: o, alvo: limpo ? o.name : o.uuid, nivel, tipo: o.isBone ? 'osso' : 'peça' });
			descer(o, nivel + 1);
		}
	};
	descer(objeto, 1);
	return lista;
}

export const temEsqueleto = (objeto) => { let achou = false; objeto.traverse((o) => { achou ||= o.isBone || o.isSkinnedMesh; }); return achou; };

/** O nó que uma trilha move. */
export const noDe = (objeto, alvo) => (!alvo || alvo === objeto.name ? objeto : objeto.getObjectByProperty('uuid', alvo) ?? objeto.getObjectByName(alvo) ?? null);

// ---------- valores ----------

export function ler(no, propriedade) {
	if (propriedade === 'material.rotation') return [no.material.rotation];
	return no[propriedade].toArray().slice(0, PROPRIEDADES[propriedade].tamanho);
}

export function escrever(no, propriedade, v) {
	if (propriedade === 'material.rotation') { if (no.material) no.material.rotation = v[0]; }
	else if (PROPRIEDADES[propriedade]) no[propriedade].fromArray(v);
}

const quat = (v) => new THREE.Quaternion().fromArray(v);

/** Diferença entre o valor e a base (o que o clipe relativo guarda). */
export function afastamento(propriedade, valor, base) {
	if (propriedade === 'quaternion') return quat(base).invert().multiply(quat(valor)).toArray();
	if (propriedade === 'scale') return valor.map((v, i) => (base[i] ? v / base[i] : 1));
	return valor.map((v, i) => v - base[i]);
}

/** O contrário: base mais o afastamento guardado. */
export function aplicado(propriedade, base, d) {
	if (propriedade === 'quaternion') return quat(base).multiply(quat(d)).toArray();
	if (propriedade === 'scale') return d.map((v, i) => v * base[i]);
	return d.map((v, i) => v + base[i]);
}

export const ehRelativa = (clipe, trilha) => !!clipe.userData?.relativo && !lerNome(trilha).alvo;

/** Valor de uma trilha num instante. */
export function valorEm(trilha, t) {
	if (!trilha.interpolante) Object.defineProperty(trilha, 'interpolante', { value: trilha.createInterpolant(), enumerable: false });
	return Array.from(trilha.interpolante.evaluate(THREE.MathUtils.clamp(t, trilha.times[0], trilha.times.at(-1))));
}

// ---------- montar e alterar clipes ----------

function copia(clipe, trilhas, { nome = clipe.name, duracao = clipe.duration, dados = clipe.userData } = {}) {
	const novo = new THREE.AnimationClip(nome, duracao, trilhas, clipe.blendMode);
	novo.userData = { ...dados };
	return novo;
}

export function novoClipe(nome, duracao = 1, dados = {}) {
	const clipe = new THREE.AnimationClip(nome, duracao, []);
	clipe.userData = { relativo: true, repetir: true, ...dados };
	return clipe;
}

export const comAjustes = (clipe, ajustes) => copia(clipe, clipe.tracks, ajustes);

/** Chaves de uma trilha como lista: [{ t, v }]. */
export function chavesDe(trilha) {
	const n = trilha.values.length / trilha.times.length;
	return Array.from(trilha.times, (t, i) => ({ t, v: Array.from(trilha.values.slice(i * n, (i + 1) * n)) }));
}

function montarTrilha(nome, propriedade, chaves, suave) {
	const { Trilha, tamanho } = PROPRIEDADES[propriedade];
	const trilha = new Trilha(nome, chaves.map((c) => c.t), chaves.flatMap((c) => c.v.slice(0, tamanho)));
	if (suave && propriedade !== 'quaternion' && chaves.length > 2) trilha.setInterpolation(THREE.InterpolateSmooth);
	return trilha;
}

/**
 * Troca as chaves de uma trilha (alvo + propriedade). mudar recebe a lista atual e devolve a nova;
 * lista vazia remove a trilha. Devolve um clipe novo, o original não muda (o desfazer depende disso).
 */
export function alterarTrilha(clipe, alvo, propriedade, mudar) {
	const nome = nomeDeTrilha(alvo, propriedade);
	const atual = clipe.tracks.find((t) => t.name === nome);
	const chaves = mudar(atual ? chavesDe(atual) : []).sort((a, b) => a.t - b.t);
	const trilhas = clipe.tracks.filter((t) => t !== atual);
	if (chaves.length) trilhas.splice(atual ? clipe.tracks.indexOf(atual) : trilhas.length, 0, montarTrilha(nome, propriedade, chaves, clipe.userData.suave));
	return copia(clipe, trilhas, { duracao: Math.max(clipe.duration, chaves.at(-1)?.t ?? 0) });
}

export const comChave = (chaves, t, v) => [...chaves.filter((c) => Math.abs(c.t - t) > MESMO_TEMPO), { t, v }];
export const semChave = (chaves, t) => chaves.filter((c) => Math.abs(c.t - t) > MESMO_TEMPO);

/** Muda o jeito de passar entre as chaves: reta (como foi gravado) ou suave. */
export function comSuavidade(clipe, suave) {
	const trilhas = clipe.tracks.map((t) => {
		const { propriedade } = lerNome(t);
		if (!PROPRIEDADES[propriedade]) return t;
		return montarTrilha(t.name, propriedade, chavesDe(t), suave);
	});
	return copia(clipe, trilhas, { dados: { ...clipe.userData, suave } });
}

// ---------- tocar ----------

/**
 * Separa o clipe em duas partes: a das peças e ossos (para o AnimationMixer) e a do objeto inteiro relativo,
 * somada por cima de onde o objeto estiver, sem brigar com a física nem com o controle.
 */
export function separar(clipe) {
	const doObjeto = clipe.tracks.filter((t) => ehRelativa(clipe, t));
	const doResto = clipe.tracks.filter((t) => !doObjeto.includes(t));
	return { mixer: doObjeto.length ? copia(clipe, doResto) : clipe, doObjeto };
}

/** Soma o afastamento do instante t ao objeto, desfazendo antes o que foi somado no quadro anterior. */
export function somarAoObjeto(objeto, trilhas, t, guardado) {
	const novo = new Map(trilhas.map((trilha) => [lerNome(trilha).propriedade, valorEm(trilha, t)]));
	for (const propriedade of new Set([...guardado.keys(), ...novo.keys()])) {
		const neutro = PROPRIEDADES[propriedade].neutro;
		const antes = guardado.get(propriedade) ?? neutro, depois = novo.get(propriedade) ?? neutro;
		const agora = ler(objeto, propriedade);
		let base;
		if (propriedade === 'quaternion') base = quat(agora).multiply(quat(antes).invert()).toArray();
		else if (propriedade === 'scale') base = agora.map((v, i) => (antes[i] ? v / antes[i] : v));
		else base = agora.map((v, i) => v - antes[i]);
		escrever(objeto, propriedade, aplicado(propriedade, base, depois));
	}
	guardado.clear();
	for (const [p, v] of novo) guardado.set(p, v);
}

/** Guarda a pose de todas as partes, para voltar a ela. */
export function guardarPose(objeto) {
	return partesDe(objeto).map(({ no }) => ({ no, p: no.position.toArray(), q: no.quaternion.toArray(), s: no.scale.toArray(), g: no.isSprite ? no.material.rotation : null }));
}

export function restaurarPose(pose) {
	for (const { no, p, q, s, g } of pose) {
		no.position.fromArray(p);
		no.quaternion.fromArray(q);
		no.scale.fromArray(s);
		if (g !== null) no.material.rotation = g;
	}
}

/** Põe o objeto como o clipe manda no instante t, a partir da pose de descanso. */
export function posar(objeto, pose, clipe, t) {
	restaurarPose(pose);
	if (!clipe) return;
	for (const trilha of clipe.tracks) {
		const { alvo, propriedade } = lerNome(trilha);
		const no = noDe(objeto, alvo);
		if (!no || !PROPRIEDADES[propriedade]) continue;
		const v = valorEm(trilha, t);
		escrever(no, propriedade, ehRelativa(clipe, trilha) ? aplicado(propriedade, ler(no, propriedade), v) : v);
	}
}
