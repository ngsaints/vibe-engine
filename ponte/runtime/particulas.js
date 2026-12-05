// Partículas. Dados em objeto.userData.particulas = { tipo, quantidade?, cor?, tamanho?, ativo }.
// Em scripts: this.userData.particulas.ativo = false  ou  this.userData.particulas.estourar = true
import * as THREE from 'three';

// vida em segundos; vel = velocidade inicial; espalhar = variação; area = onde nascem; g = gravidade própria
export const TIPOS = {
	fogo: { quantidade: 180, cor: '#ff7a1a', cor2: '#ffd34d', tamanho: 0.45, vida: [0.5, 1.2], vel: [0, 1.6, 0], espalhar: 0.35, area: [0.5, 0.1, 0.5], g: -0.6, soma: true },
	fumaca: { quantidade: 90, cor: '#8f949e', cor2: '#c3c7cf', tamanho: 0.9, vida: [2, 3.5], vel: [0, 0.9, 0], espalhar: 0.3, area: [0.4, 0.1, 0.4], g: -0.1, soma: false },
	chuva: { quantidade: 900, cor: '#9ec4ff', cor2: '#dbeaff', tamanho: 0.09, vida: [0.8, 1.2], vel: [0, -11, 0], espalhar: 0.2, area: [20, 1, 20], g: 3, soma: true },
	neve: { quantidade: 600, cor: '#ffffff', cor2: '#e5f0ff', tamanho: 0.12, vida: [5, 8], vel: [0, -1.1, 0], espalhar: 0.35, area: [20, 1, 20], g: 0, soma: false },
	faisca: { quantidade: 80, cor: '#ffd75a', cor2: '#ff8a2a', tamanho: 0.12, vida: [0.4, 0.9], vel: [0, 3, 0], espalhar: 2, area: [0.1, 0.1, 0.1], g: 9, soma: true },
	magia: { quantidade: 140, cor: '#8a6bff', cor2: '#4fe3ff', tamanho: 0.2, vida: [1, 2], vel: [0, 0.5, 0], espalhar: 0.5, area: [1.2, 1.2, 1.2], g: -0.2, soma: true },
	poeira: { quantidade: 120, cor: '#cbb391', cor2: '#e6d6bb', tamanho: 0.18, vida: [1.5, 3], vel: [0.4, 0.2, 0], espalhar: 0.4, area: [3, 0.4, 3], g: 0, soma: false },
	explosao: { quantidade: 160, cor: '#ffb020', cor2: '#ff4a1a', tamanho: 0.35, vida: [0.5, 1.1], vel: [0, 1, 0], espalhar: 5, area: [0.2, 0.2, 0.2], g: 5, soma: true, estouro: true },
	confete: { quantidade: 160, cor: '#ff4f8b', cor2: '#3fd0ff', tamanho: 0.16, vida: [1.5, 2.5], vel: [0, 4, 0], espalhar: 2, area: [0.3, 0.1, 0.3], g: 5, soma: false, estouro: true },
};

let bolinha;
function textura() {
	if (bolinha) return bolinha;
	const c = document.createElement('canvas');
	c.width = c.height = 64;
	const g = c.getContext('2d');
	const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
	d.addColorStop(0, 'rgba(255,255,255,1)');
	d.addColorStop(0.55, 'rgba(255,255,255,0.75)');
	d.addColorStop(1, 'rgba(255,255,255,0)');
	g.fillStyle = d;
	g.fillRect(0, 0, 64, 64);
	return (bolinha = new THREE.CanvasTexture(c));
}

export function criarEmissor(dados) {
	const t = { ...TIPOS[dados.tipo] ?? TIPOS.magia };
	for (const chave of ['quantidade', 'cor', 'tamanho']) if (dados[chave] !== undefined) t[chave] = dados[chave];
	if (dados.cor !== undefined) t.cor2 = dados.cor;
	const n = t.quantidade;
	const posicao = new Float32Array(n * 3), cor = new Float32Array(n * 4);
	const velocidade = new Float32Array(n * 3), vida = new Float32Array(n), duracao = new Float32Array(n), tom = [];
	const geometria = new THREE.BufferGeometry();
	geometria.setAttribute('position', new THREE.BufferAttribute(posicao, 3));
	geometria.setAttribute('color', new THREE.BufferAttribute(cor, 4));
	const material = new THREE.PointsMaterial({ size: t.tamanho, map: textura(), vertexColors: true, transparent: true, depthWrite: false, blending: t.soma ? THREE.AdditiveBlending : THREE.NormalBlending });
	const pontos = new THREE.Points(geometria, material);
	pontos.frustumCulled = false;
	pontos.raycast = () => {};
	const a = new THREE.Color(t.cor), b = new THREE.Color(t.cor2);
	const sorte = () => Math.random() - 0.5;

	function nascer(i) {
		for (let e = 0; e < 3; e++) {
			posicao[i * 3 + e] = sorte() * t.area[e];
			velocidade[i * 3 + e] = t.vel[e] + sorte() * 2 * t.espalhar;
		}
		duracao[i] = t.vida[0] + Math.random() * (t.vida[1] - t.vida[0]);
		vida[i] = duracao[i];
		tom[i] = a.clone().lerp(b, Math.random());
	}
	// Efeitos contínuos começam já espalhados no tempo; estouros ficam esperando.
	for (let i = 0; i < n; i++) {
		nascer(i);
		vida[i] = t.estouro ? 0 : -Math.random() * duracao[i];
	}
	if (t.estouro) for (let i = 0; i < n; i++) vida[i] = duracao[i];

	return {
		pontos,
		estourar() { for (let i = 0; i < n; i++) nascer(i); },
		atualizar(dt, ativo = true) {
			for (let i = 0; i < n; i++) {
				if (vida[i] < 0 && !t.estouro) { // ainda não nasceu
					vida[i] += dt;
					if (vida[i] >= 0 && ativo) nascer(i);
					cor[i * 4 + 3] = 0;
					continue;
				}
				vida[i] -= dt;
				if (vida[i] <= 0) {
					if (ativo && !t.estouro) nascer(i);
					else { cor[i * 4 + 3] = 0; vida[i] = t.estouro ? 0 : -Math.random() * duracao[i]; continue; }
				}
				velocidade[i * 3 + 1] -= t.g * dt;
				for (let e = 0; e < 3; e++) posicao[i * 3 + e] += velocidade[i * 3 + e] * dt;
				const resta = vida[i] / duracao[i];
				cor.set([tom[i].r, tom[i].g, tom[i].b, Math.min(1, resta * 2, (1 - resta) * 8)], i * 4);
			}
			geometria.attributes.position.needsUpdate = true;
			geometria.attributes.color.needsUpdate = true;
		},
		descartar() { geometria.dispose(); material.dispose(); pontos.removeFromParent(); },
	};
}

export function criarParticulas(cena) {
	const itens = [];
	cena.traverse((o) => { if (o.userData.particulas) itens.push({ objeto: o }); });
	if (!itens.length) return null;
	for (const item of itens) {
		item.emissor = criarEmissor(item.objeto.userData.particulas);
		item.objeto.add(item.emissor.pontos);
	}
	return {
		atualizar(dt) {
			for (const { objeto, emissor } of itens) {
				const d = objeto.userData.particulas;
				if (d.estourar) { emissor.estourar(); d.estourar = false; }
				emissor.atualizar(Math.min(dt, 0.1), d.ativo !== false);
			}
		},
		parar() { for (const { emissor } of itens) emissor.descartar(); },
	};
}
