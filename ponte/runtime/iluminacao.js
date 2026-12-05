// Iluminação pronta por fase: céu, sol, luz do ambiente, sombras e neblina.
// Dados em cena.userData.iluminacao = { clima, direcao, altura, forca, neblina, sombras, ceu?, giroCeu? }
// "ceu" é uma imagem 360° (equiretangular) da pasta assets: HDR/EXR, ou PNG/JPG/WEBP em proporção 2:1.
// Os céus são recriados a partir desses dados e nunca são gravados dentro de cena.json.
// Usa a luz direcional "sol" e a luz de céu "luz_ceu" da cena (criadas pela ação, se faltarem).
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { personagemPrincipal } from './camera.js';
import { planetaDe, cimaEm } from './planeta.js';
import { urlDoAsset } from './caminhos.js';

export const ARQUIVO_DE_CEU = /\.(hdr|exr|png|jpe?g|webp)$/i;

// direcao e altura do sol em graus; neblina de 0 a 1
export const CLIMAS = {
	amanhecer: { nome: 'Amanhecer', alto: '#6f8fd6', horizonte: '#ffd3bd', sol: '#ffd0a8', forcaSol: 1.9, ambiente: '#bcc6ee', chao: '#6a5a55', forcaAmbiente: 1.1, direcao: 80, altura: 16, neblina: 0.25 },
	dia: { nome: 'Dia', alto: '#4f9be6', horizonte: '#d3ebfb', sol: '#fff3dd', forcaSol: 2.6, ambiente: '#cfe6ff', chao: '#6f6c58', forcaAmbiente: 1.2, direcao: 35, altura: 55, neblina: 0 },
	entardecer: { nome: 'Entardecer', alto: '#42518f', horizonte: '#ffab6b', sol: '#ffa261', forcaSol: 3.1, ambiente: '#d9a9c4', chao: '#6e5750', forcaAmbiente: 1.5, direcao: -70, altura: 14, neblina: 0.2 },
	noite: { nome: 'Noite', alto: '#040919', horizonte: '#1a2850', sol: '#9db6ff', forcaSol: 0.7, ambiente: '#35487c', chao: '#0c0f18', forcaAmbiente: 0.65, direcao: 130, altura: 42, neblina: 0.15, estrelas: true },
	nublado: { nome: 'Nublado', alto: '#929fb0', horizonte: '#d0d6dd', sol: '#e9edf3', forcaSol: 0.9, ambiente: '#e0e6ee', chao: '#6b6e71', forcaAmbiente: 1.8, direcao: 20, altura: 65, neblina: 0.35 },
	espaco: { nome: 'Espaço', alto: '#05061a', horizonte: '#1c1650', sol: '#fff4e4', forcaSol: 2.8, ambiente: '#93a0ea', chao: '#4a3d68', forcaAmbiente: 1.25, direcao: 40, altura: 52, neblina: 0, estrelas: true, vazio: true },
};

export const completar = (dados) => {
	const clima = CLIMAS[dados.clima] ?? CLIMAS.dia;
	return { clima: 'dia', direcao: clima.direcao, altura: clima.altura, forca: 1, neblina: clima.neblina, sombras: true, ...dados };
};

const gerados = new WeakSet(); // céus criados aqui: ficam fora do arquivo da fase
const proprios = new Map(); // arquivo -> textura já carregada
const carregando = new Map(); // arquivo -> promessa

/** Carrega (uma vez) o céu próprio de um arquivo da pasta assets. */
export function carregarCeu(arquivo) {
	if (!ARQUIVO_DE_CEU.test(arquivo)) return Promise.reject(new Error('Céu precisa ser HDR, EXR, PNG, JPG ou WEBP.'));
	if (!carregando.has(arquivo)) {
		const claro = /\.(hdr|exr)$/i.test(arquivo); // faixa alta de luz (HDRI)
		const leitor = /\.hdr$/i.test(arquivo) ? new HDRLoader() : claro ? new EXRLoader() : new THREE.TextureLoader();
		carregando.set(arquivo, leitor.loadAsync(urlDoAsset(arquivo)).then((textura) => {
			textura.mapping = THREE.EquirectangularReflectionMapping;
			if (!claro) textura.colorSpace = THREE.SRGBColorSpace;
			textura.name = arquivo;
			gerados.add(textura);
			proprios.set(arquivo, textura);
			return textura;
		}, () => {
			carregando.delete(arquivo);
			throw new Error('Não consegui abrir o céu "' + arquivo + '". Confira se o arquivo está no Conteúdo.');
		}));
	}
	return carregando.get(arquivo);
}

export const ceuCarregado = (arquivo) => proprios.get(arquivo);

const ceus = new Map();
function ceu(nome) {
	if (ceus.has(nome)) return ceus.get(nome);
	const c = CLIMAS[nome];
	const tela = document.createElement('canvas');
	// "vazio" é o espaço: sem chão, com estrelas em volta inteira.
	const largura = c.vazio ? 2048 : c.estrelas ? 1024 : 16, alturaDaTela = c.vazio ? 1024 : 512;
	tela.width = largura;
	tela.height = alturaDaTela;
	const g = tela.getContext('2d');
	const d = g.createLinearGradient(0, 0, 0, alturaDaTela);
	d.addColorStop(0, c.alto);
	d.addColorStop(0.5, c.horizonte);
	if (!c.vazio) d.addColorStop(0.62, c.horizonte);
	d.addColorStop(1, c.vazio ? c.alto : c.chao);
	g.fillStyle = d;
	g.fillRect(0, 0, largura, alturaDaTela);
	if (c.estrelas) {
		let s = 911;
		const sorte = () => (s = (s * 16807) % 2147483647) / 2147483647;
		if (c.vazio) {
			// nebulosas bem suaves
			for (const cor of ['120,70,200', '40,110,190', '190,80,150', '60,60,170', '40,130,160', '130,60,170']) {
				const x = 200 + sorte() * 1650, y = 260 + sorte() * 500, r = 150 + sorte() * 220;
				const mancha = g.createRadialGradient(x, y, 0, x, y, r);
				mancha.addColorStop(0, `rgba(${cor},0.26)`);
				mancha.addColorStop(1, `rgba(${cor},0)`);
				g.fillStyle = mancha;
				g.fillRect(x - r, y - r, r * 2, r * 2);
			}
		}
		for (let i = 0; i < (c.vazio ? 2600 : 520); i++) {
			g.fillStyle = `rgba(255,255,255,${0.35 + sorte() * 0.65})`;
			const raio = sorte() < 0.04 ? 1.5 : 0.7;
			// No espaço, a altura segue a esfera para as estrelas não se amontoarem nos polos.
			const x = sorte() * largura, y = c.vazio ? (Math.acos(1 - 2 * sorte()) / Math.PI) * alturaDaTela : sorte() * 235;
			g.beginPath();
			g.arc(x, y, raio, 0, Math.PI * 2);
			g.fill();
		}
	}
	const textura = new THREE.CanvasTexture(tela);
	textura.mapping = THREE.EquirectangularReflectionMapping;
	textura.colorSpace = THREE.SRGBColorSpace;
	textura.name = 'ceu-' + nome;
	gerados.add(textura);
	ceus.set(nome, textura);
	return textura;
}

export function luzesDaCena(cena) {
	const escolher = (tipo, nome) => cena.children.find((o) => o[tipo] && o.name === nome) ?? cena.children.find((o) => o[tipo]);
	return { sol: escolher('isDirectionalLight', 'sol'), ambiente: escolher('isHemisphereLight', 'luz_ceu') };
}

export function posicaoDoSol(direcao, altura, centro = new THREE.Vector3()) {
	const a = THREE.MathUtils.degToRad(direcao), h = THREE.MathUtils.degToRad(altura);
	return new THREE.Vector3(Math.cos(h) * Math.sin(a), Math.sin(h), Math.cos(h) * Math.cos(a)).multiplyScalar(40).add(centro);
}

const originais = new WeakMap();
const protegidas = new WeakSet();

function guardar(cena, sol, ambiente) {
	if (!originais.has(cena)) {
		const antigo = /^ceu-/.test(cena.background?.name ?? ''); // fases salvas antes guardavam o céu no arquivo
		originais.set(cena, { fundo: antigo ? null : cena.background, reflexo: antigo ? null : cena.environment, neblina: cena.fog });
	}
	// Ao abrir uma fase os objetos entram um a um: cada luz é anotada quando aparece, antes de ser mudada.
	const antes = originais.get(cena);
	if (sol) antes.sol ??= { cor: sol.color.clone(), forca: sol.intensity, posicao: sol.position.clone(), sombra: sol.castShadow };
	if (ambiente) antes.ambiente ??= { cor: ambiente.color.clone(), chao: ambiente.groundColor.clone(), forca: ambiente.intensity };
}

function semAjustesDeCeu(cena) {
	cena.backgroundIntensity = 1;
	cena.environmentIntensity = 1;
	cena.backgroundRotation.set(0, 0, 0);
	cena.environmentRotation.set(0, 0, 0);
}

/** Ao salvar ou copiar a cena, entra o fundo que havia antes no lugar do céu gerado. */
function proteger(cena) {
	if (protegidas.has(cena)) return;
	protegidas.add(cena);
	const original = cena.toJSON;
	cena.toJSON = function (meta) {
		if (!gerados.has(this.background)) return original.call(this, meta);
		const { background, environment, backgroundIntensity, environmentIntensity } = this;
		const giro = this.backgroundRotation.y;
		const antes = originais.get(this);
		this.background = antes?.fundo ?? null;
		this.environment = gerados.has(environment) ? null : environment;
		semAjustesDeCeu(this);
		try {
			return original.call(this, meta);
		} finally {
			Object.assign(this, { background, environment, backgroundIntensity, environmentIntensity });
			this.backgroundRotation.y = this.environmentRotation.y = giro;
		}
	};
}

/** Fundo e reflexos: o céu do clima ou, se houver, o arquivo escolhido (que também ilumina a cena). */
function aplicarCeu(cena, dados) {
	const proprio = dados.ceu ? proprios.get(dados.ceu) : undefined;
	proteger(cena);
	semAjustesDeCeu(cena);
	cena.background = proprio ?? ceu(dados.clima);
	cena.environment = proprio ?? null;
	if (!proprio) return;
	cena.backgroundIntensity = dados.forca;
	cena.environmentIntensity = 0.8 * dados.forca;
	cena.backgroundRotation.y = cena.environmentRotation.y = THREE.MathUtils.degToRad(dados.giroCeu ?? 0);
}

/** Chamar quando o editor troca de fase: o "antes" guardado era da fase anterior. */
export function esquecerOriginais(cena) {
	originais.delete(cena);
	semAjustesDeCeu(cena);
}

function sombrear(cena, ligadas) {
	cena.traverse((o) => {
		if (!o.isMesh) return;
		o.castShadow = ligadas;
		o.receiveShadow = ligadas;
	});
}

/** Aplica na cena. Sem dados, devolve o que havia antes nesta sessão. */
export function aplicarIluminacao(cena, entrada = cena.userData.iluminacao) {
	const { sol, ambiente } = luzesDaCena(cena);
	if (!entrada) {
		const antes = originais.get(cena);
		if (!antes) return false;
		cena.background = antes.fundo;
		cena.environment = antes.reflexo;
		cena.fog = antes.neblina;
		semAjustesDeCeu(cena);
		if (sol && antes.sol) { sol.color.copy(antes.sol.cor); sol.intensity = antes.sol.forca; sol.position.copy(antes.sol.posicao); sol.castShadow = antes.sol.sombra; }
		if (ambiente && antes.ambiente) { ambiente.color.copy(antes.ambiente.cor); ambiente.groundColor.copy(antes.ambiente.chao); ambiente.intensity = antes.ambiente.forca; }
		originais.delete(cena);
		return true;
	}
	guardar(cena, sol, ambiente);
	const dados = completar(entrada);
	const clima = CLIMAS[dados.clima] ?? CLIMAS.dia;
	aplicarCeu(cena, dados);
	cena.fog = dados.neblina > 0 ? new THREE.Fog(clima.horizonte, 2 + 55 * (1 - dados.neblina), 30 + 190 * (1 - dados.neblina)) : null;
	if (sol) {
		sol.color.set(clima.sol);
		sol.intensity = clima.forcaSol * dados.forca;
		sol.position.copy(posicaoDoSol(dados.direcao, dados.altura));
		sol.castShadow = dados.sombras;
		const s = sol.shadow;
		Object.assign(s.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 0.5, far: 130 });
		s.camera.updateProjectionMatrix();
		if (s.mapSize.x !== 2048) { s.mapSize.set(2048, 2048); s.map?.dispose(); s.map = null; }
		s.bias = -0.0004;
		s.normalBias = 0.05;
		sol.updateMatrixWorld();
	}
	if (ambiente) {
		ambiente.color.set(clima.ambiente);
		ambiente.groundColor.set(clima.chao);
		ambiente.intensity = clima.forcaAmbiente * (0.4 + 0.6 * dados.forca) * (proprios.has(dados.ceu) ? 0.35 : 1);
	}
	sombrear(cena, dados.sombras);
	return true;
}

/** No jogo, recria o céu e faz as sombras acompanharem o personagem principal. */
export async function criarIluminacao(cena) {
	if (!cena.userData.iluminacao) return null;
	const dados = completar(cena.userData.iluminacao);
	if (dados.ceu) await carregarCeu(dados.ceu).catch((e) => console.error(e.message));
	guardar(cena);
	aplicarCeu(cena, dados);
	const { sol } = luzesDaCena(cena);
	if (sol && dados.sombras) { sol.shadow.camera.far = 130; sol.shadow.camera.updateProjectionMatrix(); }
	const quem = personagemPrincipal(cena);
	const planeta = quem && planetaDe(cena, quem.position);
	if (!sol || !quem || (!dados.sombras && !planeta)) return null;
	// Em volta de um planeta, o sol e a luz do céu giram junto: é sempre dia onde o personagem está.
	const { ambiente } = luzesDaCena(cena);
	const volta = new THREE.Quaternion();
	const cimaAntes = new THREE.Vector3(0, 1, 0);
	return {
		atualizar() {
			if (planeta) {
				const cima = quem.userData.cima ?? cimaEm(planetaDe(cena, quem.position), quem.position);
				volta.premultiply(new THREE.Quaternion().setFromUnitVectors(cimaAntes, cima));
				cimaAntes.copy(cima);
				ambiente?.position.set(0, 10, 0).applyQuaternion(volta);
			}
			sol.position.copy(posicaoDoSol(dados.direcao, dados.altura).applyQuaternion(volta).add(quem.position));
			sol.target.position.copy(quem.position);
			sol.target.updateMatrixWorld();
			ambiente?.updateMatrixWorld();
		},
	};
}
