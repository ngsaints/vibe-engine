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
import { criarCeuAtmosferico } from './ceu.js';
import { criarCeuEstrelado, prepararCeuEstrelado } from './ceu-estrelado.js';
import { ehCelular } from './qualidade.js';
import { componente } from '../../compartilhado/componentes.mjs';
import { padroes } from '../../compartilhado/sdk.mjs';

export const ARQUIVO_DE_CEU = /\.(hdr|exr|png|jpe?g|webp)$/i;

const PERFIS = componente('iluminacao').perfis;

// direcao e altura do sol em graus; neblina de 0 a 1; atmosfera = céu calculado (ceu.js) em vez de degradê
// As chaves devem bater com compartilhado/componentes.mjs (conferido pelo verificar.mjs).
export const CLIMAS = {
	amanhecer: { nome: 'Amanhecer', alto: '#6f8fd6', horizonte: '#ffd3bd', sol: '#ffd0a8', forcaSol: 1.9, ambiente: '#bcc6ee', chao: '#6a5a55', forcaAmbiente: 1.1, ...PERFIS.amanhecer, atmosfera: { nuvens: 0.4, poeira: 1.3, exposicao: 1.35 } },
	dia: { nome: 'Dia', alto: '#4f9be6', horizonte: '#d3ebfb', sol: '#fff3dd', forcaSol: 2.6, ambiente: '#cfe6ff', chao: '#6f6c58', forcaAmbiente: 1.2, ...PERFIS.dia, atmosfera: { nuvens: 0.34, poeira: 0.55, exposicao: 1.3 } },
	entardecer: { nome: 'Entardecer', alto: '#42518f', horizonte: '#ffab6b', sol: '#ffa261', forcaSol: 3.1, ambiente: '#d9a9c4', chao: '#6e5750', forcaAmbiente: 1.5, ...PERFIS.entardecer, atmosfera: { nuvens: 0.45, poeira: 1.7, exposicao: 1.4 } },
	noite: { nome: 'Noite', alto: '#040919', horizonte: '#1a2850', sol: '#9db6ff', forcaSol: 0.7, ambiente: '#35487c', chao: '#0c0f18', forcaAmbiente: 0.65, ...PERFIS.noite, estrelas: true },
	nublado: { nome: 'Nublado', alto: '#929fb0', horizonte: '#d0d6dd', sol: '#e9edf3', forcaSol: 0.9, ambiente: '#e0e6ee', chao: '#6b6e71', forcaAmbiente: 1.8, ...PERFIS.nublado, atmosfera: { nuvens: 0.95, cinza: 0.85, poeira: 1.5, exposicao: 1.2 } },
	espaco: { nome: 'Espaço', alto: '#02030a', horizonte: '#0b0f24', sol: '#fff6ea', forcaSol: 3.1, ambiente: '#8494c4', chao: '#2a2836', forcaAmbiente: 1.0, ...PERFIS.espaco, estrelas: true, vazio: true },
};

export const completar = (dados = {}) => ({ ...padroes('iluminacao', dados), ...dados });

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
function ceu({ clima: nome, direcao, altura }) {
	const c = CLIMAS[nome];
	const chave = c.atmosfera ? `${nome}:${direcao}:${altura}` : nome;
	if (ceus.has(chave)) return ceus.get(chave);
	if (c.atmosfera) {
		const textura = criarCeuAtmosferico({ ...c.atmosfera, chao: c.chao, sol: posicaoDoSol(direcao, Math.max(altura, 1)).normalize() });
		textura.name = 'ceu-' + nome;
		gerados.add(textura);
		// cada céu ocupa memória da placa de vídeo: guarda só os últimos
		if (ceus.size > 3) { const [velha, antiga] = ceus.entries().next().value; ceus.delete(velha); antiga.dispose(); }
		ceus.set(chave, textura);
		return textura;
	}
	return guardarEstrelado(nome, criarCeuEstrelado(c));
}

function guardarEstrelado(nome, textura) {
	textura.name = 'ceu-' + nome;
	gerados.add(textura);
	ceus.set(nome, textura);
	return textura;
}

/** No jogo, o céu estrelado é pintado num Worker antes de aplicarCeu precisar dele. */
async function prepararCeu(dados) {
	const c = CLIMAS[dados.clima];
	if (!c || c.atmosfera || ceus.has(dados.clima) || proprios.has(dados.ceu)) return;
	const textura = await prepararCeuEstrelado(c);
	if (ceus.has(dados.clima)) textura.dispose(); // outra chamada chegou antes
	else guardarEstrelado(dados.clima, textura);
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
	cena.background = proprio ?? ceu(dados);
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

function ajustarMapaDeSombra(sol) {
	const s = sol.shadow;
	const lado = ehCelular() ? 1024 : 2048;
	if (s.mapSize.x !== lado) { s.mapSize.set(lado, lado); s.map?.dispose(); s.map = null; }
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
	cena.fog = dados.neblina > 0 ? new THREE.Fog(cena.background?.userData?.horizonte ?? clima.horizonte, 2 + 55 * (1 - dados.neblina), 30 + 190 * (1 - dados.neblina)) : null;
	if (sol) {
		sol.color.set(clima.sol);
		sol.intensity = clima.forcaSol * dados.forca;
		sol.position.copy(posicaoDoSol(dados.direcao, dados.altura));
		sol.castShadow = dados.sombras;
		const s = sol.shadow;
		Object.assign(s.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 0.5, far: 130 });
		s.camera.updateProjectionMatrix();
		ajustarMapaDeSombra(sol);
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
	await prepararCeu(dados);
	guardar(cena);
	aplicarCeu(cena, dados);
	const { sol } = luzesDaCena(cena);
	if (sol && dados.sombras) {
		sol.shadow.camera.far = 130;
		sol.shadow.camera.updateProjectionMatrix();
		ajustarMapaDeSombra(sol);
	}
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
