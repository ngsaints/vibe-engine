// REGISTRO ÚNICO DAS AÇÕES. O MCP, a linha de comando, o servidor e o MAPA.md partem daqui.
// Para criar uma ação: 1) declare aqui  2) implemente no arquivo indicado  3) rode: node verificar.mjs --atualizar-mapa
//
// onde:    'editor'   -> implementada em ponte/acoes/<grupo>.js (precisa do editor aberto)
//          'servidor' -> implementada em servidor/ia.mjs
//          'cliente'  -> implementada em lib/cliente.mjs
// leitura: true quando não altera o projeto (não entra no histórico da IA)
// params:  recebe o zod. Este arquivo não importa nada porque também é carregado no navegador.

const eixos = (z) => z.object({ x: z.number().optional(), y: z.number().optional(), z: z.number().optional() });
const objeto = (z) => z.string().describe('id (uuid) ou nome único do objeto');
const fase = (z) => z.string().describe('id ou nome da fase');
const animacoes = (z) => z.record(z.string(), z.array(z.number().int().min(0))).describe('nome -> [primeiro quadro, último quadro]');
const camposDeSprite = (z) => ({
	colunas: z.number().int().min(1).max(64).optional(),
	linhas: z.number().int().min(1).max(64).optional(),
	fps: z.number().min(0).max(60).optional(),
	animacoes: animacoes(z).optional(),
	atual: z.string().optional().describe('animação que começa tocando'),
});

export const ACOES = [
	// geral
	{ nome: 'situacao', grupo: 'geral', onde: 'cliente', leitura: true, descricao: 'Endereço do editor, pasta do projeto, se há editor aberto e se a ligação com a IA está ligada. Inicia o servidor se preciso.' },
	{ nome: 'historico', grupo: 'geral', onde: 'servidor', leitura: true, descricao: 'Últimas mudanças feitas pela IA ou pela linha de comando.' },

	// projeto (um jogo cada; as demais ações valem para o projeto aberto)
	{ nome: 'listar_projetos', grupo: 'projeto', onde: 'servidor', leitura: true, descricao: 'Projetos (jogos) do usuário, com nome, número de fases e qual está aberto. Cada projeto tem fases, scripts e assets próprios.' },
	{ nome: 'criar_projeto', grupo: 'projeto', onde: 'editor', descricao: 'Cria um jogo novo, em pasta própria, e abre no editor. Não altera os outros. Para um nível do jogo aberto use criar_fase.', params: (z) => ({ nome: z.string(), base: z.enum(['basica', '2d', 'planeta', 'vazia']).optional(), copiarArquivos: z.boolean().optional().describe('leva os assets do projeto aberto') }) },
	{ nome: 'abrir_projeto', grupo: 'projeto', onde: 'servidor', descricao: 'Salva e abre outro projeto no editor.', params: (z) => ({ projeto: z.string().describe('id ou nome') }) },
	{ nome: 'exportar_projeto', grupo: 'projeto', onde: 'servidor', leitura: true, descricao: 'Empacota o projeto aberto inteiro (fases, scripts e assets) num arquivo único na pasta exportados dele e devolve o caminho.', params: (z) => ({ nome: z.string().optional().describe('nome gravado no pacote') }) },
	{ nome: 'importar_projeto', grupo: 'projeto', onde: 'servidor', descricao: 'Cria um projeto novo a partir de um pacote exportado e abre. Os scripts dele rodam no editor: só de fonte confiável e a pedido do usuário.', params: (z) => ({ arquivo: z.string().describe('caminho do pacote') }) },

	{ nome: 'publicar', grupo: 'projeto', onde: 'servidor', leitura: true, descricao: 'Gera o jogo do projeto aberto para quem vai jogar: web (pasta e ZIP, para itch.io) ou windows (um .exe). Devolve o caminho.', params: (z) => ({ plataforma: z.enum(['web', 'windows']) }) },

	// fases
	{ nome: 'listar_fases', grupo: 'fases', onde: 'servidor', leitura: true, descricao: 'Fases do jogo na ordem, com pasta, a inicial e a aberta no editor. Cada fase tem cena e scripts próprios; as outras ações valem para a fase aberta.' },
	{ nome: 'criar_fase', grupo: 'fases', onde: 'editor', descricao: 'Cria uma fase e abre. Sem copiarDe usa base: basica (chão e luzes), 2d (plataforma jogável), planeta (bola jogável com enfeites, itens e céu espacial) ou vazia.', params: (z) => ({ nome: z.string(), pasta: z.string().optional().describe('mundo ou capítulo'), copiarDe: z.string().optional().describe('id ou nome da fase a duplicar'), base: z.enum(['basica', '2d', 'planeta', 'vazia']).optional(), abrir: z.boolean().optional() }) },
	{ nome: 'configurar_fase', grupo: 'fases', onde: 'editor', descricao: 'Modo 2D ou 3D e gravidade (Terra = 9.81) da fase aberta.', params: (z) => ({ modo: z.enum(['2d', '3d']).optional(), gravidade: z.number().min(0).max(100).optional() }) },
	{ nome: 'abrir_fase', grupo: 'fases', onde: 'editor', descricao: 'Salva a fase atual e abre outra no editor.', params: (z) => ({ fase: fase(z) }) },
	{ nome: 'organizar_fase', grupo: 'fases', onde: 'editor', descricao: 'Renomeia, muda de pasta ou de posição, ou define a fase inicial. Em scripts: jogo.irPara(fase), jogo.proxima(), jogo.reiniciar(), jogo.dados.', params: (z) => ({ fase: fase(z), nome: z.string().optional(), pasta: z.string().optional(), antesDe: z.string().optional(), inicial: z.boolean().optional() }) },
	{ nome: 'remover_fase', grupo: 'fases', onde: 'editor', descricao: 'Tira uma fase do jogo; uma cópia fica nos backups.', params: (z) => ({ fase: fase(z), confirmar: z.literal(true) }) },

	// cena
	{ nome: 'ver_cena', grupo: 'cena', onde: 'editor', leitura: true, descricao: 'Lista os objetos da cena: posição, rotação, escala, scripts, animações, física e sprite. Leia antes de alterar.' },
	{ nome: 'ver_tela', grupo: 'cena', onde: 'editor', leitura: true, descricao: 'Captura a cena vista pela câmera do editor.', params: (z) => ({ largura: z.number().int().max(1920).optional(), altura: z.number().int().max(1080).optional() }) },
	{ nome: 'adicionar_objeto', grupo: 'cena', onde: 'editor', descricao: 'Adiciona forma, luz ou grupo.', params: (z) => ({ tipo: z.enum(['cubo', 'esfera', 'plano', 'cilindro', 'luz_direcional', 'luz_ambiente', 'luz_ponto', 'grupo']), nome: z.string().optional(), posicao: eixos(z).optional(), escala: eixos(z).optional(), cor: z.string().optional() }) },
	{ nome: 'alterar_objeto', grupo: 'cena', onde: 'editor', descricao: 'Altera só os campos informados; o restante fica como o usuário deixou.', params: (z) => ({ objeto: objeto(z), posicao: eixos(z).optional(), rotacaoGraus: eixos(z).optional(), escala: eixos(z).optional(), nome: z.string().optional(), visivel: z.boolean().optional(), cor: z.string().optional(), noPlaneta: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number(), altura: z.number().optional() }).optional().describe('põe em pé sobre o planeta; latitude 90 = alto') }) },
	{ nome: 'duplicar_objeto', grupo: 'cena', onde: 'editor', descricao: 'Duplica um objeto com seus scripts.', params: (z) => ({ objeto: objeto(z), nome: z.string().optional(), posicao: eixos(z).optional() }) },
	{ nome: 'remover_objeto', grupo: 'cena', onde: 'editor', descricao: 'Remove um objeto da cena (dá para desfazer).', params: (z) => ({ objeto: objeto(z) }) },
	{ nome: 'desfazer', grupo: 'cena', onde: 'editor', descricao: 'Desfaz a última mudança, somente se ela foi feita pela IA.' },

	// scripts
	{ nome: 'ler_script', grupo: 'scripts', onde: 'editor', leitura: true, descricao: 'Lê os scripts de um objeto, com a versão de cada um.', params: (z) => ({ objeto: objeto(z) }) },
	{ nome: 'salvar_script', grupo: 'scripts', onde: 'editor', descricao: 'Cria ou substitui um script. Para substituir, envie a versao obtida em ler_script. Formato: funções init, update(event), keydown(event), keyup(event); "this" é o objeto; event.delta em milissegundos. Física: this.userData.fisica.noChao e this.userData.fisica.pular = velocidade. Sprite: this.userData.sprite.atual = "nome".', params: (z) => ({ objeto: objeto(z), nome: z.string(), codigo: z.string().optional(), modelo: z.enum(['vazio', 'girar', 'coletavel', 'porta', 'inimigo', 'tecla']).optional().describe('comportamento pronto, no lugar de codigo'), versao: z.string().optional() }) },
	{ nome: 'remover_script', grupo: 'scripts', onde: 'editor', descricao: 'Remove um script de um objeto.', params: (z) => ({ objeto: objeto(z), nome: z.string() }) },

	// jogo
	{ nome: 'testar_jogo', grupo: 'jogo', onde: 'editor', leitura: true, descricao: 'Roda o jogo numa cópia segurando teclas (ArrowUp, KeyW, Space...) e informa posições antes e depois, erros e uma imagem. Não altera a cena.', params: (z) => ({ teclas: z.array(z.string()).optional(), segundos: z.number().max(20).optional() }) },
	{ nome: 'ler_console', grupo: 'jogo', onde: 'editor', leitura: true, descricao: 'Últimas mensagens e erros do console do editor.' },

	// assets
	{ nome: 'listar_assets', grupo: 'assets', onde: 'servidor', leitura: true, descricao: 'Lista os arquivos (assets) do projeto aberto.' },
	{ nome: 'importar_asset', grupo: 'assets', onde: 'editor', descricao: 'Coloca na cena um modelo (GLB/GLTF) ou uma imagem (como sprite) dos assets do projeto.', params: (z) => ({ arquivo: z.string(), nome: z.string().optional(), posicao: eixos(z).optional() }) },

	// sprites
	{ nome: 'criar_sprite', grupo: 'sprites', onde: 'editor', descricao: 'Cria um sprite 2D a partir de uma imagem; com colunas/linhas vira folha de animação.', params: (z) => ({ arquivo: z.string(), nome: z.string().optional(), posicao: eixos(z).optional(), altura: z.number().positive().optional(), pixelArt: z.boolean().optional(), ...camposDeSprite(z) }) },
	{ nome: 'configurar_sprite', grupo: 'sprites', onde: 'editor', descricao: 'Altera quadros, velocidade e animações de um sprite.', params: (z) => ({ objeto: objeto(z), ...camposDeSprite(z) }) },

	// fisica
	{ nome: 'configurar_fisica', grupo: 'fisica', onde: 'editor', descricao: 'Define a física de um objeto da raiz da cena: fixo (chão, parede), dinamico (cai e é empurrado), personagem (movido por script, com colisão e gravidade) ou nenhuma.', params: (z) => ({ objeto: objeto(z), tipo: z.enum(['nenhuma', 'fixo', 'dinamico', 'personagem']), forma: z.enum(['caixa', 'esfera', 'capsula']).optional(), massa: z.number().positive().optional(), atrito: z.number().min(0).optional(), quique: z.number().min(0).max(1).optional(), gravidade: z.number().optional().describe('multiplicador; 0 flutua'), controle: z.boolean().optional().describe('personagem controlado por setas/WASD, Shift e Espaço, sem script'), velocidade: z.number().optional(), pulo: z.number().optional() }) },

	// camera
	{ nome: 'configurar_camera', grupo: 'camera', onde: 'editor', descricao: 'Câmera do jogo na fase aberta: vista (usa a do editor), fixa (salva a vista atual) ou seguindo um objeto em terceira, primeira, cima ou lateral.', params: (z) => ({ tipo: z.enum(['vista', 'fixa', 'terceira', 'primeira', 'cima', 'lateral']).optional(), principal: z.string().optional().describe('define o personagem principal da fase'), objeto: z.string().optional().describe('seguir outro objeto; padrão: o principal'), distancia: z.number().optional(), altura: z.number().optional(), suavidade: z.number().positive().optional() }) },

	// iluminacao
	{ nome: 'configurar_iluminacao', grupo: 'iluminacao', onde: 'editor', descricao: 'Visual da fase aberta: clima (céu, sol, sombras, neblina) e efeitos (bloom, oclusão de ambiente, profundidade de campo). Sol em graus.', params: (z) => ({ clima: z.enum(['amanhecer', 'dia', 'entardecer', 'noite', 'nublado', 'espaco', 'nenhuma']).optional(), direcao: z.number().min(-180).max(180).optional(), altura: z.number().min(3).max(89).optional(), forca: z.number().min(0.2).max(2).optional(), neblina: z.number().min(0).max(1).optional(), sombras: z.boolean().optional(), ceu: z.string().optional().describe('imagem 360° da pasta assets (HDR, EXR ou PNG/JPG 2:1); texto vazio volta ao céu do clima'), giroCeu: z.number().min(-180).max(180).optional(), bloom: z.number().min(0).max(2).optional().describe('brilho em volta do que é claro; 0 desliga'), oclusao: z.number().min(0).max(1).optional().describe('sombra nos cantos; 0 desliga'), desfoque: z.number().min(0).max(1).optional().describe('fundo fora de foco; 0 desliga'), foco: z.number().min(0).max(200).optional().describe('distância nítida em metros; 0 = no personagem') }) },

	// terreno
	{ nome: 'criar_terreno', grupo: 'terreno', onde: 'editor', descricao: 'Cria terreno com relevo pronto e colisão. O centro fica plano para o personagem.', params: (z) => ({ nome: z.string().optional(), largura: z.number().min(10).max(120).optional(), profundidade: z.number().min(10).max(120).optional(), relevo: z.enum(['plano', 'colinas', 'montanhas', 'ilha']).optional(), altura: z.number().optional(), semente: z.number().int().optional(), posicao: eixos(z).optional() }) },
	{ nome: 'esculpir_terreno', grupo: 'terreno', onde: 'editor', descricao: 'Aplica várias pinceladas de uma vez (um único desfazer). Terreno: x e z da cena. Planeta: latitude e longitude (ou x, y, z), sem furar/tapar.', params: (z) => ({ objeto: objeto(z), operacoes: z.array(z.object({ acao: z.enum(['subir', 'descer', 'suavizar', 'aplanar', 'pintar', 'furar', 'tapar']).describe('furar abre buraco (para encaixar caverna ou túnel)'), x: z.number().optional(), y: z.number().optional(), z: z.number().optional(), latitude: z.number().optional(), longitude: z.number().optional(), raio: z.number().positive().optional(), intensidade: z.number().optional().describe('metros em subir/descer; 0 a 1 em suavizar/aplanar'), altura: z.number().optional().describe('alvo de aplanar'), material: z.enum(['automatico', 'grama', 'terra', 'pedra', 'areia', 'neve']).optional() })).min(1).max(200) }) },
	{ nome: 'configurar_terreno', grupo: 'terreno', onde: 'editor', descricao: 'Texturas do terreno por camada (grama, terra, pedra, areia, neve): troca a imagem de uma camada, o tamanho da repetição em metros ou volta para cores lisas. Para pintar use esculpir_terreno com acao pintar.', params: (z) => ({ objeto: objeto(z), detalhar: z.boolean().optional().describe('dobra o detalhe da malha'), raio: z.number().min(4).max(60).optional().describe('novo raio, só planeta'), camada: z.enum(['grama', 'terra', 'pedra', 'areia', 'neve']).optional(), arquivo: z.string().optional().describe('vazio volta à padrão'), escala: z.number().positive().optional(), texturas: z.boolean().optional() }) },
	{ nome: 'ampliar_terreno', grupo: 'terreno', onde: 'editor', descricao: 'Aumenta um lado do terreno (norte = z negativo, leste = x positivo).', params: (z) => ({ objeto: objeto(z), lado: z.enum(['norte', 'sul', 'leste', 'oeste']), metros: z.number().positive() }) },

	{ nome: 'criar_planeta', grupo: 'terreno', onde: 'editor', descricao: 'Cria um planeta (bola com relevo) em que se anda em volta: com ele na cena, gravidade, controle pronto e câmera giram para o centro. Para um jogo pronto use criar_fase com base planeta.', params: (z) => ({ nome: z.string().optional(), raio: z.number().min(4).max(60).optional(), relevo: z.enum(['liso', 'colinas', 'montanhas', 'crateras']).optional(), altura: z.number().optional(), semente: z.number().int().optional(), posicao: eixos(z).optional() }) },

	// texturas
	{ nome: 'aplicar_textura', grupo: 'texturas', onde: 'editor', descricao: 'Aplica uma imagem da pasta assets na superfície de um objeto ou terreno, muda a repetição ou remove.', params: (z) => ({ objeto: objeto(z), arquivo: z.string().optional(), uso: z.enum(['cor', 'relevo', 'rugosidade']).optional(), repetir: z.number().positive().optional(), remover: z.boolean().optional() }) },

	// efeitos
	{ nome: 'configurar_animacao', grupo: 'efeitos', onde: 'editor', descricao: 'Define qual animação o modelo usa parado, andando, correndo e pulando (troca sozinho). tocar força uma. Texto vazio remove.', params: (z) => ({ objeto: objeto(z), parado: z.string().optional(), andando: z.string().optional(), correndo: z.string().optional(), pulando: z.string().optional(), tocar: z.string().optional() }) },
	{ nome: 'adicionar_animacoes', grupo: 'efeitos', onde: 'editor', descricao: 'Junta a um personagem as animações de um FBX/GLB da pasta assets (Mixamo, mesmo esqueleto). noLugar (padrão) remove o deslocamento.', params: (z) => ({ objeto: objeto(z), arquivo: z.string(), nome: z.string().optional(), noLugar: z.boolean().optional() }) },
	{ nome: 'configurar_movimento', grupo: 'efeitos', onde: 'editor', descricao: 'Animação pronta sem script (2D ou 3D). Substitui a lista; vazia remove.', params: (z) => ({ objeto: objeto(z), efeitos: z.array(z.object({ tipo: z.enum(['girar', 'flutuar', 'vaivem', 'pulsar']), eixo: z.enum(['x', 'y', 'z']).optional(), velocidade: z.number().optional(), distancia: z.number().optional() })).max(6) }) },
	{ nome: 'criar_particulas', grupo: 'efeitos', onde: 'editor', descricao: 'Cria um efeito de partículas em camadas ou, com objeto, liga/ajusta partículas nele. textura: imagem própria dos assets (folha de quadros).', params: (z) => ({ tipo: z.enum(['fogo', 'fumaca', 'chuva', 'neve', 'faisca', 'magia', 'poeira', 'explosao', 'confete']).optional(), objeto: z.string().optional(), nome: z.string().optional(), posicao: eixos(z).optional(), quantidade: z.number().int().min(1).max(3000).optional(), cor: z.string().optional(), tamanho: z.number().positive().optional(), velocidade: z.number().min(0.1).max(3).optional(), brilho: z.number().min(0).max(3).optional(), luz: z.boolean().optional().describe('luz própria de fogo, magia e explosão'), textura: z.string().optional().describe('PNG da pasta assets; texto vazio volta ao desenho pronto'), colunas: z.number().int().min(1).max(16).optional(), linhas: z.number().int().min(1).max(16).optional(), mistura: z.enum(['normal', 'brilho']).optional(), ativo: z.boolean().optional() }) },
];
