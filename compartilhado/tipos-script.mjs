// O que um script enxerga (this, scene, camera, renderer, player, jogo, THREE), descrito uma vez só.
// Daqui saem: as definições do autocompletar do editor (Tern) e o arquivo tipos/vibe-engine.d.ts, para o VS Code.
// Mudou o objeto "jogo" ou o que o script recebe? Edite aqui e rode: node verificar.mjs --atualizar-mapa

// Tipos usados abaixo: string, number, boolean, void, any, objeto, nomes do three.js (THREE.Scene), "T|null" e "T[]".
export const JOGO = [
	{ nome: 'irPara', args: [['fase', 'string']], doc: 'Vai para uma fase, pelo id ou pelo nome.' },
	{ nome: 'proxima', args: [], doc: 'Vai para a próxima fase; depois da última, volta à inicial.' },
	{ nome: 'reiniciar', args: [], doc: 'Reinicia a fase atual.' },
	{ nome: 'inicio', args: [], doc: 'Volta à fase inicial e zera os dados.' },
	{ nome: 'abrir', args: [['tela', 'string']], doc: 'Abre uma tela da interface (por exemplo, "pausa").' },
	{ nome: 'fechar', args: [['tela', 'string']], doc: 'Fecha uma tela da interface.' },
	{ nome: 'pausar', args: [['pausar', 'boolean?']], doc: 'Pausa ou continua o jogo. Sem argumento, alterna.' },
	{ nome: 'aoClicar', args: [['nome', 'string'], ['funcao', 'fn()']], doc: 'Chama a função quando o jogador clica no botão ou no objeto 3D com esse nome.' },
	{ nome: 'clicar', args: [['nome', 'string']], retorno: 'boolean', doc: 'Faz o clique, como se fosse o jogador. Devolve false se não achou.' },
	{ nome: 'elemento', args: [['nome', 'string']], retorno: 'HTMLElement|null', doc: 'O elemento HTML de um item da interface, para mexer no CSS.' },
	{ nome: 'interface', args: [], retorno: '{ abertas: string[], pausado: boolean, textos: string[] }', doc: 'Telas abertas e textos mostrados agora.' },
];

export const JOGO_PROPRIEDADES = [
	{ nome: 'navegacao', tipo: '{ calcularRota(grade: string[]): Promise<{ x: number, y: number }[]> }', leitura: true, doc: 'Menor caminho na grade de S até G, evitando #. Sem rota retorna uma lista vazia.' },
	{ nome: 'desempenho', tipo: 'any', leitura: true, doc: 'FPS, ms por quadro, chamadas, triangulos, texturas e geometrias. F8 abre o monitor.' },
	{ nome: 'dados', tipo: 'objeto', doc: 'Sobrevive entre as fases: pontos, chaves, vidas. Textos da interface mostram com {pontos}.' },
	{ nome: 'fase', tipo: 'string', leitura: true, doc: 'Id da fase atual.' },
	{ nome: 'nomeFase', tipo: 'string', leitura: true, doc: 'Nome da fase atual.' },
	{ nome: 'pausado', tipo: 'boolean', leitura: true, doc: 'Se o jogo está pausado.' },
];

// O que o motor guarda dentro de jogo e não é para os scripts: o verificar.mjs ignora estes nomes.
export const JOGO_INTERNO = ['reiniciando', 'telasDispensadas'];

/** Como cada nome global aparece no script. */
export const GLOBAIS = [
	{ nome: 'scene', tipo: 'THREE.Scene', doc: 'A fase. scene.getObjectByName( "nome" ) acha um objeto.' },
	{ nome: 'camera', tipo: 'THREE.PerspectiveCamera', doc: 'A câmera do jogo.' },
	{ nome: 'renderer', tipo: 'THREE.WebGLRenderer', doc: 'O desenhista da cena.' },
	{ nome: 'player', tipo: 'Player', doc: 'O reprodutor do jogo.' },
	{ nome: 'jogo', tipo: 'Jogo', doc: 'Fases, pontos e interface.' },
];

export const EVENTOS = [
	{ nome: 'EventoDeQuadro', campos: [['time', 'number', 'Tempo desde o início do jogo, em milissegundos.'], ['delta', 'number', 'Tempo do quadro, em milissegundos.']], uso: 'update( event )' },
];

// ---------- Tern (autocompletar do editor) ----------

const tern = (tipo) => {
	const t = tipo.replace('?', '');
	if (t === 'objeto') return '?';
	if (t === 'any' || t === 'void') return '?';
	if (t.startsWith('fn')) return t;
	if (t === 'HTMLElement|null') return '?';
	if (t.startsWith('{')) return '?';
	if (t.startsWith('THREE.')) return '+' + t;
	return t;
};

const ternFuncao = (m) => {
	const args = m.args.map(([n, t]) => `${n}${t.endsWith('?') ? '?' : ''}: ${tern(t)}`).join(', ');
	const ret = m.retorno && tern(m.retorno) !== '?' ? ` -> ${tern(m.retorno)}` : '';
	return { '!type': `fn(${args})${ret}`, '!doc': m.doc };
};

/** Definições no formato do Tern. Devem entrar depois das do three.js (elas citam THREE.Scene e outras). */
export function gerarTern() {
	const jogo = { '!doc': 'Fases, pontos e interface do jogo.' };
	for (const m of JOGO) jogo[m.nome] = ternFuncao(m);
	for (const p of JOGO_PROPRIEDADES) jogo[p.nome] = { '!type': tern(p.tipo), '!doc': p.doc };
	jogo.navegacao = { calcularRota: { '!type': 'fn(grade: [string]) -> ?', '!doc': 'Promise de pontos {x,y}. Exemplo: ["S.#", "..G"].' } };
	const player = { '!doc': 'O reprodutor do jogo.', dom: { '!type': '?', '!doc': 'O elemento onde o jogo é desenhado.' }, width: 'number', height: 'number' };
	// O three.js define position, rotation e outros com Object.defineProperties, que a leitura dos comentários dele não enxerga.
	const defs = { '!name': 'vibe-engine', jogo, player, THREE: { Object3D: { prototype: {
		position: { '!type': '+THREE.Vector3', '!doc': 'Posição local, em metros.' },
		quaternion: { '!type': '+THREE.Quaternion', '!doc': 'Rotação local como quaternion.' },
	} } } };
	for (const g of GLOBAIS) if (g.tipo.startsWith('THREE.')) defs[g.nome] = { '!type': tern(g.tipo), '!doc': g.doc };
	return defs;
}

// ---------- TypeScript (.d.ts, para VS Code e outros editores) ----------

const ts = (tipo) => {
	const t = tipo.replace(/\?$/, '');
	if (t === 'objeto') return 'Record<string, any>';
	if (t.startsWith('fn')) return '() => void';
	if (t.startsWith('THREE.')) return t;
	return t;
};

const tsFuncao = (m) => {
	const args = m.args.map(([n, t]) => `${n}${t.endsWith('?') ? '?' : ''}: ${ts(t)}`).join(', ');
	return `\t/** ${m.doc} */\n\t${m.nome}(${args ? " " + args + " " : ""}): ${m.retorno ? ts(m.retorno) : 'void'};`;
};

export function gerarDts() {
	const jogo = [
		...JOGO_PROPRIEDADES.map((p) => `\t/** ${p.doc} */\n\t${p.leitura ? 'readonly ' : ''}${p.nome}: ${ts(p.tipo)};`),
		...JOGO.map(tsFuncao),
	].join('\n');
	const eventos = EVENTOS.map((e) => `/** Argumento de ${e.uso}. */\ninterface ${e.nome} {\n${e.campos.map(([n, t, d]) => `\t/** ${d} */\n\t${n}: ${t};`).join('\n')}\n}`).join('\n\n');
	return `// Gerado por node verificar.mjs --atualizar-mapa a partir de compartilhado/tipos-script.mjs. Não edite à mão.
// Tipos dos scripts da Vibe Engine, para o VS Code e outros editores. Veja docs/SCRIPTS.md ("Autocompletar fora do editor").
// O three.js vem do pacote @types/three: npm install --save-dev @types/three
import type * as THREE_TIPOS from 'three';

// O three.js inteiro, tipos e valores, também como o nome global THREE (como nos scripts).
export * from 'three';
export as namespace THREE;

declare global {
	/** Fases, pontos e interface do jogo. */
	interface Jogo {
${jogo.replace(/^/gm, '\t')}
	}

	/** O reprodutor do jogo. */
	interface Player {
		/** O elemento onde o jogo é desenhado. */
		dom: HTMLElement;
		width: number;
		height: number;
	}

	${eventos.replace(/\n/g, '\n\t')}

${GLOBAIS.filter((g) => g.nome !== 'jogo').map((g) => `\t/** ${g.doc} */\n\tconst ${g.nome}: ${g.tipo.startsWith('THREE.') ? g.tipo.replace('THREE.', 'THREE_TIPOS.') : g.tipo};`).join('\n')}
	/** Fases, pontos e interface. */
	const jogo: Jogo;
}

export {};
`;
}
