// Vista debaixo d'água: quando a câmera mergulha, uma passada cobre a tela com o que se vê lá embaixo (cor que
// some com a distância, luz dançando no chão e feixes descendo da superfície). E a espuma rendada, usada por toda água.
import * as THREE from 'three';
import { anisotropia } from './qualidade.js';

let renda = null;

/** Textura de espuma: rede de bolhas que emenda sem costura (ruído celular em duas escalas). */
export function texturaDeEspuma() {
	if (renda) return renda;
	const LADO = 256, dados = new Uint8Array(LADO * LADO);
	const acaso = (i, j, s) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
	const celular = (x, y, celulas, semente) => {
		const u = (x / LADO) * celulas, v = (y / LADO) * celulas, i = Math.floor(u), j = Math.floor(v);
		let a = 9, b = 9;
		for (let q = -1; q <= 1; q++) {
			for (let p = -1; p <= 1; p++) {
				const ci = (i + p + celulas) % celulas, cj = (j + q + celulas) % celulas;
				const d = Math.hypot(i + p + acaso(ci, cj, semente) - u, j + q + acaso(ci, cj, semente + 3) - v);
				if (d < a) { b = a; a = d; } else if (d < b) b = d;
			}
		}
		return 1 - Math.min((b - a) * 1.6, 1); // claro nas paredes entre as bolhas
	};
	for (let y = 0; y < LADO; y++) {
		for (let x = 0; x < LADO; x++) {
			const grandes = celular(x, y, 9, 1), miudas = celular(x, y, 26, 7), grao = celular(x, y, 64, 11);
			dados[y * LADO + x] = Math.round(THREE.MathUtils.clamp(Math.pow(grandes, 1.6) * 0.55 + Math.pow(miudas, 1.4) * 0.33 + grao * 0.14, 0, 1) * 255);
		}
	}
	renda = new THREE.DataTexture(dados, LADO, LADO, THREE.RedFormat, THREE.UnsignedByteType);
	renda.wrapS = renda.wrapT = THREE.RepeatWrapping;
	renda.magFilter = THREE.LinearFilter;
	renda.minFilter = THREE.LinearMipmapLinearFilter;
	renda.generateMipmaps = true;
	renda.anisotropy = anisotropia(8);
	renda.needsUpdate = true;
	return renda;
}

const VERTICE = `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAGMENTO = `
#include <common>
uniform sampler2D mapaCor, mapaDistancia, inclina1, inclina2;
uniform mat4 projecaoInversa, mundoDaCamera;
uniform vec4 janela;
uniform vec3 cor, corFunda, solDirecao, solLuz, ceuLuz, lados;
uniform float nivel, clareza, tempo, temOndas;

float acaso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(acaso(i), acaso(i + vec2(1.0, 0.0)), f.x), mix(acaso(i + vec2(0.0, 1.0)), acaso(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Fios de luz que as ondas desenham num ponto abaixo delas. */
float fios(vec2 q) {
	// duas redes de linhas claras que se cruzam
	float a = ruido(q * 1.5 + vec2(tempo * 0.45, tempo * 0.28)), b = ruido(q * 2.1 - vec2(tempo * 0.36, -tempo * 0.41));
	float luz = pow(1.0 - abs(a - b), 9.0);
	if (temOndas > 0.5) {
		// as ondas reais engrossam e afinam as linhas, sem virar granulado
		vec2 lente = textureLod(inclina1, q / lados.y * 1.4, 2.5).zw + textureLod(inclina2, q / lados.z * 0.8, 2.5).zw;
		luz = luz * 0.9 + clamp(pow(1.0 / max(abs(1.0 + (lente.x + lente.y) * 1.5), 0.3), 1.5) - 0.85, 0.0, 1.5) * 0.45;
	}
	return luz;
}

void main() {
	vec2 tela = (gl_FragCoord.xy - janela.xy) / janela.zw;
	// a vista balança um pouco, como através de água em movimento
	vec2 torta = clamp(tela + vec2(sin(tela.y * 28.0 + tempo * 1.7), cos(tela.x * 23.0 + tempo * 1.35)) * 0.0028, 0.001, 0.999);
	float d = texture2D(mapaDistancia, torta).x;
	#ifdef USE_REVERSED_DEPTH_BUFFER
		bool vazio = d <= 0.0000001;
		vec4 p = projecaoInversa * vec4(torta * 2.0 - 1.0, vazio ? 0.001 : d, 1.0);
	#else
		bool vazio = d >= 0.9999999;
		vec4 p = projecaoInversa * vec4(vec3(torta, vazio ? 0.999 : d) * 2.0 - 1.0, 1.0);
	#endif
	vec3 ponto = (mundoDaCamera * vec4(p.xyz / p.w, 1.0)).xyz;
	vec3 direcao = normalize(ponto - cameraPosition);
	float longe = vazio ? 80.0 : distance(ponto, cameraPosition);
	float molhado = longe;
	if (direcao.y > 0.001) molhado = min(longe, (nivel - cameraPosition.y) / direcao.y);

	float visao = clamp(clareza * 7.0, 6.0, 30.0); // metros que se enxerga
	vec3 engole = vec3(3.2, 1.15, 0.9) / visao;
	float prof = max(nivel - cameraPosition.y, 0.0);
	vec3 luz = (solLuz * max(solDirecao.y, 0.0) + ceuLuz) * RECIPROCAL_PI * exp(-prof * 0.1);
	vec3 massa = mix(cor, corFunda, clamp(0.72 + prof * 0.08 - direcao.y * 1.1, 0.0, 1.0)) * luz * 0.95;

	vec3 cena = texture2D(mapaCor, torta).rgb;
	vec2 inclinaSol = solDirecao.xz / max(solDirecao.y, 0.25);
	if (!vazio && ponto.y < nivel - 0.03) {
		float abaixo = nivel - ponto.y;
		cena *= 0.8 + fios(ponto.xz + inclinaSol * abaixo) * 2.4 * exp(-abaixo * 0.18) * clamp(solDirecao.y * 2.0, 0.0, 1.0);
	}
	vec3 passa = exp(-molhado * engole);
	vec3 saida = cena * passa + massa * (1.0 - passa);

	// feixes de luz: andando pelo raio de visão, soma a luz que desce pelas frestas das ondas
	float ate = min(molhado, 20.0), passo = ate / 16.0, soma = 0.0;
	float t = passo * acaso(gl_FragCoord.xy + fract(tempo));
	for (int i = 0; i < 16; i++) {
		vec3 q = cameraPosition + direcao * t;
		float abaixo = max(nivel - q.y, 0.0);
		vec2 alto = q.xz + inclinaSol * abaixo;
		float raios = smoothstep(0.42, 0.85, ruido(alto * 0.85 + vec2(tempo * 0.22, tempo * 0.13)) * 0.65 + ruido(alto * 2.1 - vec2(tempo * 0.19, -tempo * 0.27)) * 0.35);
		soma += raios * exp(-abaixo * 0.22) * exp(-t * 0.13) * step(q.y, nivel) * passo;
		t += passo;
	}
	float paraOSol = 0.55 + 0.9 * pow(max(dot(direcao, solDirecao), 0.0), 3.0);
	saida += mix(cor, vec3(1.0), 0.35) * solLuz * soma * 0.05 * paraOSol * clamp(solDirecao.y * 2.0, 0.0, 1.0);

	vec2 canto = tela - 0.5;
	saida *= 1.0 - dot(canto, canto) * 0.55;
	gl_FragColor = vec4(saida, 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

/** A passada que cobre a tela quando a câmera está dentro da água. "dentro(camera)" diz se está. */
export function criarVistaDeBaixo(superficie, paisagem, dentro, cena) {
	const v = superficie.uniforms;
	const uniforms = {
		mapaCor: { value: null }, mapaDistancia: { value: null }, projecaoInversa: { value: new THREE.Matrix4() }, mundoDaCamera: { value: new THREE.Matrix4() },
		janela: { value: new THREE.Vector4(0, 0, 1, 1) }, nivel: { value: 0 }, temOndas: { value: 0 },
		// os mesmos objetos da superfície: o que mudar lá vale aqui
		cor: v.cor, corFunda: v.corFunda, solDirecao: v.solDirecao, solLuz: v.solLuz, ceuLuz: v.ceuLuz, clareza: v.clareza, tempo: v.tempo,
		inclina1: { value: null }, inclina2: { value: null }, lados: v.lados,
	};
	const material = new THREE.ShaderMaterial({ vertexShader: VERTICE, fragmentShader: FRAGMENTO, uniforms, transparent: true, depthTest: false, depthWrite: false });
	const malha = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
	malha.frustumCulled = false;
	malha.raycast = () => {};
	malha.renderOrder = -2; // por cima do cenário, antes da superfície vista de baixo
	malha.userData.particula = true;
	malha.onBeforeRender = (renderer, c, camera, geometria, usado) => {
		const nivel = usado === material ? dentro(camera) : null;
		const fase = cena();
		const ligada = nivel !== null && !!fase && paisagem.desenhar(renderer, fase, camera, null, uniforms.tempo.value);
		malha.geometry.setDrawRange(0, ligada ? Infinity : 0);
		if (!ligada) return;
		uniforms.mapaCor.value = paisagem.embaixo.texture;
		uniforms.mapaDistancia.value = paisagem.embaixo.depthTexture;
		uniforms.projecaoInversa.value.copy(camera.projectionMatrixInverse);
		uniforms.mundoDaCamera.value.copy(camera.matrixWorld);
		uniforms.nivel.value = nivel;
		uniforms.temOndas.value = superficie.defines.ONDAS_FFT !== undefined ? 1 : 0;
		uniforms.inclina1.value = v.inclina1.value;
		uniforms.inclina2.value = v.inclina2.value;
		renderer.getCurrentViewport(uniforms.janela.value);
		material.uniformsNeedUpdate = true;
	};
	return { malha, descartar() { malha.geometry.dispose(); material.dispose(); } };
}
