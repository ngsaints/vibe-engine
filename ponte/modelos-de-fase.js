// Conteúdo pronto de fases novas que são jogáveis de cara. Hoje: o planeta.
import * as THREE from 'three';
import { PlanetaGeometry, novoPlaneta, gerarPlaneta, direcaoDe, emPeNoPlaneta } from './runtime/planeta.js';
import { completar, aplicarIluminacao } from './runtime/iluminacao.js';
import { MODELOS_DE_SCRIPT } from './runtime/modelos-script.js';

const material = (cor, extra = {}) => new THREE.MeshStandardMaterial({ color: cor, roughness: 0.85, ...extra });

function peca(nome, geometria, cor, [x, y, z] = [0, 0, 0], extra) {
	const malha = new THREE.Mesh(geometria, material(cor, extra));
	malha.name = nome;
	malha.position.set(x, y, z);
	return malha;
}

/** Bonequinho simples: troque por um modelo seu (GLB/FBX) quando quiser. A frente é +Z. */
function jogador() {
	const g = new THREE.Group();
	g.name = 'jogador';
	g.add(
		peca('corpo', new THREE.CapsuleGeometry(0.34, 0.5, 8, 20), '#5b6ef5', [0, 0.59, 0], { roughness: 0.5 }),
		peca('visor', new THREE.BoxGeometry(0.42, 0.17, 0.14), '#141830', [0, 0.84, 0.28], { roughness: 0.25 }),
		...[-0.09, 0.09].map((x) => peca('olho', new THREE.SphereGeometry(0.038, 12, 8), '#ffffff', [x, 0.84, 0.355], { emissive: '#bfe9ff' })));
	g.userData = { fisica: { tipo: 'personagem' }, controle: { velocidade: 4, pulo: 6.5 } };
	return g;
}

function arvore(nome, cor) {
	const g = new THREE.Group();
	g.name = nome;
	g.add(
		peca('tronco', new THREE.CylinderGeometry(0.12, 0.18, 0.9, 8), '#7a5434', [0, 0.45, 0]),
		peca('copa', new THREE.IcosahedronGeometry(0.7, 0), cor, [0, 1.35, 0], { flatShading: true }));
	g.userData = { fisica: { tipo: 'fixo', forma: 'capsula', largura: 0.28 } };
	return g;
}

function pedra(nome, tamanho) {
	const malha = peca(nome, new THREE.DodecahedronGeometry(0.45, 0), '#8d90a0', [0, 0, 0], { flatShading: true });
	malha.scale.set(tamanho, tamanho * 0.7, tamanho * 0.9);
	malha.userData = { fisica: { tipo: 'fixo', forma: 'esfera', largura: 0.85 } };
	return malha;
}

function gema(nome) {
	const malha = peca(nome, new THREE.OctahedronGeometry(0.26, 0), '#ffcf3f', [0, 0, 0], { emissive: '#8a5a00', metalness: 0.4, roughness: 0.3, flatShading: true });
	malha.userData = { movimento: [{ tipo: 'girar', eixo: 'y', velocidade: 100 }, { tipo: 'flutuar', distancia: 0.12, velocidade: 2.5 }] };
	return malha;
}

// [latitude, longitude]: 90 é o alto, onde o jogo começa; longitude 180 é "para a frente".
const GEMAS = [[70, 180], [35, 180], [-10, 195], [-60, 150], [25, 65], [5, 300]];
const ARVORES = [[62, 75], [55, 285], [38, 128], [30, 232], [5, 22], [10, 158], [-20, 100], [-35, 250], [-55, 330], [-75, 40]];
const PEDRAS = [[72, 322], [45, 200], [14, 272], [-5, 62], [-45, 192], [-66, 112]];

/** Fase de planeta completa: relevo, personagem, enfeites, itens para pegar, céu espacial e câmera. */
export function projetoDePlaneta(projeto) {
	const cena = new THREE.Scene();
	cena.name = 'Scene';
	const dados = novoPlaneta(12);
	gerarPlaneta(dados, 'colinas', { semente: 4 });
	const planeta = new THREE.Mesh(new PlanetaGeometry(dados), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
	planeta.name = 'planeta';
	planeta.userData = { fisica: { tipo: 'fixo' } };
	cena.add(planeta);

	const pousar = (objeto, [latitude, longitude], folga = 0) => {
		const { posicao, rotacao } = emPeNoPlaneta(objeto, planeta, direcaoDe(latitude, longitude), folga);
		objeto.position.copy(posicao);
		objeto.quaternion.copy(rotacao);
		cena.add(objeto);
		return objeto;
	};
	const heroi = pousar(jogador(), [90, 0], 0.05);
	const verdes = ['#4f9a4a', '#6cb355', '#3f8660'];
	ARVORES.forEach((lugar, i) => pousar(arvore(`arvore_${i + 1}`, verdes[i % verdes.length]), lugar, -0.08));
	PEDRAS.forEach((lugar, i) => pousar(pedra(`pedra_${i + 1}`, 0.7 + (i % 3) * 0.35), lugar, -0.12));
	const scripts = {};
	GEMAS.forEach((lugar, i) => {
		const item = pousar(gema(`gema_${i + 1}`), lugar, 0.5);
		scripts[item.uuid] = [{ name: 'coletar', source: MODELOS_DE_SCRIPT.coletavel.codigo }];
	});

	const ceu = new THREE.HemisphereLight('#ffffff', '#555555', 2);
	ceu.name = 'luz_ceu';
	ceu.position.set(0, 10, 0);
	const sol = new THREE.DirectionalLight('#ffffff', 2);
	sol.name = 'sol';
	cena.add(ceu, sol);

	cena.userData = { principal: heroi.uuid, camera: { tipo: 'terceira', distancia: 7, altura: 3.4 }, iluminacao: completar({ clima: 'espaco' }) };
	aplicarIluminacao(cena);
	cena.updateMatrixWorld(true);

	const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 5000);
	camera.name = 'Camera';
	camera.position.set(0, 25, 30);
	camera.lookAt(0, 4, 0);
	camera.updateMatrixWorld();
	return {
		metadata: {}, project: { ...projeto, shadows: true }, camera: camera.toJSON(), controls: { center: [0, 4, 0] },
		scene: cena.toJSON(), scripts, backgroundType: 'Default', environmentType: 'Default',
	};
}
