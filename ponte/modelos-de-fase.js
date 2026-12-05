// Conteúdo pronto de fases que são jogáveis de cara: o planeta e o vale da primeira abertura.
import * as THREE from 'three';
import { TerrenoGeometry, novosDados, gerarRelevo, pincelar } from './runtime/terreno.js';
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

/** Personagem provisório, de linhas sóbrias: troque por um modelo seu (GLB/FBX) quando quiser. A frente é +Z. */
function jogador() {
	const g = new THREE.Group();
	g.name = 'jogador';
	g.add(
		peca('corpo', new THREE.CapsuleGeometry(0.3, 0.58, 10, 28), '#e4e8f2', [0, 0.59, 0], { roughness: 0.4, metalness: 0.2, emissive: '#1c1f2b' }),
		peca('faixa', new THREE.CylinderGeometry(0.308, 0.308, 0.13, 32), '#12151f', [0, 0.86, 0], { roughness: 0.2, metalness: 0.4 }),
		peca('visor', new THREE.BoxGeometry(0.28, 0.035, 0.03), '#9fe8ff', [0, 0.86, 0.305], { emissive: '#52cdf5', emissiveIntensity: 1.6 }),
		peca('cinto', new THREE.CylinderGeometry(0.306, 0.306, 0.045, 32), '#3a4054', [0, 0.46, 0], { roughness: 0.4, metalness: 0.7 }));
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

// ---------- o vale da primeira abertura ----------

function monolito(nome, altura) {
	const g = new THREE.Group();
	g.name = nome;
	g.add(
		peca('pedra', new THREE.BoxGeometry(0.9, altura, 0.45), '#3b3a45', [0, altura / 2, 0], { roughness: 0.7, flatShading: true }),
		peca('veio', new THREE.BoxGeometry(0.05, altura * 0.72, 0.47), '#7fd8ff', [0.16, altura * 0.5, 0], { emissive: '#2c9fd1', emissiveIntensity: 1.3 }));
	g.userData = { fisica: { tipo: 'fixo' } };
	return g;
}

function cristal(nome) {
	const malha = peca(nome, new THREE.OctahedronGeometry(0.22, 0), '#a8ecff', [0, 0, 0], { emissive: '#1f8fc4', emissiveIntensity: 1.1, metalness: 0.3, roughness: 0.15, flatShading: true });
	malha.scale.set(0.8, 1.7, 0.8);
	malha.userData = { movimento: [{ tipo: 'girar', eixo: 'y', velocidade: 60 }, { tipo: 'flutuar', distancia: 0.1, velocidade: 1.8 }] };
	return malha;
}

/** A origem fica no chão, para o script "porta" medir a distância até os pés do personagem. */
function portal() {
	const g = new THREE.Group();
	g.name = 'portal';
	const anel = peca('anel', new THREE.TorusGeometry(1.45, 0.09, 16, 72), '#c9b8ff', [0, 1.55, 0], { emissive: '#7b5cf0', emissiveIntensity: 1.8 });
	anel.userData = { movimento: [{ tipo: 'pulsar', distancia: 0.025, velocidade: 2 }] };
	const luz = new THREE.PointLight('#8f6bff', 14, 12);
	luz.name = 'brilho';
	luz.position.y = 1.6;
	g.add(anel, luz);
	return g;
}

/** Primeira fase de quem acaba de instalar: um caminho com cristais para juntar e um portal para o planeta. */
export function projetoDeExemplo(projeto) {
	const cena = new THREE.Scene();
	cena.name = 'Scene';
	const dados = novosDados(60, 60);
	gerarRelevo(dados, 'colinas', { semente: 11, altura: 3.2, centroPlano: 6 });
	for (const [x, z, raio, quanto] of [[-19, -17, 13, 8], [-11, -24, 9, 5], [21, -20, 12, 7], [24, 6, 10, 4], [-24, 9, 11, 3.5]]) pincelar(dados, { acao: 'subir', x, z, raio, intensidade: quanto });
	const caminho = (z) => Math.sin(z * 0.3) * 0.45; // quase reto: andando em frente passa pelos cristais
	for (let z = 12; z >= -14; z -= 1) {
		pincelar(dados, { acao: 'aplanar', x: caminho(z), z, raio: 4.5, intensidade: 0.5, altura: 0 });
		pincelar(dados, { acao: 'pintar', x: caminho(z), z, raio: 1.25, material: 'terra' });
	}
	const terreno = new THREE.Mesh(new TerrenoGeometry(dados), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
	terreno.name = 'terreno';
	terreno.position.y = 0.02;
	terreno.userData = { fisica: { tipo: 'fixo' } };
	cena.add(terreno);

	const chao = (x, z) => {
		const i = Math.round((x / dados.largura + 0.5) * (dados.nx - 1)), j = Math.round((z / dados.profundidade + 0.5) * (dados.nz - 1));
		return dados.alturas[j * dados.nx + i] + 0.02;
	};
	const pousar = (objeto, x, z, folga = 0, giro = 0) => {
		objeto.position.set(x, chao(x, z) + folga, z);
		objeto.rotation.y = giro;
		cena.add(objeto);
		return objeto;
	};
	const heroi = pousar(jogador(), 0, 9, 0.05, Math.PI); // de costas para a câmera, olhando o caminho
	[[-6.5, 3, 2.6, 0.5], [7.5, -3, 3.4, -0.4], [-9, -11, 4.2, 0.9], [10, -14, 3, 0.2], [6, 7, 1.7, -0.8], [-3.6, -15.5, 3.8, 0.15], [3.9, -15.8, 3.8, -0.15]]
		.forEach(([x, z, altura, giro], i) => pousar(monolito(`monolito_${i + 1}`, altura), x, z, -0.15, giro));
	[[-4, 6, 1.1], [4.6, 2, 0.8], [-5.2, -4, 1.5], [3.8, -8, 1], [-13, -2, 2], [12, 3, 1.8]]
		.forEach(([x, z, tamanho], i) => {
			const rocha = pousar(pedra(`rocha_${i + 1}`, tamanho), x, z, -0.05, i * 1.7);
			rocha.material.color.set('#6d6670');
		});

	const scripts = {};
	[3.5, -2, -7.5].forEach((z, i) => {
		const item = pousar(cristal(`cristal_${i + 1}`), 0, z, 0.8);
		scripts[item.uuid] = [{ name: 'coletar', source: MODELOS_DE_SCRIPT.coletavel.codigo }];
	});
	const saida = pousar(portal(), 0, -13);
	scripts[saida.uuid] = [{ name: 'porta', source: MODELOS_DE_SCRIPT.porta.codigo }];

	const ceu = new THREE.HemisphereLight('#ffffff', '#555555', 2);
	ceu.name = 'luz_ceu';
	ceu.position.set(0, 10, 0);
	const sol = new THREE.DirectionalLight('#ffffff', 2);
	sol.name = 'sol';
	cena.add(ceu, sol);

	cena.userData = { principal: heroi.uuid, camera: { tipo: 'terceira', distancia: 7, altura: 3 }, iluminacao: completar({ clima: 'entardecer', direcao: -52, altura: 17, neblina: 0.34 }), visual: { bloom: 0.8, oclusao: 0.7, desfoque: 0, foco: 0 } };
	aplicarIluminacao(cena);
	cena.updateMatrixWorld(true);

	const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 5000);
	camera.name = 'Camera';
	camera.position.set(8.5, 6.5, 17);
	camera.lookAt(0, 1.2, -2);
	camera.updateMatrixWorld();
	return {
		metadata: {}, project: { ...projeto, shadows: true }, camera: camera.toJSON(), controls: { center: [0, 1.2, -2] },
		scene: cena.toJSON(), scripts, backgroundType: 'Default', environmentType: 'Default',
	};
}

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
