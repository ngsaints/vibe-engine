// Céu calculado pela física da atmosfera (espalhamento de Rayleigh e Mie): a cor sai da posição do sol, com o
// disco do sol e uma camada de nuvens. Vira uma imagem 360° em alta faixa de luz, que a água também reflete.
import * as THREE from 'three';

const RAIO = 6371e3, TOPO = 6471e3, ALTURA_AR = 8000, ALTURA_PO = 1200;
const AR = [5.8e-6, 13.5e-6, 33.1e-6], PO = 21e-6, G = 0.76;
const VOLTA = [0.27, 0.37, 0.52]; // cor da luz de espalhamentos repetidos

/** Distância até sair da atmosfera, partindo de "origem" (a partir do centro do planeta) na direção d. */
function ateSair(oy, dy) {
	const b = oy * dy;
	return -b + Math.sqrt(b * b - (oy * oy - TOPO * TOPO));
}

/** Luz que chega ao olho olhando numa direção, com o sol em "sol". Devolve [r, g, b]. */
function espalhar(dx, dy, dz, sol, poeira) {
	const oy = RAIO + 500, passo = ateSair(oy, dy) / 18;
	const somaAr = [0, 0, 0], somaPo = [0, 0, 0], somaVolta = [0, 0, 0];
	let fundoAr = 0, fundoPo = 0;
	for (let i = 0; i < 18; i++) {
		const t = (i + 0.5) * passo;
		const x = dx * t, y = oy + dy * t, z = dz * t;
		const alto = Math.hypot(x, y, z) - RAIO;
		const ar = Math.exp(-alto / ALTURA_AR) * passo, po = Math.exp(-alto / ALTURA_PO) * passo;
		fundoAr += ar;
		fundoPo += po;
		// luz que já se espalhou outras vezes: chega de todo lado, mesmo onde o sol direto não chega
		for (let k = 0; k < 3; k++) somaVolta[k] += ar * AR[k] * Math.exp(-AR[k] * fundoAr * 0.55);
		// quanto de ar há entre esse ponto e o sol
		const b = x * sol.x + y * sol.y + z * sol.z, c = x * x + y * y + z * z;
		const aoSol = -b + Math.sqrt(Math.max(b * b - (c - TOPO * TOPO), 0));
		const bate = b < 0 && b * b - (c - RAIO * RAIO) > 0;
		if (bate) continue; // na sombra do planeta
		let solAr = 0, solPo = 0;
		const meio = aoSol / 6;
		for (let j = 0; j < 6; j++) {
			const s = (j + 0.5) * meio;
			const h = Math.hypot(x + sol.x * s, y + sol.y * s, z + sol.z * s) - RAIO;
			solAr += Math.exp(-h / ALTURA_AR) * meio;
			solPo += Math.exp(-h / ALTURA_PO) * meio;
		}
		for (let k = 0; k < 3; k++) {
			const perda = Math.exp(-(AR[k] * (fundoAr + solAr) + PO * poeira * 1.1 * (fundoPo + solPo)));
			somaAr[k] += ar * perda;
			somaPo[k] += po * perda;
		}
	}
	const mu = dx * sol.x + dy * sol.y + dz * sol.z;
	const faseAr = (3 / (16 * Math.PI)) * (1 + mu * mu);
	const fasePo = ((3 / (8 * Math.PI)) * (1 - G * G) * (1 + mu * mu)) / ((2 + G * G) * Math.pow(1 + G * G - 2 * G * mu, 1.5));
	const dia = Math.min(Math.max(sol.y * 2.2 + 0.16, 0), 1);
	return [0, 1, 2].map((k) => 22 * (somaAr[k] * AR[k] * faseAr + somaPo[k] * PO * poeira * fasePo) + somaVolta[k] * dia * VOLTA[k]);
}

/** Cor da luz do sol depois de atravessar o ar. */
function corDoSol(sol, poeira) {
	const oy = RAIO + 500, passo = ateSair(oy, Math.max(sol.y, 0.005)) / 40;
	let ar = 0, po = 0;
	for (let i = 0; i < 40; i++) {
		const t = (i + 0.5) * passo, h = Math.hypot(sol.x * t, oy + Math.max(sol.y, 0.005) * t, sol.z * t) - RAIO;
		ar += Math.exp(-h / ALTURA_AR) * passo;
		po += Math.exp(-h / ALTURA_PO) * passo;
	}
	return AR.map((a) => Math.exp(-(a * ar + PO * poeira * 1.1 * po)));
}

const acaso = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function ruido(x, y) {
	const i = Math.floor(x), j = Math.floor(y);
	let u = x - i, v = y - j;
	u = u * u * (3 - 2 * u);
	v = v * v * (3 - 2 * v);
	const a = acaso(i, j) + (acaso(i + 1, j) - acaso(i, j)) * u, b = acaso(i, j + 1) + (acaso(i + 1, j + 1) - acaso(i, j + 1)) * u;
	return a + (b - a) * v;
}
function fofo(x, y) {
	let soma = 0, peso = 0.5;
	for (let o = 0; o < 5; o++) {
		soma += ruido(x, y) * peso;
		[x, y] = [x * 1.62 - y * 1.18 + 7.1, x * 1.18 + y * 1.62 + 3.7];
		peso *= 0.52;
	}
	return soma;
}

const suave = (a, b, v) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const LARGURA = 1024, ALTURA = 512, GRADE_X = 128, GRADE_Y = 48;

/** { sol: Vector3 unitário, nuvens: 0..1, cinza: 0..1, poeira, chao: '#cor', exposicao } -> textura 360°. */
export function criarCeuAtmosferico({ sol, nuvens = 0.35, cinza = 0, poeira = 1, chao = '#6f6c58', exposicao = 1 }) {
	// a parte cara é calculada numa grade pequena, mais fina perto do horizonte, e depois ampliada
	const grade = new Float32Array(GRADE_X * GRADE_Y * 3);
	for (let j = 0; j < GRADE_Y; j++) {
		const elevacao = ((j / (GRADE_Y - 1)) ** 2) * (Math.PI / 2) + 0.004;
		for (let i = 0; i < GRADE_X; i++) {
			const volta = (i / GRADE_X - 0.5) * 2 * Math.PI;
			grade.set(espalhar(Math.cos(elevacao) * Math.cos(volta), Math.sin(elevacao), Math.cos(elevacao) * Math.sin(volta), sol, poeira), (j * GRADE_X + i) * 3);
		}
	}
	const luzSol = corDoSol(sol, poeira);
	const baixo = new THREE.Color(chao);
	const aberto = [0, 1, 2].map((k) => grade[((GRADE_Y - 12) * GRADE_X) * 3 + k]); // céu alto: ilumina a sombra das nuvens
	const dados = new Uint16Array(LARGURA * ALTURA * 4);
	const cor = [0, 0, 0], horizonte = [0, 0, 0];
	const paraTela = (v) => Math.pow(1 - Math.exp(-v * exposicao), 2.2);
	for (let j = 0; j < ALTURA; j++) {
		const elevacao = ((j + 0.5) / ALTURA - 0.5) * Math.PI;
		const gy = Math.sqrt(Math.max(elevacao - 0.004, 0) / (Math.PI / 2)) * (GRADE_Y - 1), y0 = Math.min(Math.floor(gy), GRADE_Y - 2), fy = Math.min(gy - y0, 1);
		const sobe = Math.sin(elevacao), raio = Math.cos(elevacao);
		for (let i = 0; i < LARGURA; i++) {
			const volta = ((i + 0.5) / LARGURA - 0.5) * 2 * Math.PI;
			const dx = raio * Math.cos(volta), dz = raio * Math.sin(volta);
			const gx = (i / LARGURA) * GRADE_X, x0 = Math.floor(gx) % GRADE_X, x1 = (x0 + 1) % GRADE_X, fx = gx - Math.floor(gx);
			for (let k = 0; k < 3; k++) {
				const a = grade[(y0 * GRADE_X + x0) * 3 + k], b = grade[(y0 * GRADE_X + x1) * 3 + k];
				const c = grade[((y0 + 1) * GRADE_X + x0) * 3 + k], d = grade[((y0 + 1) * GRADE_X + x1) * 3 + k];
				cor[k] = (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
			}
			const mu = dx * sol.x + sobe * sol.y + dz * sol.z;
			// com o sol alto, a névoa do horizonte é clara e azulada, não amarelada
			const nevoa = suave(0.12, 0.5, sol.y) * (1 - suave(0, 0.3, elevacao)) * 0.75;
			if (nevoa > 0) { const l = cor[0] * 0.25 + cor[1] * 0.6 + cor[2] * 0.15; cor[0] += (l * 0.9 - cor[0]) * nevoa; cor[1] += (l * 1.02 - cor[1]) * nevoa; cor[2] += (l * 1.22 - cor[2]) * nevoa; }
			if (cinza) { const l = cor[0] * 0.25 + cor[1] * 0.6 + cor[2] * 0.15; for (let k = 0; k < 3; k++) cor[k] += (l * 1.15 - cor[k]) * cinza; }
			if (nuvens > 0 && sobe > 0.01) {
				const px = (dx / (sobe + 0.14)) * 1.25, pz = (dz / (sobe + 0.14)) * 1.25;
				const forma = fofo(px + 3.1, pz * 1.15 + 9.4);
				const corte = 0.72 - nuvens * 0.42;
				const densa = suave(corte, corte + 0.24, forma) * suave(0.01, 0.2, sobe);
				if (densa > 0) {
					// o lado voltado para o sol é mais claro; o miolo, mais escuro
					const sombra = suave(corte, corte + 0.3, fofo(px + 3.1 + sol.x * 0.22, pz * 1.15 + 9.4 + sol.z * 0.22));
					const borda = Math.pow(Math.max(mu, 0), 10) * (1 - densa) * 2.2;
					for (let k = 0; k < 3; k++) {
						const nuvem = aberto[k] * 0.9 + 0.12 + luzSol[k] * (1.15 * (1 - sombra * 0.72) + borda) * (1 - cinza * 0.75);
						cor[k] += (nuvem - cor[k]) * densa * 0.92;
					}
				}
			}
			for (let k = 0; k < 3; k++) cor[k] = paraTela(cor[k]);
			if (j === ALTURA / 2) for (let k = 0; k < 3; k++) horizonte[k] += cor[k] / LARGURA;
			if (elevacao < 0) { const m = suave(0, 0.3, -elevacao); cor[0] += (baixo.r - cor[0]) * m; cor[1] += (baixo.g - cor[1]) * m; cor[2] += (baixo.b - cor[2]) * m; }
			// disco do sol, bem mais claro que o resto
			const angulo = Math.acos(Math.min(mu, 1));
			if (angulo < 0.03 && elevacao > -0.005) { const disco = (1 - suave(0.011, 0.017, angulo)) * 14 * (1 - cinza); for (let k = 0; k < 3; k++) cor[k] += luzSol[k] * disco; }
			const n = (j * LARGURA + i) * 4;
			for (let k = 0; k < 3; k++) dados[n + k] = THREE.DataUtils.toHalfFloat(Math.min(cor[k], 60));
			dados[n + 3] = THREE.DataUtils.toHalfFloat(1);
		}
	}
	const textura = new THREE.DataTexture(dados, LARGURA, ALTURA, THREE.RGBAFormat, THREE.HalfFloatType);
	textura.mapping = THREE.EquirectangularReflectionMapping;
	textura.colorSpace = THREE.LinearSRGBColorSpace;
	textura.magFilter = textura.minFilter = THREE.LinearFilter;
	textura.wrapS = THREE.RepeatWrapping;
	textura.userData.horizonte = new THREE.Color(...horizonte); // a neblina usa a mesma cor
	textura.needsUpdate = true;
	return textura;
}
