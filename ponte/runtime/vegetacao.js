// Vegetação pintada no terreno: grama e flores, como o "Paint Details" da Unity e o "Foliage" da Unreal.
// Dados em terreno.userData.vegetacao = { altura, densidade, vento, cor, corBase, textura?, mapa }
// mapa = { x0, z0, nx, nz, grama, flores }: uma grade de 50 cm (no espaço do terreno) com a densidade pintada.
// Os tufos não são gravados: nascem desse mapa, sempre nos mesmos lugares.
import * as THREE from 'three';
import { urlDoAsset } from './caminhos.js';
import { anisotropia, ehCelular } from './qualidade.js';
import { padroes } from '../../compartilhado/sdk.mjs';

export const CAMADAS_DE_VEGETACAO = ['grama', 'flores'];
const CELULA = 0.5;
const BLOCO = 12; // metros: cada bloco é desenhado (ou descartado) de uma vez
const ALCANCE = 70; // metros: além disso a vegetação some
const MAXIMO = 60000; // tufos por terreno
const POR_METRO = { grama: 7, flores: 1.6 };
const FURO = 6; // o mesmo valor de furo usado em terreno.js

export const completarVegetacao = (d = {}) => ({ ...padroes('vegetacao', d), ...d });

const paraTexto = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const deTexto = (texto) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));
const acaso = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };

/** Grade de densidade cobrindo o terreno inteiro, aproveitando o que já estava pintado. */
export function abrirMapa(vegetacao, dados) {
	const x0 = -dados.largura / 2, z0 = -dados.profundidade / 2;
	const nx = Math.ceil(dados.largura / CELULA), nz = Math.ceil(dados.profundidade / CELULA);
	const grade = { x0, z0, nx, nz, grama: new Uint8Array(nx * nz), flores: new Uint8Array(nx * nz) };
	const antes = vegetacao?.mapa;
	if (!antes) return grade;
	for (const camada of CAMADAS_DE_VEGETACAO) {
		const velho = deTexto(antes[camada] ?? '');
		for (let j = 0; j < nz; j++) {
			for (let i = 0; i < nx; i++) {
				const a = Math.floor((x0 + (i + 0.5) * CELULA - antes.x0) / CELULA), b = Math.floor((z0 + (j + 0.5) * CELULA - antes.z0) / CELULA);
				if (a >= 0 && b >= 0 && a < antes.nx && b < antes.nz) grade[camada][j * nx + i] = velho[b * antes.nx + a] ?? 0;
			}
		}
	}
	return grade;
}

export const fecharMapa = (g) => ({ x0: g.x0, z0: g.z0, nx: g.nx, nz: g.nz, grama: paraTexto(g.grama), flores: paraTexto(g.flores) });

/** x, z e raio no espaço do terreno. camada: 'grama', 'flores' ou 'tudo' (para arrancar). quanto: -1 a 1. */
export function pincelarVegetacao(grade, { camada = 'grama', x, z, raio = 3, quanto = 1 }) {
	const camadas = camada === 'tudo' ? CAMADAS_DE_VEGETACAO : [camada];
	const i0 = Math.max(0, Math.floor((x - raio - grade.x0) / CELULA)), i1 = Math.min(grade.nx - 1, Math.ceil((x + raio - grade.x0) / CELULA));
	const j0 = Math.max(0, Math.floor((z - raio - grade.z0) / CELULA)), j1 = Math.min(grade.nz - 1, Math.ceil((z + raio - grade.z0) / CELULA));
	for (let j = j0; j <= j1; j++) {
		for (let i = i0; i <= i1; i++) {
			const d = Math.hypot(grade.x0 + (i + 0.5) * CELULA - x, grade.z0 + (j + 0.5) * CELULA - z) / raio;
			if (d >= 1) continue;
			const peso = Math.min(1, (1 - d) * 2.5);
			for (const c of camadas) {
				const n = j * grade.nx + i, passo = quanto * peso * 255;
				// plantando, para no limite pintado pela borda; arrancando, vai até zero
				grade[c][n] = passo >= 0 ? Math.max(grade[c][n], Math.min(255, Math.round(passo))) : Math.max(0, Math.round(grade[c][n] + passo));
			}
		}
	}
}

/** Altura e dados do terreno num ponto local (x, z); null fora dele ou num furo. */
function chao(dados, x, z) {
	const { largura, profundidade, nx, nz, alturas, pintura } = dados;
	const u = (x / largura + 0.5) * (nx - 1), v = (z / profundidade + 0.5) * (nz - 1);
	if (u < 0 || v < 0 || u > nx - 1 || v > nz - 1) return null;
	const i = Math.min(nx - 2, Math.floor(u)), j = Math.min(nz - 2, Math.floor(v)), a = u - i, b = v - j, n = j * nx + i;
	const perto = Math.round(v) * nx + Math.round(u);
	if (pintura[perto] === FURO) return null;
	return { h: (alturas[n] * (1 - a) + alturas[n + 1] * a) * (1 - b) + (alturas[n + nx] * (1 - a) + alturas[n + nx + 1] * a) * b, vertice: perto };
}

/** Cobre o terreno onde a camada de textura é grama (evita terra, pedra, areia, neve, encostas e o que "evitar" disser). */
export function cobrir(grade, geometria, camada, evitar = () => false) {
	const pesos = geometria.attributes.pesos, normal = geometria.attributes.normal;
	for (let j = 0; j < grade.nz; j++) {
		for (let i = 0; i < grade.nx; i++) {
			const x = grade.x0 + (i + 0.5) * CELULA, z = grade.z0 + (j + 0.5) * CELULA;
			const ponto = chao(geometria.dados, x, z);
			let valor = 0;
			if (ponto && !evitar(x, ponto.h, z)) {
				const verde = pesos.getX(ponto.vertice), plano = THREE.MathUtils.smoothstep(normal.getY(ponto.vertice), 0.72, 0.9);
				valor = Math.max(0, verde - 0.35) / 0.65 * plano;
				// flores nascem em manchas; a grama, com pequenas falhas
				const mancha = acaso(Math.floor(x / 3.5), Math.floor(z / 3.5), 5) * 0.6 + acaso(Math.floor(x / 1.5), Math.floor(z / 1.5), 9) * 0.4;
				valor *= camada === 'flores' ? THREE.MathUtils.smoothstep(mancha, 0.62, 0.85) : 0.75 + mancha * 0.25;
			}
			grade[camada][j * grade.nx + i] = Math.round(valor * 255);
		}
	}
}

// ---------- os desenhos de um tufo (altura 1) ----------

function montar(faces) {
	const posicao = [], normal = [], uv = [], petala = [];
	for (const { pontos, normais, uvs, tipo = 0 } of faces) {
		pontos.forEach((p, i) => { posicao.push(...p); normal.push(...normais[i]); uv.push(...uvs[i]); petala.push(tipo); });
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(posicao, 3));
	g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setAttribute('petala', new THREE.Float32BufferAttribute(petala, 1));
	return g;
}

/** Uma folha curvada em três trechos, saindo de (x, z) e caindo para a direção "a". */
function folha(faces, { x, z, a, altura, queda, largura, tipo = 0 }) {
	const dx = Math.sin(a), dz = Math.cos(a), lx = dz, lz = -dx;
	const nivel = (t, meia) => [-1, 1].map((s) => [x + dx * queda * t * t + lx * meia * s, altura * t * (1 - 0.18 * t * t * (queda / 0.4)), z + dz * queda * t * t + lz * meia * s]);
	const niveis = [[0, largura], [0.42, largura * 0.82], [0.75, largura * 0.55]].map(([t, w]) => ({ t, p: nivel(t, w) }));
	const ponta = { t: 1, p: nivel(1, 0)[0] };
	const n = [dx * 0.3, 0.93, dz * 0.3];
	const tri = (pontos, ts) => faces.push({ pontos, normais: [n, n, n], uvs: ts.map((t) => [0.5, t]), tipo });
	for (let i = 0; i < 2; i++) {
		const [b, c] = [niveis[i], niveis[i + 1]];
		tri([b.p[0], b.p[1], c.p[1]], [b.t, b.t, c.t]);
		tri([b.p[0], c.p[1], c.p[0]], [b.t, c.t, c.t]);
	}
	tri([niveis[2].p[0], niveis[2].p[1], ponta.p], [niveis[2].t, niveis[2].t, 1]);
}

function tufoDeGrama() {
	const faces = [];
	for (let i = 0; i < 7; i++) {
		const a = i * 2.4 + acaso(i, 1, 2) * 0.8, r = 0.05 + acaso(i, 3, 4) * 0.22;
		folha(faces, { x: Math.sin(a) * r, z: Math.cos(a) * r, a: a + (acaso(i, 5, 6) - 0.5), altura: 0.6 + acaso(i, 7, 8) * 0.45, queda: 0.12 + acaso(i, 9, 10) * 0.34, largura: 0.035 + acaso(i, 2, 9) * 0.02 });
	}
	return montar(faces);
}

function tufoDeFlores() {
	const faces = [], cima = [0, 1, 0];
	for (let i = 0; i < 3; i++) {
		const a = i * 2.1, x = Math.sin(a) * 0.22, z = Math.cos(a) * 0.22, alto = 0.75 + acaso(i, 4, 1) * 0.35;
		folha(faces, { x, z, a, altura: alto, queda: 0.05, largura: 0.016 });
		folha(faces, { x, z, a: a + 2.2, altura: alto * 0.42, queda: 0.22, largura: 0.04 });
		const cx = x + Math.sin(a) * 0.05, cz = z + Math.cos(a) * 0.05, y = alto * 0.93;
		for (let p = 0; p < 6; p++) {
			const b = (p / 6) * Math.PI * 2, c = b + 0.62, m = b + 0.31;
			const borda = (g, r, h) => [cx + Math.sin(g) * r, y + h, cz + Math.cos(g) * r];
			faces.push({ pontos: [[cx, y, cz], borda(b, 0.1, 0.02), borda(m, 0.15, 0.035)], normais: [cima, cima, cima], uvs: [[0.5, 1], [0.5, 1], [0.5, 1]], tipo: 1 });
			faces.push({ pontos: [[cx, y, cz], borda(m, 0.15, 0.035), borda(c, 0.1, 0.02)], normais: [cima, cima, cima], uvs: [[0.5, 1], [0.5, 1], [0.5, 1]], tipo: 1 });
			faces.push({ pontos: [[cx, y + 0.03, cz], borda(b, 0.04, 0.028), borda(c + 0.45, 0.04, 0.028)], normais: [cima, cima, cima], uvs: [[0.5, 1], [0.5, 1], [0.5, 1]], tipo: 2 });
		}
	}
	return montar(faces);
}

/** Planos cruzados para a imagem do usuário (foto de um tufo em fundo transparente). */
function tufoDeImagem() {
	const faces = [], n = [0, 1, 0];
	for (let i = 0; i < 3; i++) {
		const a = (i / 3) * Math.PI, x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.55;
		const p = [[-x, 0, -z], [x, 0, z], [x, 1, z], [-x, 1, -z]], t = [[0, 0], [1, 0], [1, 1], [0, 1]];
		for (const ordem of [[0, 1, 2], [0, 2, 3]]) faces.push({ pontos: ordem.map((k) => p[k]), normais: [n, n, n], uvs: ordem.map((k) => t[k]) });
	}
	return montar(faces);
}

const imagens = new Map();
function imagem(arquivo) {
	if (!imagens.has(arquivo)) {
		const t = new THREE.TextureLoader().load(urlDoAsset(arquivo), () => window.dispatchEvent(new Event('me-textura')));
		t.colorSpace = THREE.SRGBColorSpace;
		t.anisotropy = anisotropia(4);
		imagens.set(arquivo, t);
	}
	return imagens.get(arquivo);
}

/** Material comum (recebe luz, sombra e neblina da fase) com vento e sumiço na distância. */
function material(camada, ajustes, tempo) {
	const propria = camada === 'grama' && ajustes.textura ? imagem(ajustes.textura) : null;
	const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: propria, alphaTest: propria ? 0.45 : 0 });
	const uniformes = { tempo, vento: { value: ajustes.vento }, corBase: { value: new THREE.Color(ajustes.corBase) }, corPonta: { value: new THREE.Color(ajustes.cor) }, alcance: { value: ALCANCE } };
	m.onBeforeCompile = (programa) => {
		Object.assign(programa.uniforms, uniformes);
		programa.vertexShader = programa.vertexShader
			.replace('#include <common>', '#include <common>\nuniform float tempo, vento, alcance;\nattribute float petala;\nvarying float vAlto, vPetala;')
			.replace('#include <begin_vertex>', `#include <begin_vertex>
				vAlto = position.y;
				vPetala = petala;
				vec3 raiz = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
				transformed *= 1.0 - smoothstep(alcance * 0.7, alcance, distance(raiz, cameraPosition));`)
			.replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
				float rajada = sin(tempo * 1.7 + raiz.x * 0.45 + raiz.z * 0.3) + 0.45 * sin(tempo * 3.3 + raiz.x * 1.7 - raiz.z * 1.2);
				float dobra = position.y * position.y * length(instanceMatrix[1].xyz); // só a ponta balança
				mvPosition.xz += vec2(0.85, 0.5) * (rajada * 0.13 + 0.05) * vento * dobra;
				mvPosition = modelViewMatrix * mvPosition;
				gl_Position = projectionMatrix * mvPosition;`);
		programa.fragmentShader = programa.fragmentShader
			.replace('#include <common>', '#include <common>\nuniform vec3 corBase, corPonta;\nvarying float vAlto, vPetala;')
			.replace('#include <color_fragment>', `#include <color_fragment>
				#ifdef USE_MAP
					diffuseColor.rgb *= mix(0.55, 1.1, vAlto);
				#else
					if (vPetala > 1.5) diffuseColor.rgb = vec3(0.95, 0.66, 0.08);
					else if (vPetala < 0.5) diffuseColor.rgb = mix(corBase, corPonta, vAlto) ${camada === 'grama' ? '* vColor.rgb' : ''};
				#endif`)
			// as duas faces da folha usam a mesma direção de luz (virada para cima)
			.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif');
	};
	m.customProgramCacheKey = () => 'vegetacao-' + camada + (propria ? '-imagem' : '');
	return m;
}

const PETALAS = ['#ffffff', '#ffd83d', '#ff8fb8', '#b79bff', '#ff7048'];

/** Os tufos de um terreno prontos para desenhar. grupo é filho (ou cópia da posição) do terreno. */
export function criarVegetacao(geometria, entrada) {
	const centro = new THREE.Vector3(), olho = new THREE.Vector3();
	const ajustes = completarVegetacao(entrada);
	const celular = ehCelular();
	const grade = abrirMapa(ajustes, geometria.dados);
	const grupo = new THREE.Group();
	grupo.userData.particula = true;
	const tempo = { value: 0 };
	const recursos = [];
	let total = 0;

	// quantos tufos o mapa pede, para respeitar o limite
	let pedidos = 0;
	for (const camada of CAMADAS_DE_VEGETACAO) for (const v of grade[camada]) pedidos += (v / 255) * POR_METRO[camada] * CELULA * CELULA;
	const escassez = Math.min(1, MAXIMO / Math.max(1, pedidos * ajustes.densidade));

	CAMADAS_DE_VEGETACAO.forEach((camada, indice) => {
		const blocos = new Map();
		for (let j = 0; j < grade.nz; j++) {
			for (let i = 0; i < grade.nx; i++) {
				const valor = grade[camada][j * grade.nx + i];
				if (!valor) continue;
				// posições presas ao lugar do terreno: pintar de novo não embaralha o que já existia
				const gx = Math.round((grade.x0 + i * CELULA) / CELULA), gz = Math.round((grade.z0 + j * CELULA) / CELULA);
				const media = (valor / 255) * POR_METRO[camada] * CELULA * CELULA * ajustes.densidade * escassez;
				const quantos = Math.floor(media + acaso(gx, gz, 11 + indice));
				for (let k = 0; k < quantos; k++) {
					const x = grade.x0 + (i + acaso(gx, gz, k * 3 + 1 + indice)) * CELULA, z = grade.z0 + (j + acaso(gx, gz, k * 3 + 2 + indice)) * CELULA;
					const ponto = chao(geometria.dados, x, z);
					if (!ponto) continue;
					const chave = Math.floor(x / BLOCO) + ',' + Math.floor(z / BLOCO);
					if (!blocos.has(chave)) blocos.set(chave, []);
					blocos.get(chave).push([x, ponto.h - 0.02, z, acaso(gx, gz, k + 31), acaso(gx, gz, k + 57), acaso(gx, gz, k + 83)]);
				}
			}
		}
		if (!blocos.size) return;
		const desenho = camada === 'flores' ? tufoDeFlores() : ajustes.textura ? tufoDeImagem() : tufoDeGrama();
		const tinta = material(camada, ajustes, tempo);
		recursos.push(desenho, tinta);
		const boneco = new THREE.Object3D(), cor = new THREE.Color();
		for (const tufos of blocos.values()) {
			tufos.sort((a, b) => a[5] - b[5]); // ordem embaralhada: desenhar só os primeiros rareia por igual
			const escolhidos = celular ? tufos.filter((_, n) => n % 2 === 0) : tufos; // no celular, metade dos tufos
			const malha = new THREE.InstancedMesh(desenho, tinta, escolhidos.length);
			escolhidos.forEach(([x, y, z, a, b, c], n) => {
				const alto = ajustes.altura * (0.7 + b * 0.6) * (camada === 'flores' ? 1.05 : 1), largo = Math.max(0.28, ajustes.altura * 0.85) * (0.8 + c * 0.45);
				boneco.position.set(x, y, z);
				boneco.rotation.y = a * Math.PI * 2;
				boneco.scale.set(largo, alto, largo);
				boneco.updateMatrix();
				malha.setMatrixAt(n, boneco.matrix);
				if (camada === 'flores') cor.set(PETALAS[Math.floor(c * 997) % PETALAS.length]);
				else cor.setRGB(0.86 + a * 0.28, 0.9 + c * 0.2, 0.82 + b * 0.2);
				malha.setColorAt(n, cor);
			});
			malha.computeBoundingSphere();
			malha.receiveShadow = true;
			malha.userData.particula = true;
			malha.raycast = () => {};
			// Passes de oclusão e desfoque trocam o material: milhares de folhas finas só sujariam a imagem.
			// Nível de detalhe: de perto o bloco inteiro; ao longe, cada vez menos tufos; além do alcance, nenhum.
			malha.onBeforeRender = (r, s, camera, g, usado) => {
				if (usado !== tinta) { malha.count = 0; return; }
				centro.copy(malha.boundingSphere.center).applyMatrix4(malha.matrixWorld);
				const longe = camera.isPerspectiveCamera ? centro.distanceTo(olho.setFromMatrixPosition(camera.matrixWorld)) - malha.boundingSphere.radius : 0;
				malha.count = Math.ceil(escolhidos.length * (longe > ALCANCE ? 0 : longe > ALCANCE * 0.55 ? 0.35 : longe > ALCANCE * 0.3 ? 0.65 : 1));
			};
			malha.onAfterRender = () => { malha.count = escolhidos.length; };
			grupo.add(malha);
			total += escolhidos.length;
		}
	});

	return {
		grupo,
		total,
		atualizar(segundos) { tempo.value = segundos % 3600; },
		descartar() {
			for (const malha of grupo.children) malha.dispose();
			for (const r of recursos) r.dispose();
			grupo.removeFromParent();
		},
	};
}

/** Sistema do jogo. */
export function criarSistemaDeVegetacao(cena, camera, renderer) {
	if (renderer && !renderer.isWebGLRenderer) return null;
	const itens = [];
	cena.traverse((o) => { if (o.userData.vegetacao && o.geometry?.type === 'TerrenoGeometry') itens.push(o); });
	if (!itens.length) return null;
	const plantas = itens.map((terreno) => {
		const v = criarVegetacao(terreno.geometry, terreno.userData.vegetacao);
		terreno.add(v.grupo);
		return v;
	});
	let tempo = 0;
	return {
		atualizar(dt) { tempo += dt; for (const v of plantas) v.atualizar(tempo); },
		parar() { for (const v of plantas) v.descartar(); },
	};
}
