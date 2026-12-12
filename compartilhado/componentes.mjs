// REGISTRO ÚNICO DOS COMPONENTES: os dados que ficam salvos nos objetos e na fase (userData.<nome>).
// Formato e regras: docs/SDK.md. Leitura e gravação: compartilhado/sdk.mjs (ler, gravar, validar).
// Sem imports e sem zod: este arquivo também é carregado no navegador.
//
// Campo: { tipo, padrao, doc, ... }
//   numero  min, max, inteiro    texto    sim (booleano)    cor ('#rrggbb')    opcao  opcoes: [...]
//   vetor   { x, y, z }          arquivo (nome nos assets)  ref (nome ou id de objeto)
//   lista   de: <campo>          objeto  campos: { ... }    livre (qualquer JSON; o sistema confere)
// Componente: { nome, em, versao, descricao, sistema, campos, perfis?, perfilPor?, migrar? }
//   Ou lista:  { nome, em, versao, descricao, sistema, tipo: 'lista', de: <campo>, perfis?, perfilPor?, migrar? }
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

export const ACOES_DE_CLIQUE = {
	nenhuma: 'Nada (só script)',
	jogar: 'Jogar / continuar',
	fase: 'Ir para uma fase',
	proxima: 'Próxima fase',
	reiniciar: 'Reiniciar a fase',
	abrir: 'Abrir uma tela',
	fechar: 'Fechar uma tela',
	pausar: 'Pausar / continuar',
	inicio: 'Voltar ao começo do jogo',
	sair: 'Sair do jogo',
};

const TIPOS_DE_PARTICULAS = {
	fogo: { quantidade: 180, cor: '#ff7a1a', tamanho: 0.45 },
	fumaca: { quantidade: 90, cor: '#9aa0aa', tamanho: 0.9 },
	chuva: { quantidade: 900, cor: '#bcd6ff', tamanho: 0.09 },
	neve: { quantidade: 700, cor: '#ffffff', tamanho: 0.12 },
	faisca: { quantidade: 110, cor: '#ffc24a', tamanho: 0.12 },
	magia: { quantidade: 150, cor: '#8a6bff', tamanho: 0.2 },
	poeira: { quantidade: 120, cor: '#d4bd99', tamanho: 0.18 },
	explosao: { quantidade: 160, cor: '#ff8a1e', tamanho: 0.35 },
	confete: { quantidade: 180, cor: '#ff4f8b', tamanho: 0.16 },
};

const EFEITOS_DE_MOVIMENTO = {
	girar: { eixo: 'y', velocidade: 90 },
	flutuar: { distancia: 0.3, velocidade: 2 },
	vaivem: { eixo: 'x', distancia: 4, velocidade: 1 },
	pulsar: { distancia: 0.15, velocidade: 4 },
};

const CAMADAS_DE_TERRENO = ['grama', 'terra', 'pedra', 'areia', 'neve'];

const CLIMAS_DE_ILUMINACAO = {
	amanhecer: { direcao: 80, altura: 9, neblina: 0.25 },
	dia: { direcao: 35, altura: 42, neblina: 0 },
	entardecer: { direcao: -70, altura: 9, neblina: 0.2 },
	noite: { direcao: 130, altura: 42, neblina: 0.15 },
	nublado: { direcao: 20, altura: 55, neblina: 0.35 },
	espaco: { direcao: 40, altura: 52, neblina: 0 },
};

const TIPOS_DE_CAMERA = {
	vista: {},
	fixa: {},
	terceira: { distancia: 6, altura: 2.5 },
	primeira: { distancia: 0, altura: 1.5 },
	cima: { distancia: 4, altura: 14 },
	lateral: { distancia: 14, altura: 2 },
};

const canalDeTextura = {
	tipo: 'objeto',
	campos: {
		arquivo: { tipo: 'arquivo', doc: 'nome nos assets do projeto' },
		repetir: { tipo: 'numero', min: 0.001, padrao: 1, doc: 'vezes que a imagem se repete' },
	},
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
	{
		nome: 'fisica',
		em: 'objeto',
		versao: 1,
		descricao: 'Física e colisão (Rapier) em objetos da raiz da cena',
		sistema: 'ponte/runtime/fisica.js',
		perfilPor: 'tipo',
		perfis: {
			fixo: { forma: 'caixa' },
			dinamico: { forma: 'caixa', massa: 1 },
			personagem: { forma: 'capsula', massa: 20 },
		},
		campos: {
			tipo: { tipo: 'opcao', opcoes: ['fixo', 'dinamico', 'personagem'], padrao: 'fixo' },
			forma: { tipo: 'opcao', opcoes: ['caixa', 'esfera', 'capsula'], padrao: 'caixa' },
			massa: { tipo: 'numero', min: 0.001, doc: 'kg' },
			atrito: { tipo: 'numero', min: 0, padrao: 0.6, doc: '0 escorrega' },
			quique: { tipo: 'numero', min: 0, max: 1, padrao: 0, doc: '0 a 1' },
			gravidade: { tipo: 'numero', padrao: 1, doc: 'multiplicador; 0 flutua' },
			largura: { tipo: 'numero', min: 0.01, doc: 'fator da largura do colisor (ex.: troncos e pedras)' },
			noChao: { tipo: 'sim', doc: 'em jogo: se o personagem está no chão' },
			pular: { tipo: 'numero', doc: 'em jogo: velocidade do pulo a disparar' },
		},
	},
	{
		nome: 'sprite',
		em: 'objeto',
		versao: 1,
		descricao: 'Animação por folha de quadros em um sprite 2D',
		sistema: 'ponte/runtime/sprites.js',
		campos: {
			colunas: { tipo: 'numero', inteiro: true, min: 1, padrao: 1, doc: 'quadros por linha da imagem' },
			linhas: { tipo: 'numero', inteiro: true, min: 1, padrao: 1, doc: 'linhas de quadros' },
			fps: { tipo: 'numero', min: 0, padrao: 8, doc: 'quadros por segundo' },
			animacoes: { tipo: 'livre', padrao: {}, doc: 'mapa nome -> [primeiro quadro, último quadro]' },
			atual: { tipo: 'texto', padrao: '', doc: 'animação que começa tocando' },
			quadro: { tipo: 'numero', inteiro: true, min: 0, doc: 'em jogo: índice do quadro exibido' },
		},
	},
	{
		nome: 'particulas',
		em: 'objeto',
		versao: 1,
		descricao: 'Emissor de partículas em camadas (fogo, chuva, magia...)',
		sistema: 'ponte/runtime/particulas.js',
		perfilPor: 'tipo',
		perfis: TIPOS_DE_PARTICULAS,
		campos: {
			tipo: { tipo: 'opcao', opcoes: Object.keys(TIPOS_DE_PARTICULAS), padrao: 'magia' },
			quantidade: { tipo: 'numero', inteiro: true, min: 1, max: 3000, padrao: TIPOS_DE_PARTICULAS.magia.quantidade, doc: 'partículas do efeito' },
			cor: { tipo: 'cor', padrao: TIPOS_DE_PARTICULAS.magia.cor },
			tamanho: { tipo: 'numero', min: 0.001, padrao: TIPOS_DE_PARTICULAS.magia.tamanho, doc: 'metros por partícula' },
			velocidade: { tipo: 'numero', min: 0.1, max: 3, padrao: 1, doc: 'multiplicador' },
			brilho: { tipo: 'numero', min: 0, max: 3, padrao: 1, doc: 'multiplicador' },
			luz: { tipo: 'sim', padrao: true, doc: 'luz própria de fogo, magia e explosão' },
			textura: { tipo: 'arquivo', doc: 'PNG da pasta assets (folha de quadros)' },
			colunas: { tipo: 'numero', inteiro: true, min: 1, max: 16, padrao: 1, doc: 'quadros por linha da imagem' },
			linhas: { tipo: 'numero', inteiro: true, min: 1, max: 16, padrao: 1, doc: 'linhas de quadros' },
			mistura: { tipo: 'opcao', opcoes: ['normal', 'brilho'] },
			ativo: { tipo: 'sim', padrao: true, doc: 'false pausa' },
			estourar: { tipo: 'sim', doc: 'em jogo: dispara um estouro quando true' },
		},
	},
	{
		nome: 'animacao',
		em: 'objeto',
		versao: 1,
		descricao: 'Troca automática de animações conforme o movimento',
		sistema: 'ponte/runtime/animacoes.js',
		campos: {
			parado: { tipo: 'texto', doc: 'nome da animação' },
			andando: { tipo: 'texto', doc: 'nome da animação' },
			correndo: { tipo: 'texto', doc: 'nome da animação' },
			pulando: { tipo: 'texto', doc: 'nome da animação' },
			tocar: { tipo: 'texto', doc: 'nome da animação a forçar' },
		},
	},
	{
		nome: 'movimento',
		em: 'objeto',
		versao: 1,
		descricao: 'Movimentos prontos sem script (girar, flutuar, vaivem, pulsar)',
		sistema: 'ponte/runtime/movimento.js',
		tipo: 'lista',
		perfilPor: 'tipo',
		perfis: EFEITOS_DE_MOVIMENTO,
		de: {
			tipo: 'objeto',
			campos: {
				tipo: { tipo: 'opcao', opcoes: Object.keys(EFEITOS_DE_MOVIMENTO) },
				eixo: { tipo: 'opcao', opcoes: ['x', 'y', 'z'] },
				velocidade: { tipo: 'numero', doc: 'graus/s em girar; ciclos nos demais' },
				distancia: { tipo: 'numero', doc: 'metros (flutuar, vaivem) ou fração (pulsar)' },
			},
		},
	},
	{
		nome: 'controle',
		em: 'objeto',
		versao: 1,
		descricao: 'Controle pronto por teclado (setas/WASD, Shift e Espaço)',
		sistema: 'ponte/runtime/controle.js',
		campos: {
			velocidade: { tipo: 'numero', min: 0, padrao: 3.5, doc: 'metros por segundo' },
			pulo: { tipo: 'numero', min: 0, padrao: 6, doc: 'velocidade do pulo' },
		},
	},
	{
		nome: 'clique',
		em: 'objeto',
		versao: 1,
		descricao: 'Ação disparada ao clicar em um objeto 3D ou sprite no jogo',
		sistema: 'ponte/runtime/hud.js',
		campos: {
			acao: { tipo: 'opcao', opcoes: Object.keys(ACOES_DE_CLIQUE), padrao: 'nenhuma' },
			alvo: { tipo: 'texto', doc: 'fase ou tela' },
		},
	},
	{
		nome: 'textura',
		em: 'objeto',
		versao: 1,
		descricao: 'Texturas aplicadas à superfície de um objeto (cor, relevo, rugosidade)',
		sistema: 'ponte/acoes/texturas.js',
		campos: {
			cor: canalDeTextura,
			relevo: canalDeTextura,
			rugosidade: canalDeTextura,
		},
	},
	{
		nome: 'vegetacao',
		em: 'objeto',
		versao: 1,
		descricao: 'Grama e flores pintadas no terreno, com vento',
		sistema: 'ponte/runtime/vegetacao.js',
		campos: {
			altura: { tipo: 'numero', min: 0.1, max: 2, padrao: 0.4, doc: 'metros' },
			densidade: { tipo: 'numero', min: 0.1, max: 2.5, padrao: 1, doc: '1 = normal' },
			vento: { tipo: 'numero', min: 0, max: 3, padrao: 1, doc: '0 parada, 1 normal' },
			cor: { tipo: 'cor', padrao: '#a9d65a', doc: 'ponta da folha' },
			corBase: { tipo: 'cor', padrao: '#33601f', doc: 'cor da folha junto ao chão' },
			textura: { tipo: 'arquivo', doc: 'PNG de um tufo nos assets' },
			mapa: { tipo: 'livre', doc: 'grade de 50 cm com a densidade pintada' },
		},
	},
	{
		nome: 'terreno',
		em: 'objeto',
		versao: 1,
		descricao: 'Texturas PBR em camadas do terreno e do planeta',
		sistema: 'ponte/runtime/camadas.js',
		campos: {
			escala: { tipo: 'numero', min: 0.01, padrao: 4, doc: 'tamanho da textura em metros' },
			imagens: {
				tipo: 'objeto',
				campos: Object.fromEntries(CAMADAS_DE_TERRENO.map((c) => [c, { tipo: 'arquivo', doc: `imagem própria da camada ${c}` }])),
			},
			lisas: { tipo: 'sim', padrao: false, doc: 'true usa cores lisas em vez de fotos PBR' },
		},
	},
	{
		nome: 'iluminacao',
		em: 'cena',
		versao: 1,
		descricao: 'Clima da fase: céu, sol, sombras, neblina e céu próprio 360°',
		sistema: 'ponte/runtime/iluminacao.js',
		perfilPor: 'clima',
		perfis: CLIMAS_DE_ILUMINACAO,
		campos: {
			clima: { tipo: 'opcao', opcoes: Object.keys(CLIMAS_DE_ILUMINACAO), padrao: 'dia' },
			direcao: { tipo: 'numero', min: -180, max: 180, padrao: CLIMAS_DE_ILUMINACAO.dia.direcao, doc: 'direção do sol em graus; 0 = +z' },
			altura: { tipo: 'numero', min: 0, max: 90, padrao: CLIMAS_DE_ILUMINACAO.dia.altura, doc: 'altura do sol em graus' },
			forca: { tipo: 'numero', min: 0.2, max: 2, padrao: 1, doc: 'intensidade da luz; 1 = normal' },
			neblina: { tipo: 'numero', min: 0, max: 1, padrao: CLIMAS_DE_ILUMINACAO.dia.neblina, doc: '0 nenhuma, 1 densa' },
			sombras: { tipo: 'sim', padrao: true },
			ceu: { tipo: 'arquivo', doc: 'panorama 360° 2:1 ou HDRI nos assets' },
			giroCeu: { tipo: 'numero', min: -180, max: 180, doc: 'graus' },
		},
	},
	{
		nome: 'visual',
		em: 'cena',
		versao: 1,
		descricao: 'Efeitos visuais da fase: bloom, oclusão, desfoque e tom de cinema',
		sistema: 'ponte/runtime/visual.js',
		campos: {
			bloom: { tipo: 'numero', min: 0, max: 2, padrao: 0, doc: 'brilho em volta do que é claro; 0 desliga' },
			oclusao: { tipo: 'numero', min: 0, max: 1, padrao: 0, doc: 'sombra nos cantos; 0 desliga' },
			desfoque: { tipo: 'numero', min: 0, max: 1, padrao: 0, doc: 'fundo fora de foco; 0 desliga' },
			cinema: { tipo: 'numero', min: 0, max: 1, padrao: 0, doc: 'cor de filme (ACES); 0 desliga' },
			foco: { tipo: 'numero', min: 0, max: 200, padrao: 0, doc: 'distância nítida em metros; 0 = no personagem' },
		},
	},
	{
		nome: 'camera',
		em: 'cena',
		versao: 1,
		descricao: 'Câmera do jogo na fase: vista do editor, fixa ou seguindo um objeto',
		sistema: 'ponte/runtime/camera.js',
		perfilPor: 'tipo',
		perfis: TIPOS_DE_CAMERA,
		campos: {
			tipo: { tipo: 'opcao', opcoes: Object.keys(TIPOS_DE_CAMERA), padrao: 'vista' },
			alvo: { tipo: 'ref', doc: 'id do objeto seguido; omitido segue o personagem principal' },
			distancia: { tipo: 'numero', doc: 'metros até o alvo' },
			altura: { tipo: 'numero', doc: 'metros acima do alvo' },
			suavidade: { tipo: 'numero', min: 0.01, padrao: 8, doc: 'maior = segue mais rápido' },
			vista: { tipo: 'livre', doc: 'câmera fixa: { posicao, rotacao, zoom }' },
		},
	},
];

/** Componente pelo nome, ou undefined. */
export const componente = (nome) => COMPONENTES.find((c) => c.nome === nome);
