// REGISTRO ÚNICO DOS COMPONENTES: os dados que ficam salvos nos objetos e na fase (userData.<nome>).
// Formato e regras: docs/SDK.md. Leitura e gravação: compartilhado/sdk.mjs (ler, gravar, validar).
// Sem imports e sem zod: este arquivo também é carregado no navegador.
//
// Campo: { tipo, padrao, doc, ... }
//   numero  min, max, inteiro    texto    sim (booleano)    cor ('#rrggbb')    opcao  opcoes: [...]
//   vetor   { x, y, z }          arquivo (nome nos assets)  ref (nome ou id de objeto)
//   lista   de: <campo>          objeto  campos: { ... }    livre (qualquer JSON; o sistema confere)
// Componente: { nome, em, versao, descricao, sistema, campos, perfis?, perfilPor?, migrar? }
//   perfis/perfilPor: conjuntos de padrões escolhidos por um campo (ex.: o estilo da água muda as cores padrão).
//   migrar: { 2: (dados) => dados } leva da versão anterior para esta. Sem "v" salvo, o dado está na versão 1.

/** Versão do SDK (SemVer), separada da do editor. Componente ou campo novo: MENOR. Mudança que quebra: MAIOR. */
export const SDK_VERSAO = '1.0.0';

const ESTILOS_DE_AGUA = {
	lago: { cor: '#4fb7b0', corFunda: '#0d4a6e', ondas: 0.25, velocidade: 1, espuma: 0.5, clareza: 1.6 },
	mar: { cor: '#2f93b8', corFunda: '#082f57', ondas: 0.8, velocidade: 1.1, espuma: 0.8, clareza: 2.2 },
	tropical: { cor: '#5ee6cf', corFunda: '#0a6f93', ondas: 0.35, velocidade: 0.9, espuma: 0.6, clareza: 3.5 },
	pantano: { cor: '#7d8f4a', corFunda: '#22301a', ondas: 0.08, velocidade: 0.5, espuma: 0.15, clareza: 0.6 },
};

export const COMPONENTES = [
	{
		nome: 'agua',
		em: 'objeto',
		versao: 1,
		descricao: 'Água com ondas, reflexo, refração e espuma; a altura é a posição Y do objeto',
		sistema: 'ponte/runtime/agua.js',
		perfilPor: 'estilo',
		perfis: ESTILOS_DE_AGUA,
		campos: {
			estilo: { tipo: 'opcao', opcoes: Object.keys(ESTILOS_DE_AGUA), padrao: 'lago' },
			largura: { tipo: 'numero', min: 0.1, padrao: 20, doc: 'metros' },
			profundidade: { tipo: 'numero', min: 0.1, padrao: 20, doc: 'metros, no eixo z' },
			cor: { tipo: 'cor', padrao: ESTILOS_DE_AGUA.lago.cor },
			corFunda: { tipo: 'cor', padrao: ESTILOS_DE_AGUA.lago.corFunda, doc: 'cor no fundo' },
			ondas: { tipo: 'numero', min: 0, max: 2, padrao: ESTILOS_DE_AGUA.lago.ondas, doc: '0 lisa, 2 mar agitado' },
			velocidade: { tipo: 'numero', min: 0, max: 5, padrao: 1, doc: 'das ondas; 1 = normal' },
			espuma: { tipo: 'numero', min: 0, max: 1, padrao: ESTILOS_DE_AGUA.lago.espuma, doc: '0 a 1' },
			clareza: { tipo: 'numero', min: 0, max: 10, padrao: ESTILOS_DE_AGUA.lago.clareza, doc: 'metros que se enxerga embaixo' },
			qualidade: { tipo: 'opcao', opcoes: ['alta', 'leve'], padrao: 'alta' },
			// Usados pela água pintada, pela de lado no 2D e pelo oceano do planeta.
			emPe: { tipo: 'sim', doc: 'água de lado, no modo 2D' },
			nivel: { tipo: 'numero', doc: 'oceano do planeta: metros em relação ao raio' },
			semMar: { tipo: 'sim', doc: 'planeta só com poças, sem oceano' },
			pocas: { tipo: 'livre', doc: 'poças pintadas no planeta' },
			pintada: { tipo: 'livre', doc: 'máscara do pincel de água' },
		},
	},
];

/** Componente pelo nome, ou undefined. */
export const componente = (nome) => COMPONENTES.find((c) => c.nome === nome);
