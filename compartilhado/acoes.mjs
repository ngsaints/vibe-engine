// REGISTRO ÚNICO DAS AÇÕES. O MCP, a linha de comando, o servidor e o MAPA.md partem daqui.
// Para criar uma ação: 1) declare aqui  2) implemente no arquivo indicado  3) rode: node verificar.mjs --atualizar-mapa
//
// onde:    'editor'   -> implementada em ponte/acoes/<grupo>.js (precisa do editor aberto)
//          'servidor' -> implementada em servidor/ia.mjs
//          'cliente'  -> implementada em lib/cliente.mjs
// leitura: true quando não altera o projeto (não entra no histórico da IA)
// grava:   é leitura para o projeto, mas escreve arquivos (não é anunciada à IA como só leitura)
// apaga:   remove algo (anunciada como destrutiva)
// params:  recebe o zod. Este arquivo não importa nada porque também é carregado no navegador.
// Campo que não se explica sozinho precisa de .describe() ou de uma entrada em DICAS (o verificar.mjs cobra).

/** Entregue à IA quando ela se conecta pelo MCP. Curto de propósito. */
export const GUIA = `Vibe Engine: editor de jogos local. Um projeto é um jogo; fases são os níveis.
1. Comece por situacao e ver_cena (resumo; peça objeto="nome" para ver tudo de um).
2. Metros, Y para cima, ângulos em graus. Objetos pelo nome (único) ou id.
3. Prefira ações prontas (criar_fase com base, criar_terreno, configurar_iluminacao, plantar_vegetacao, criar_agua, criar_particulas, configurar_fisica, configurar_interface, editar_animacao, salvar_script com modelo) a escrever código.
4. Várias mudanças seguidas: uma chamada a executar_lote.
5. Confira a aparência com ver_tela e o comportamento com testar_jogo; se falhar, ler_console.
6. Mude só o que foi pedido. Remover, importar e publicar: só a pedido do usuário. desfazer só desfaz mudanças da IA.`;

/** Explicação dos campos, por "acao.campo" ou só "campo". */
export const DICAS = {
	'ver_tela.largura': 'pixels', 'ver_tela.altura': 'pixels',
	'criar_terreno.altura': 'amplitude do relevo em metros', 'criar_planeta.altura': 'amplitude do relevo em metros',
	'criar_sprite.altura': 'metros', 'configurar_camera.altura': 'metros acima do alvo', 'configurar_iluminacao.altura': 'altura do sol em graus',
	'esculpir_terreno.altura': 'alvo de aplanar', 'plantar_vegetacao.altura': 'metros',
	largura: 'metros', profundidade: 'metros, no eixo z', metros: 'quanto aumentar',
	semente: 'número que repete o mesmo relevo', raio: 'metros',
	direcao: 'direção do sol em graus; 0 = +z', forca: 'intensidade da luz; 1 = normal', neblina: '0 nenhuma, 1 densa', giroCeu: 'graus',
	'configurar_fase.gravidade': 'm/s²', massa: 'kg', atrito: '0 escorrega', quique: '0 a 1', pulo: 'velocidade do pulo', 'configurar_fisica.velocidade': 'metros por segundo',
	'configurar_camera.distancia': 'metros até o alvo', suavidade: 'maior = segue mais rápido',
	'configurar_movimento.distancia': 'metros (flutuar, vaivem) ou fração (pulsar)', 'configurar_movimento.velocidade': 'graus/s em girar; ciclos nos demais',
	'criar_particulas.velocidade': 'multiplicador', 'criar_agua.velocidade': 'das ondas; 1 = normal', 'criar_agua.ondas': '0 lisa, 2 mar agitado', espuma: '0 a 1',
	'criar_particulas.quantidade': 'partículas do efeito', tamanho: 'metros por partícula', brilho: 'multiplicador', ativo: 'false pausa',
	colunas: 'quadros por linha da imagem', linhas: 'linhas de quadros', fps: 'quadros por segundo', pixelArt: 'sem suavizar a imagem',
	arquivo: 'nome nos assets do projeto', repetir: 'vezes que a imagem se repete', remover: 'true tira a textura', texturas: 'false volta a cores lisas', 'configurar_terreno.escala': 'tamanho da textura em metros',
	corBase: 'cor da folha junto ao chão', 'criar_agua.corFunda': 'cor no fundo', densidade: '1 = normal', vento: '0 parada, 1 normal',
	'criar_agua.objeto': 'água ou planeta', 'criar_particulas.objeto': 'recebe o efeito',
	parado: 'nome da animação', andando: 'nome da animação', correndo: 'nome da animação', pulando: 'nome da animação', tocar: 'nome da animação a forçar', noLugar: 'ignora o deslocamento da animação',
	abrir: 'false cria sem abrir', antesDe: 'id ou nome de outra fase', pasta: 'mundo ou capítulo', inicial: 'true: o jogo começa por ela', confirmar: 'obrigatório: true',
	codigo: 'JavaScript do script', versao: 'obtida em ler_script', teclas: 'códigos do teclado', segundos: 'duração do teste',
	latitude: '90 = polo de cima', longitude: 'graus', x: 'posição na cena', z: 'posição na cena', y: 'só em planeta',
	'publicar.qualidade': 'padrão automatica (celular leve)',
};

const eixos = (z) => z.object({ x: z.number().optional(), y: z.number().optional(), z: z.number().optional() });
const objeto = (z) => z.string(); // nome ou id, como diz o guia
const fase = (z) => z.string().describe('nome ou id');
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
	{ nome: 'situacao', grupo: 'geral', onde: 'cliente', leitura: true, descricao: 'Inicia o servidor e informa endereço, pasta e estado do editor e da IA.' },
	{ nome: 'calcular_rota', grupo: 'geral', onde: 'servidor', leitura: true, descricao: 'Menor rota XY (4 direções). S início, G fim, # muro, . livre.', params: (z) => ({ grade: z.array(z.string().max(128)).min(1).max(128) }) },
	{ nome: 'executar_lote', grupo: 'geral', onde: 'cliente', descricao: 'Executa várias ações em ordem numa só chamada e para no primeiro erro. Cada uma entra no histórico e pode ser desfeita.', params: (z) => ({ passos: z.array(z.object({ acao: z.string().describe('nome de outra ação'), args: z.record(z.string(), z.any()).optional() })).min(1).max(40) }) },
	{ nome: 'historico', grupo: 'geral', onde: 'servidor', leitura: true, descricao: 'Últimas mudanças feitas pela IA ou pela linha de comando.' },

	// projeto (um jogo cada; as demais ações valem para o projeto aberto)
	{ nome: 'listar_projetos', grupo: 'projeto', onde: 'servidor', leitura: true, descricao: 'Projetos, número de fases e qual está aberto.' },
	{ nome: 'criar_projeto', grupo: 'projeto', onde: 'editor', descricao: 'Cria um jogo novo, em pasta própria, e abre no editor. Não altera os outros. Para um nível do jogo aberto use criar_fase.', params: (z) => ({ nome: z.string(), base: z.enum(['basica', '2d', 'planeta', 'vazia']).optional(), copiarArquivos: z.boolean().optional().describe('leva os assets do projeto aberto') }) },
	{ nome: 'abrir_projeto', grupo: 'projeto', onde: 'servidor', descricao: 'Salva e abre outro projeto no editor.', params: (z) => ({ projeto: z.string().describe('id ou nome') }) },
	{ nome: 'exportar_projeto', grupo: 'projeto', onde: 'servidor', leitura: true, grava: true, descricao: 'Empacota o projeto aberto inteiro (fases, scripts e assets) num arquivo único na pasta exportados dele e devolve o caminho.', params: (z) => ({ nome: z.string().optional().describe('nome gravado no pacote') }) },
	{ nome: 'importar_projeto', grupo: 'projeto', onde: 'servidor', descricao: 'Cria um projeto novo a partir de um pacote exportado e abre. Os scripts dele rodam no editor: só de fonte confiável e a pedido do usuário.', params: (z) => ({ arquivo: z.string().describe('caminho do pacote') }) },

	{ nome: 'publicar', grupo: 'projeto', onde: 'servidor', leitura: true, grava: true, descricao: 'Exporta Web, EXE ou projeto Capacitor para compilar.', params: (z) => ({ plataforma: z.enum(['web', 'windows', 'android', 'ios']), qualidade: z.enum(['automatica', 'alta', 'celular']).optional() }) },

	// fases
	{ nome: 'listar_fases', grupo: 'fases', onde: 'servidor', leitura: true, descricao: 'Fases do jogo na ordem, com pasta, a inicial e a aberta no editor. Cada fase tem cena e scripts próprios; as outras ações valem para a fase aberta.' },
	{ nome: 'criar_fase', grupo: 'fases', onde: 'editor', descricao: 'Cria uma fase e abre. Sem copiarDe usa base: basica (chão e luzes), 2d (plataforma jogável), planeta (bola jogável com enfeites, itens e céu espacial) ou vazia.', params: (z) => ({ nome: z.string(), pasta: z.string().optional().describe('mundo ou capítulo'), copiarDe: z.string().optional().describe('id ou nome da fase a duplicar'), base: z.enum(['basica', '2d', 'planeta', 'vazia']).optional(), abrir: z.boolean().optional() }) },
	{ nome: 'configurar_fase', grupo: 'fases', onde: 'editor', descricao: 'Modo 2D ou 3D e gravidade (Terra = 9.81) da fase aberta.', params: (z) => ({ modo: z.enum(['2d', '3d']).optional(), gravidade: z.number().min(0).max(100).optional() }) },
	{ nome: 'abrir_fase', grupo: 'fases', onde: 'editor', descricao: 'Salva a fase atual e abre outra no editor.', params: (z) => ({ fase: fase(z) }) },
	{ nome: 'organizar_fase', grupo: 'fases', onde: 'editor', descricao: 'Renomeia, muda de pasta ou de posição, ou define a fase inicial. Em scripts: jogo.irPara(fase), jogo.proxima(), jogo.reiniciar(), jogo.dados.', params: (z) => ({ fase: fase(z), nome: z.string().optional(), pasta: z.string().optional(), antesDe: z.string().optional(), inicial: z.boolean().optional() }) },
	{ nome: 'remover_fase', grupo: 'fases', onde: 'editor', apaga: true, descricao: 'Tira uma fase do jogo; uma cópia fica nos backups.', params: (z) => ({ fase: fase(z), confirmar: z.literal(true) }) },

	// cena
	{ nome: 'ver_cena', grupo: 'cena', onde: 'editor', leitura: true, descricao: 'Resumo dos objetos da fase aberta (nome, tipo, posição, física, scripts). Com objeto, tudo sobre um deles. Leia antes de alterar.', params: (z) => ({ objeto: z.string().optional().describe('id ou nome: detalha só este'), detalhes: z.boolean().optional().describe('true traz tudo de todos (caro)') }) },
	{ nome: 'ver_tela', grupo: 'cena', onde: 'editor', leitura: true, descricao: 'Captura a cena vista pela câmera do editor, com a interface que aparece no começo do jogo.', params: (z) => ({ largura: z.number().int().max(1920).optional(), altura: z.number().int().max(1080).optional(), tela: z.string().optional().describe('mostra esta tela da interface') }) },
	{ nome: 'adicionar_objeto', grupo: 'cena', onde: 'editor', descricao: 'Adiciona forma, luz ou grupo.', params: (z) => ({ tipo: z.enum(['cubo', 'esfera', 'plano', 'cilindro', 'luz_direcional', 'luz_ambiente', 'luz_ponto', 'grupo']), nome: z.string().optional(), posicao: eixos(z).optional(), escala: eixos(z).optional(), cor: z.string().optional() }) },
	{ nome: 'alterar_objeto', grupo: 'cena', onde: 'editor', descricao: 'Altera só os campos informados; o restante fica como o usuário deixou.', params: (z) => ({ objeto: objeto(z), posicao: eixos(z).optional(), rotacaoGraus: eixos(z).optional(), escala: eixos(z).optional(), nome: z.string().optional(), visivel: z.boolean().optional(), cor: z.string().optional(), noPlaneta: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number(), altura: z.number().optional() }).optional().describe('põe em pé sobre o planeta; latitude 90 = alto') }) },
	{ nome: 'duplicar_objeto', grupo: 'cena', onde: 'editor', descricao: 'Duplica um objeto com seus scripts.', params: (z) => ({ objeto: objeto(z), nome: z.string().optional(), posicao: eixos(z).optional() }) },
	{ nome: 'remover_objeto', grupo: 'cena', onde: 'editor', apaga: true, descricao: 'Remove um objeto da cena (dá para desfazer).', params: (z) => ({ objeto: objeto(z) }) },
	{ nome: 'desfazer', grupo: 'cena', onde: 'editor', descricao: 'Desfaz a última mudança, somente se ela foi feita pela IA.' },

	// scripts
	{ nome: 'ler_script', grupo: 'scripts', onde: 'editor', leitura: true, descricao: 'Lê os scripts de um objeto, com a versão de cada um.', params: (z) => ({ objeto: objeto(z) }) },
	{ nome: 'salvar_script', grupo: 'scripts', onde: 'editor', descricao: 'Cria ou substitui um script. Para substituir, envie a versao obtida em ler_script. Formato: funções init, update(event), keydown(event), keyup(event); "this" é o objeto; event.delta em milissegundos. Física: this.userData.fisica.noChao e this.userData.fisica.pular = velocidade. Sprite: this.userData.sprite.atual = "nome".', params: (z) => ({ objeto: objeto(z), nome: z.string(), codigo: z.string().optional(), modelo: z.enum(['vazio', 'girar', 'coletavel', 'porta', 'inimigo', 'tecla']).optional().describe('comportamento pronto, no lugar de codigo'), versao: z.string().optional() }) },
	{ nome: 'remover_script', grupo: 'scripts', onde: 'editor', apaga: true, descricao: 'Remove um script de um objeto.', params: (z) => ({ objeto: objeto(z), nome: z.string() }) },

	// interface do jogo (menus e placar)
	{ nome: 'configurar_interface', grupo: 'hud', onde: 'editor', descricao: 'Menus e placar 2D da fase aberta. modelo cria uma tela pronta; senão cria ou ajusta a tela e os itens pelo nome. Texto aceita {chave} de jogo.dados. Com objeto (3D), define o que o clique nele faz. Em scripts: jogo.abrir/fechar(tela), jogo.aoClicar(nome, fn).', params: (z) => ({ modelo: z.enum(['menu_principal', 'pausa', 'placar']).optional(), tela: z.string().optional().describe('nome'), ajustes: z.record(z.string(), z.any()).optional().describe('da tela: inicio, pausa, tecla, fonte, css'), itens: z.array(z.record(z.string(), z.any())).max(40).optional().describe('{nome, tipo: painel|texto|botao|imagem|barra, pai?, ancora: centro|cima|baixo|esquerda|direita|cima-esquerda...|cheia, x, y, largura, altura (base 1280x720), texto, acao (como abaixo), alvo, estilo: principal, valor (barra: chave de jogo.dados), visivel, remover; visual: cor, corTexto, tamanho, fonte, cantos, borda, imagem, fatias, classe; o erro lista o resto}'), objeto: z.string().optional().describe('objeto 3D clicável'), acao: z.enum(['nenhuma', 'jogar', 'fase', 'proxima', 'reiniciar', 'abrir', 'fechar', 'pausar', 'inicio', 'sair']).optional(), alvo: z.string().optional().describe('fase ou tela'), remover: z.boolean().optional().describe('remove a tela') }) },

	// animação por quadros-chave
	{ nome: 'editar_animacao', grupo: 'animacao', onde: 'editor', descricao: 'Animações por quadros-chave de um objeto (3D ou sprite). Sem nome, lista as partes, ossos e animações. Com nome e chaves cria ou troca as trilhas citadas. Em scripts: this.userData.animacao.tocar = nome.', params: (z) => ({ objeto: objeto(z), nome: z.string().optional(), chaves: z.array(z.record(z.string(), z.any())).max(400).optional().describe('{parte? (omitida = objeto todo), t (s), posicao: [x,y,z], rotacao: [graus], escala: n ou [x,y,z]}; valores somados à pose atual (escala multiplica)'), duracao: z.number().positive().optional().describe('segundos'), repetir: z.boolean().optional(), suave: z.boolean().optional().describe('curva suave'), quando: z.enum(['sempre', 'andando', 'correndo', 'pulando', 'script']).optional().describe('quando toca sozinha'), remover: z.boolean().optional().describe('apaga a animação') }) },

	// jogo
	{ nome: 'testar_jogo', grupo: 'jogo', onde: 'editor', leitura: true, descricao: 'Roda o jogo numa cópia segurando teclas (ArrowUp, KeyW, Space...) e informa posições antes e depois, erros e uma imagem. Não altera a cena.', params: (z) => ({ clicar: z.array(z.string()).max(10).optional().describe('botões ou objetos clicáveis, em ordem, antes das teclas'), teclas: z.array(z.string()).optional(), segundos: z.number().max(20).optional() }) },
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
	{ nome: 'configurar_iluminacao', grupo: 'iluminacao', onde: 'editor', descricao: 'Visual da fase aberta: clima (céu, sol, sombras, neblina) e efeitos (bloom, oclusão de ambiente, profundidade de campo). Sol em graus. Céu próprio: copie a imagem para a pasta assets do projeto (situacao diz onde) e passe ceu.', params: (z) => ({ clima: z.enum(['amanhecer', 'dia', 'entardecer', 'noite', 'nublado', 'espaco', 'nenhuma']).optional(), direcao: z.number().min(-180).max(180).optional(), altura: z.number().min(3).max(89).optional(), forca: z.number().min(0.2).max(2).optional(), neblina: z.number().min(0).max(1).optional(), sombras: z.boolean().optional(), ceu: z.string().optional().describe('arquivo em assets: panorama 360° 2:1 (JPG/PNG/WEBP) ou HDRI (HDR/EXR); vazio volta ao céu do clima'), giroCeu: z.number().min(-180).max(180).optional(), bloom: z.number().min(0).max(2).optional().describe('brilho em volta do que é claro; 0 desliga'), cinema: z.number().min(0).max(1).optional().describe('cor de filme (ACES); 0 desliga'), oclusao: z.number().min(0).max(1).optional().describe('sombra nos cantos; 0 desliga'), desfoque: z.number().min(0).max(1).optional().describe('fundo fora de foco; 0 desliga'), foco: z.number().min(0).max(200).optional().describe('distância nítida em metros; 0 = no personagem') }) },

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
	{ nome: 'plantar_vegetacao', grupo: 'vegetacao', onde: 'editor', descricao: 'Grama e flores em um terreno. modo cobrir planta onde a textura é grama (fora d\'água); pincel/arrancar usam pontos x, z da cena; limpar remove tudo. Ajustes valem para o terreno.', params: (z) => ({ objeto: objeto(z), modo: z.enum(['cobrir', 'pincel', 'arrancar', 'limpar']).optional(), tipo: z.enum(['grama', 'flores']).optional(), pontos: z.array(z.object({ x: z.number(), z: z.number(), raio: z.number().positive().optional() })).max(200).optional(), altura: z.number().min(0.1).max(2).optional().describe('metros'), densidade: z.number().min(0.1).max(2.5).optional(), vento: z.number().min(0).max(3).optional(), cor: z.string().optional().describe('ponta da folha'), corBase: z.string().optional(), textura: z.string().optional().describe('PNG de um tufo (fundo transparente) nos assets; texto vazio volta ao desenho pronto') }) },
	{ nome: 'criar_agua', grupo: 'agua', onde: 'editor', descricao: 'Água com ondas, refração e espuma. Sem objeto: superfície plana (posicao.y é o nível). objeto = água: ajusta. objeto = planeta: cria ou ajusta o oceano dele. pintar: lago ou rio pelo caminho, em qualquer fase.', params: (z) => ({ objeto: z.string().optional(), nome: z.string().optional(), posicao: eixos(z).optional(), estilo: z.enum(['lago', 'mar', 'tropical', 'pantano']).optional(), largura: z.number().min(1).max(300).optional(), profundidade: z.number().min(1).max(300).optional(), cor: z.string().optional().describe('cor no raso'), corFunda: z.string().optional(), ondas: z.number().min(0).max(2).optional(), velocidade: z.number().min(0).max(3).optional(), espuma: z.number().min(0).max(1).optional(), clareza: z.number().min(0.1).max(10).optional().describe('metros até ficar da cor funda'), qualidade: z.enum(['alta', 'leve']).optional().describe('alta: ondas de vento, reflexo e fundo distorcido (padrão); leve é mais rápida'), nivel: z.number().min(-10).max(10).optional().describe('só planeta: metros acima do raio'), remover: z.boolean().optional().describe('só planeta: tira o oceano'), pintar: z.array(z.object({ x: z.number().optional(), y: z.number().optional(), z: z.number().optional(), latitude: z.number().optional(), longitude: z.number().optional(), raio: z.number().min(0.4).max(20).optional() })).min(1).max(60).optional().describe('pincel: caminho de pontos (x,z; 2D: x,y; planeta: latitude,longitude); o raio do 1º vale'), fundura: z.number().min(0.2).max(5).optional().describe('pincel: quanto cava o leito, em metros'), apagar: z.boolean().optional().describe('pincel: seca em vez de pintar') }) },
	{ nome: 'criar_particulas', grupo: 'efeitos', onde: 'editor', descricao: 'Cria um efeito de partículas em camadas ou, com objeto, liga/ajusta partículas nele. textura: imagem própria dos assets (folha de quadros).', params: (z) => ({ tipo: z.enum(['fogo', 'fumaca', 'chuva', 'neve', 'faisca', 'magia', 'poeira', 'explosao', 'confete']).optional(), objeto: z.string().optional(), nome: z.string().optional(), posicao: eixos(z).optional(), quantidade: z.number().int().min(1).max(3000).optional(), cor: z.string().optional(), tamanho: z.number().positive().optional(), velocidade: z.number().min(0.1).max(3).optional(), brilho: z.number().min(0).max(3).optional(), luz: z.boolean().optional().describe('luz própria de fogo, magia e explosão'), textura: z.string().optional().describe('PNG da pasta assets; texto vazio volta ao desenho pronto'), colunas: z.number().int().min(1).max(16).optional(), linhas: z.number().int().min(1).max(16).optional(), mistura: z.enum(['normal', 'brilho']).optional(), ativo: z.boolean().optional() }) },
];
