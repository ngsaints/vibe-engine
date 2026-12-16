import * as T from '/three.module.js';

const f = Math.fround;
const vetor = (x, y, z) => new T.Vector3(x, y, z);
const arredondar = v => v.set(f(v.x), f(v.y), f(v.z));

function vale(scene, mundo) {
	const objeto = nome => scene.object.children.find(o => o.name === nome);
	const terreno = objeto('terreno');
	const inicio = objeto('jogador').matrix.slice(12, 15).map(f);
	const g = scene.geometries.find(g => g.uuid === terreno.geometry);
	const n = g.nx, fim = n - 1, lado = f(g.largura);
	const bytes = new DataView(Uint8Array.from(atob(g.alturas), c => c.charCodeAt(0)).buffer);
	const h = Float32Array.from({ length: n * n }, (_, i) =>
		f(terreno.matrix[13]) + f(bytes.getInt16(i * 2, true) * f(0.01)));
	const eixo = i => f(f(f(i / fim) - 0.5) * lado);
	const ponto = (x, z) => vetor(eixo(x), h[z * n + x], eixo(z));
	const sol = vetor(-0.7, 1, 0.45).normalize();
	const material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
	for (let z0 = 0; z0 < fim; z0 += 40) {
		for (let x0 = 0; x0 < fim; x0 += 40) {
			const x1 = Math.min(x0 + 40, fim), z1 = Math.min(z0 + 40, fim);
			const linha = x1 - x0 + 1;
			const pos = [], cores = [], indices = [];
			for (let z = z0; z <= z1; z++) {
				for (let x = x0; x <= x1; x++) {
					const a = pos.length / 3;
					ponto(x, z).toArray(pos, pos.length);
					const dx = ponto(Math.min(x + 1, fim), z).sub(ponto(Math.max(x - 1, 0), z));
					const dz = ponto(x, Math.min(z + 1, fim)).sub(ponto(x, Math.max(z - 1, 0)));
					const normal = arredondar(dz.cross(dx).normalize());
					const luz = 0.38 + 0.62 * Math.max(normal.dot(sol), 0);
					const cor = vetor(0.34, 0.61, 0.36).lerp(vetor(0.63, 0.60, 0.53),
						Math.min((1 - normal.y) * 3.5, 1)).multiplyScalar(luz * 255);
					cores.push(cor.x, cor.y, cor.z);
					if (x < x1 && z < z1) indices.push(a, a + linha, a + 1, a + 1, a + linha, a + linha + 1);
				}
			}
			const geo = new T.BufferGeometry();
			geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
			geo.setAttribute('color', new T.Uint8BufferAttribute(cores, 3, true));
			geo.setIndex(indices);
			const bloco = new T.Mesh(geo, material);
			bloco.frustumCulled = false;
			mundo.add(bloco);
		}
	}

	function piso(x, z) {
		const grade = v => f(Math.min(1, Math.max(0, f(f(v / lado) + 0.5))) * fim);
		const gx = grade(x), gz = grade(z);
		const i = Math.min(Math.floor(gx), n - 2), j = Math.min(Math.floor(gz), n - 2);
		const a = j * n + i, u = gx - i, v = gz - j;
		const soma = (a, b, c) => f(f(f(a) + f(b)) + f(c));
		return f(u + v) <= 1
			? soma(h[a] * f(f(1 - u) - v), h[a + 1] * u, h[a + n] * v)
			: soma(h[a + n + 1] * f(f(u + v) - 1), h[a + 1] * f(1 - v), h[a + n] * f(1 - u));
	}
	return { p: vetor(...inicio), lado, piso };
}

function personagem(mundo) {
	const grupo = new T.Group();
	mundo.add(grupo);
	function cubo(rgb, x, y, z, w, h, d) {
		const color = new T.Color(...rgb.map(c => c / 255));
		const malha = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
		malha.position.set(x, y, z);
		grupo.add(malha);
		return malha;
	}
	const azul = [30, 48, 73], laranja = [255, 160, 0];
	const membros = [-1, 1].map(s => ({
		s, perna: cubo(azul, s * 0.16, 0.28, 0, 0.23, 0.56, 0.28),
		braco: cubo(laranja, s * 0.42, 0.9, 0, 0.17, 0.55, 0.2),
	}));
	cubo(laranja, 0, 0.91, 0, 0.63, 0.72, 0.43);
	cubo([255, 255, 255], 0, 1.54, 0, 0.64, 0.49, 0.53);
	cubo(azul, 0, 1.54, 0.27, 0.47, 0.19, 0.04);
	return (p, fase) => {
		grupo.position.copy(p);
		for (const { s, perna, braco } of membros) {
			perna.position.z = s * Math.sin(fase) * 0.16;
			braco.position.z = -s * Math.sin(fase) * 0.18;
		}
	};
}

export async function rodar() {
	const largura = Number(location.search.slice(1)), altura = largura * 9 / 16;
	const r = new T.WebGLRenderer({ antialias: false });
	r.outputColorSpace = T.LinearSRGBColorSpace;
	r.setSize(largura, altura, false);
	document.body.append(r.domElement);
	const gl = r.getContext();
	const ext = gl.getExtension('WEBGL_debug_renderer_info');
	if (!ext) throw Error('GPU WebGL não identificada');
	const gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
	if (/swiftshader|software|llvmpipe|softpipe|basic render|warp|gdi generic/i.test(gpu))
		throw Error('Renderização por software: ' + gpu);
	function conferir() {
		if (gl.isContextLost() || gl.drawingBufferWidth !== largura || gl.drawingBufferHeight !== altura ||
			gl.getContextAttributes().antialias || gl.getParameter(gl.SAMPLES) > 1 || document.hidden)
			throw Error('Janela oculta, contexto perdido, MSAA ou framebuffer incorreto');
	}
	conferir();
	const texto = await (await fetch('/cena.json')).text();
	const quadro = () => new Promise(ok => requestAnimationFrame(ok));
	await quadro();
	const inicio = performance.now();
	const mundo = new T.Scene();
	const { p, piso } = vale(JSON.parse(texto).scene, mundo);
	const mover = personagem(mundo);
	const camera = new T.PerspectiveCamera(45, largura / altura, 0.01, 10000);
	r.setClearColor(new T.Color(164 / 255, 211 / 255, 239 / 255));
	const tempos = [], passo = f(1 / 120);
	let vy = 0, primeiroMs, anterior;
	for (let i = 0; i < 780; i++) {
		if (i === 180) {
			await (await fetch('/inicio')).json();
			await quadro();
			anterior = performance.now();
		}
		for (let j = 0; j < 2; j++) {
			p.z = f(p.z + (i < 480 ? -4 : 4) * passo);
			vy = f(vy - f(12 * passo));
			p.y = f(p.y + f(vy * passo));
			const y = piso(p.x, p.z);
			if (p.y <= y) { p.y = y; vy = 0; }
		}
		mover(p, f((i + 1) / 6));
		const z = f(p.z + 6);
		camera.position.set(p.x, Math.max(f(p.y + 3.5), f(piso(p.x, z) + 1)), z);
		camera.lookAt(p.x, f(p.y + 1), p.z);
		r.render(mundo, camera);
		await quadro();
		const agora = performance.now();
		if (!i) primeiroMs = agora - inicio;
		if (i >= 180) tempos.push(agora - anterior);
		anterior = agora;
	}
	const recursos = await (await fetch('/fim')).json();
	conferir();
	tempos.sort((a, b) => a - b);
	window.__capturar = () => {
		r.render(mundo, camera);
		return r.domElement.toDataURL();
	};
	window.__resultado = { gpu, largura, altura, primeiroMs, ...recursos, posicao: p.toArray(),
		fps: 600000 / tempos.reduce((a, b) => a + b),
		medianaMs: (tempos[299] + tempos[300]) / 2, p95Ms: tempos[569], p99Ms: tempos[593] };
}
