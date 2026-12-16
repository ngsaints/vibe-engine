# Mapa do projeto

Onde está cada coisa e o que atualizar junto. Para onde o produto vai: `PLANO.md`. Depois de qualquer mudança: `node verificar.mjs`.

## Caminho de um pedido

```
IA (mcp/mcp.mjs)  ─┐
                   ├─> lib/cliente.mjs ─> servidor/ ─> ponte/ (dentro do editor) ─> projetos/<projeto>/
Terminal (cli.mjs) ─┘
```

## Quero mudar...

| O quê | Mexa em |
|---|---|
| **Recurso novo do motor** (SDK: componente, sistema, área do `jogo`, ação da IA) | siga `docs/SDK.md`; componentes em `compartilhado/componentes.mjs`, leitura e gravação em `compartilhado/sdk.mjs` |
| **Criar ou mudar uma ação da IA** | `compartilhado/acoes.mjs` + o arquivo da coluna "Implementada em" abaixo. **MCP e CLI se atualizam sozinhos** |
| O que a IA recebe: guia, dicas dos campos, marcas de leitura/destrutiva | `GUIA` e `DICAS` em `compartilhado/acoes.mjs`; formato e mensagens de erro em `lib/esquema.mjs`; o `verificar.mjs` cobra campo explicado e orçamento de tokens |
| **Teste de ponta a ponta do MCP** | `node testes/mcp.mjs` |
| **Aparência: cores, vidro, tamanhos, ícones** | `ponte/interface/tema.css` e `ponte/interface/tema.js` |
| Botões do topo (Jogar, Conteúdo, Atalhos, MCP) | `ponte/interface/barra.js` |
| **Fases**: painel | `ponte/interface/fases.js` |
| Fases: criar, abrir, organizar (usado pelo painel e pela IA) | `ponte/acoes/fases.js` |
| Fases: arquivos, ordem e migração | `servidor/fases.mjs` |
| `jogo.irPara`, `jogo.proxima`, `jogo.dados` | `ponte/runtime/jogo.js` |
| Jogo em janela ou guia própria | `ponte/jogar.html` e `ponte/jogar.js` |
| Atalhos e câmera estilo Unreal | `ponte/interface/atalhos.js` (a lista da ajuda é `LISTA`) |
| Navegador de conteúdo, arrastar para a cena | `ponte/interface/navegador-assets.js` |
| Tipos de arquivo aceitos | `servidor/assets.mjs` (`TIPOS_DE_ASSET`) e o `accept` do navegador |
| Texturas (aplicar, repetir, remover) | `ponte/acoes/texturas.js`; arrastar em `navegador-assets.js`, painel em `propriedades.js` |
| Terreno: pincel e painel | `ponte/interface/terreno.js` |
| **Planeta** (bola em que se anda em volta): geometria, relevo, pincel e "para cima" | `ponte/runtime/planeta.js`; fase pronta em `ponte/modelos-de-fase.js`; gravidade em `runtime/fisica.js`, andar em `runtime/controle.js`, câmera em `runtime/camera.js` |
| Iluminação (climas, céu próprio HDRI, sombras, neblina) | `ponte/runtime/iluminacao.js`; painel em `interface/luz.js`, ação em `acoes/iluminacao.js` |
| Efeitos visuais (bloom, oclusão de ambiente, profundidade de campo) | `ponte/runtime/visual.js`; controles e visor em `interface/luz.js` |
| Painel de scripts | `ponte/interface/scripts.js`; modelos prontos em `ponte/runtime/modelos-script.js` |
| **Guia de scripts** dentro do editor (funções, o que usar, receitas que se inserem no código) | `ponte/interface/guia-script.js`; a versão completa é `docs/SCRIPTS.md`: mantenha as duas em dia |
| **Autocompletar de scripts** (`jogo`, `scene`, `this`...) e o arquivo `tipos/vibe-engine.d.ts` | descrição única em `compartilhado/tipos-script.mjs` (o `verificar.mjs` confere com o objeto `jogo` do motor e gera o `.d.ts` com `--atualizar-mapa`); definições do Tern e o plugin do `this` em `ponte/interface/tipos-script.js`, ligados ao editor em `vendor/three/editor/js/Script.js` |
| **Plugins do editor** (carregar, API `vibe`, painel Plugins) | servidor: `servidor/plugins.mjs` (pastas, `plugin.json`, quem está ligado em `plugins.json`) e as rotas `/api/plugins` e `/plugins/` em `servidor/servidor.mjs`; editor: `ponte/plugins.js` (API e o que cada plugin registrou), painel em `ponte/interface/plugins.js`; guia em `docs/PLUGINS.md` (mantenha em dia com a API) e exemplo em `plugins/exemplo-estatisticas` |
| Menus do botão direito | `ponte/interface/menu.js` |
| Câmera do jogo | `ponte/runtime/camera.js`; painel em `interface/camera.js`, ação em `acoes/camera.js` |
| Texturas do terreno em camadas (fotos PBR, triplanar, sem repetição visível) | `ponte/runtime/camadas.js`; imagens CC0 em `ponte/texturas/` (publicação copia em `servidor/publicar.mjs`); paleta em `interface/terreno.js` |
| Céu atmosférico com sol e nuvens | `ponte/runtime/ceu.js`, usado pelos climas em `runtime/iluminacao.js` (campo `atmosfera`) |
| Céu estrelado (Espaço e Noite): Via Láctea, nebulosas, estrelas | imagem em `ponte/runtime/ceu-pixels.js` (sem three.js: também roda no `ceu-worker.js`); textura em `ponte/runtime/ceu-estrelado.js` |
| **Pincel de água** (lagos, rios, poças no planeta, água de lado no 2D) | máscara e escavação em `ponte/runtime/agua-pintada.js`; 2D em `runtime/agua-lado.js`; planeta em `runtime/agua-planeta.js` (`pocas`); traço, desfazer e MCP em `acoes/agua.js` (`abrirTracoDeAgua`); botões em `interface/terreno.js` |
| Vista debaixo d'água e espuma rendada | `ponte/runtime/agua-fundo.js` (usado por `agua.js` e `agua-planeta.js`) |
| Tom de cinema (ACES + acabamento) | `ponte/runtime/visual.js` (`cinema`), controle em `interface/luz.js` |
| Ondas de vento (FFT na placa de vídeo) | `ponte/runtime/agua-ondas.js`, usado pela água de qualidade alta em `runtime/agua.js` (`ONDAS_FFT`) |
| Terreno: geometria, relevo e pincéis | `ponte/runtime/terreno.js` (ações em `ponte/acoes/terreno.js`) |
| **Vegetação** (grama e flores pintadas no terreno, com vento) | `ponte/runtime/vegetacao.js`; prévia em `interface/vegetacao.js`, ação em `acoes/vegetacao.js`, pincéis em `interface/terreno.js` |
| **Água** (ondas, reflexo do céu, espuma na beira do terreno) | `ponte/runtime/agua.js`; prévia em `interface/agua.js`, ação em `acoes/agua.js`, ajustes em `interface/propriedades.js`, botão no painel de terreno |
| **Oceano de planeta** (casca de água em volta da bola) | `ponte/runtime/agua-planeta.js`; ação em `acoes/agua.js` (`mudarOceano`), painel em `interface/terreno.js` (`secaoDoOceano`); dados em `planeta.userData.agua`, com `nivel` em metros do raio |
| Partículas | motor em `ponte/runtime/particulas.js`; efeitos prontos (camadas) em `particulas-tipos.js`; imagens desenhadas em `particulas-texturas.js`; menu e prévia em `ponte/interface/efeitos.js`, ajustes em `interface/propriedades.js` |
| Animação automática de modelos e sprites | `ponte/runtime/animacoes.js` |
| **Animação por quadros-chave** (linha do tempo, folha de sprites, ossos) | formato e conta dos clipes em `ponte/runtime/clipes.js`; janela em `ponte/interface/animacao.js` (enquanto aberta, intercepta `editor.toJSON` para o arquivo guardar a pose de descanso); gravação, desfazer e ação da IA em `ponte/acoes/animacao.js` |
| Movimentos prontos (girar, flutuar...) | `ponte/runtime/movimento.js` |
| Controle pronto por teclado | `ponte/runtime/controle.js` |
| Modo 2D | `ponte/interface/vista2d.js` (fase pronta em `ponte/acoes/fases.js`) |
| Modo livre (tecla V) e navegação por controle/joystick | `ponte/interface/atalhos.js` (`montarVoo`; a velocidade, manual ou automática pela distância do cenário, é `velocidadeAgora`) |
| Jogo de demonstração que a instalação nova recebe | `exemplos/primeiro-jogo/` (copiado por `servidor/projetos.mjs`; vai no instalador) |
| Seleção por caixa, agrupar, desfazer/refazer e copiar para a IA | `ponte/interface/selecao.js` (montada por `atalhos.js`); `ver_cena` mostra `selecionados` |
| Importar FBX / Mixamo | `ponte/acoes/assets.js` e `ponte/acoes/efeitos.js` |
| **Interface do jogo** (menus e HUD): disposição, aparência, cliques, teclado, pausa e objetos 3D clicáveis | `ponte/runtime/hud.js` (um desenhista só, em HTML/CSS isolado por shadow DOM: editor, jogo e publicação; foto, vídeo e testes usam o retrato dele em SVG. Os estilos do jogo ficam em `BASE`, não em `tema.css`); modelos prontos e ação em `ponte/acoes/hud.js`; painel e arraste em `ponte/interface/hud.js`. Ação de botão nova: `ACOES_DE_CLIQUE` e `executarAcao` no runtime, e o `enum` em `compartilhado/acoes.mjs` |
| Painel do objeto selecionado | `ponte/interface/propriedades.js` |
| Comportamento da física | `ponte/runtime/fisica.js` |
| Animação de sprite | `ponte/runtime/sprites.js` |
| Novo sistema que roda durante o jogo | novo arquivo em `ponte/runtime/` + `CRIADORES` em `ponte/runtime/sistemas.js` |
| Como cada fase é salva na pasta | `servidor/projeto.mjs` |
| **Projetos** (um jogo cada): criar, abrir, importar, excluir, migração | `servidor/projetos.mjs`; pacote em `servidor/pacote.mjs`; janelas, menu File e botão do topo em `ponte/interface/projeto.js` |
| **Publicar** (Web e .exe) | `servidor/publicar.mjs`; entrada do jogo publicado em `ponte/publicado.js`; programa Windows em `servidor/lancador.cs`; janela em `ponte/interface/projeto.js` |
| Perfil de qualidade (celular) | `ponte/runtime/qualidade.js`; usado em `runtime/sistemas.js`, `iluminacao.js`, `visual.js`, `agua.js`, `agua-planeta.js`, `camadas.js`, `agua-fundo.js`, `agua-ondas.js`, `vegetacao.js` e `ponte/publicado.js` (escolha na publicação em `interface/projeto.js` e `servidor/publicar.mjs`) |
| Otimizações do jogo publicado (todas sem perda) | `servidor/otimizar.mjs` |
| **Menu Render** (foto PNG e vídeo do jogo) | `ponte/interface/render.js` |
| **Logo e ícone** | `docs/marca/` (SVG); o ícone dos atalhos, do instalador e da aba é pintado por `servidor/icone.mjs`, com o mesmo desenho |
| **Instalador do editor** para outro PC (leva o Node junto) | `servidor/instalador.mjs` (o que vai dentro: `ARQUIVOS` e `PASTAS`), `servidor/instalador.cs`, ícone em `servidor/icone.mjs`. Pasta nova na raiz que o editor use precisa entrar em `PASTAS` |
| Onde o jogo busca arquivos (editor ou publicado) | `ponte/runtime/caminhos.js` e `globalThis.MEU_JOGO` |
| **Nome do editor, extensões e repositório** | `compartilhado/marca.mjs` (um lugar só) |
| Chave liga/desliga da IA e histórico | `servidor/ia.mjs` |
| Rotas e segurança do servidor | `servidor/servidor.mjs` |
| Porta e pastas | `servidor/config.mjs` |
| Utilidades da ponte (histórico, avisos, busca de objeto) | `ponte/comum.js` |

## Para criar uma ação nova

1. Declare em `compartilhado/acoes.mjs` (nome, grupo, onde, descrição, campos).
2. Implemente em `ponte/acoes/<grupo>.js` (grupo novo: importe o arquivo em `ponte/ponte.js`).
3. `node verificar.mjs --atualizar-mapa`
4. Recarregue o editor. Para a IA enxergar a ferramenta nova, reinicie o servidor MCP (ou abra outra sessão). Se mudou algo em `servidor/`, feche e abra o editor.

## Dados dentro do projeto

| Dado | Onde |
|---|---|
| Física | `objeto.userData.fisica` = `{ tipo, forma, massa, atrito, quique }` |
| Interface: tela | `THREE.Group` na raiz com `userData.ui` = `{ tipo: 'tela', inicio, pausa, menu, tecla, fonte, css }` |
| Interface: item | filho da tela ou de um painel, com `userData.ui` = `{ tipo, ancora, x, y, largura, altura, texto, estilo, valor, maximo, acao, alvo, desativado }` + aparência (`APARENCIA` em `ponte/acoes/hud.js`: cores, tamanho, peso, alinhar, fonte, opacidade, cantos, borda, imagem, fatias, classe); medidas numa tela de 1280×720 (em pé, 720×1280) |
| Objeto 3D clicável | `objeto.userData.clique` = `{ acao, alvo }` |
| Textura aplicada | `objeto.userData.textura` = `{ cor|relevo|rugosidade: { arquivo, repetir } }` |
| Sprite | `objeto.userData.sprite` = `{ colunas, linhas, fps, animacoes, atual }` |
| Animação automática | `objeto.userData.animacao` = `{ parado, andando, correndo, pulando, tocar }` |
| Clipes | `objeto.animations` (`THREE.AnimationClip`). Os do editor têm `clipe.userData` = `{ relativo, repetir, suave }`: trilhas sem nome de nó (o objeto inteiro) guardam o afastamento de onde ele está |
| Controle pronto | `objeto.userData.controle` = `{ velocidade, pulo }` |
| Movimentos | `objeto.userData.movimento` = `[{ tipo, eixo, velocidade, distancia }]` |
| Vegetação | `terreno.userData.vegetacao` = `{ altura, densidade, vento, cor, corBase, textura, mapa }`; o mapa é uma grade de 50 cm; os tufos nascem dele |
| Água | `objeto.userData.agua` = `{ estilo, largura, profundidade, cor, corFunda, ondas, velocidade, espuma, clareza }`; o nível é a posição Y |
| Partículas | `objeto.userData.particulas` = `{ tipo, quantidade, cor, tamanho, velocidade, brilho, luz, textura, colunas, linhas, mistura, ativo }` |
| Fase 2D e gravidade | `cena.userData.modo` e `cena.userData.gravidade` |
| Câmera do jogo | `cena.userData.camera` = `{ tipo, alvo, distancia, altura, suavidade, vista }` |
| Personagem principal | `cena.userData.principal` (uuid) |
| Iluminação | `cena.userData.iluminacao` = `{ clima, direcao, altura, forca, neblina, sombras, ceu, giroCeu }` (os céus não são gravados em `cena.json`) |
| Efeitos visuais | `cena.userData.visual` = `{ bloom, oclusao, desfoque, foco }` (sem a chave, a fase é desenhada direto) |
| Planeta | geometria `PlanetaGeometry` = `{ raio, nivel, alturas, pintura }`; se há um na cena, a gravidade é para o centro dele |
| Projeto | pasta `projetos/<pasta>/` com `<pasta>.vibeproj` = `{ formato, versao, nome, inicial, atual, fases }`, mais `fases/`, `assets/`, `backups/` |
| Projeto aberto e chave da IA | `editor.json` na raiz |
| Pacote | `.vibe` = ZIP com `meu3d.json`, `jogo.json`, `fases/` e `assets/` |
| Lista de fases | `projetos/<p>/<p>.vibeproj` |
| Cena de cada fase | `projetos/<p>/fases/<id>/cena.json` |
| Scripts de cada fase | `projetos/<p>/fases/<id>/scripts/*.js` |
| Arquivos importáveis | `projetos/<p>/assets/` |

## Componentes do SDK

Formato, `ler`/`gravar` e a regra para recurso novo: `docs/SDK.md`. Os dados que ainda não passaram para o registro estão na tabela acima.

<!-- componentes:inicio -->
SDK 1.0.0. Tabela gerada pelo `verificar.mjs`; não edite à mão.

| Componente | Em | Versão | O que é | Sistema |
|---|---|---|---|---|
| `agua` | objeto | 1 | Água com ondas, reflexo, refração e espuma; a altura é a posição Y do objeto | `ponte/runtime/agua.js` |
| `fisica` | objeto | 1 | Física e colisão (Rapier) em objetos da raiz da cena | `ponte/runtime/fisica.js` |
| `sprite` | objeto | 1 | Animação por folha de quadros em um sprite 2D | `ponte/runtime/sprites.js` |
| `particulas` | objeto | 1 | Emissor de partículas em camadas (fogo, chuva, magia...) | `ponte/runtime/particulas.js` |
| `animacao` | objeto | 1 | Troca automática de animações conforme o movimento | `ponte/runtime/animacoes.js` |
| `movimento` | objeto | 1 | Movimentos prontos sem script (girar, flutuar, vaivem, pulsar) | `ponte/runtime/movimento.js` |
| `controle` | objeto | 1 | Controle pronto por teclado (setas/WASD, Shift e Espaço) | `ponte/runtime/controle.js` |
| `clique` | objeto | 1 | Ação disparada ao clicar em um objeto 3D ou sprite no jogo | `ponte/runtime/hud.js` |
| `textura` | objeto | 1 | Texturas aplicadas à superfície de um objeto (cor, relevo, rugosidade) | `ponte/acoes/texturas.js` |
| `vegetacao` | objeto | 1 | Grama e flores pintadas no terreno, com vento | `ponte/runtime/vegetacao.js` |
| `terreno` | objeto | 1 | Texturas PBR em camadas do terreno e do planeta | `ponte/runtime/camadas.js` |
| `iluminacao` | cena | 1 | Clima da fase: céu, sol, sombras, neblina e céu próprio 360° | `ponte/runtime/iluminacao.js` |
| `visual` | cena | 1 | Efeitos visuais da fase: bloom, oclusão, desfoque e tom de cinema | `ponte/runtime/visual.js` |
| `camera` | cena | 1 | Câmera do jogo na fase: vista do editor, fixa ou seguindo um objeto | `ponte/runtime/camera.js` |
<!-- componentes:fim -->

## Alterações no código original (`vendor/three`)

Mantenha esta lista curta. Base: three.js r187, commit `7e89746a687bb88271253698fa108b1dd59825d0`. Na máquina de origem, para comparar: `git --git-dir=vendor/three/.git-upstream --work-tree=vendor/three diff`.

| Arquivo | Mudança |
|---|---|
| `editor/index.html` | bibliotecas locais, título, projeto carregado pela ponte, sem service worker, tela de abertura enquanto a nossa interface se monta; sem a cópia no navegador quando a ponte salva na pasta (`salvoPelaPonte`) |
| `editor/js/libs/app.js` | ganchos de sistemas do jogo (que podem assumir o desenho, para os efeitos visuais), troca de fase (que reaproveita o renderizador, para não recompilar todos os sombreadores), `APP.antialias` (desliga antialias no celular), `passo()` para o teste automático, pausa pelos menus (scripts esperam), camada da interface para fotos e testes, e `dispose` solta os sistemas (marcados com `[Meu Editor]`) |
| `editor/js/Sidebar.Geometry.js` | terreno mostra o painel de BufferGeometry |
| `editor/js/Animation.js` | a barra de animação só aparece quando o objeto selecionado tem animação; os clipes feitos na janela Animação não entram nela |
| `editor/js/Script.js` | autocompletar do motor: importa `ponte/interface/tipos-script.js`, liga o plugin do Tern e acrescenta as definições do motor depois das do three.js (marcado com `[Meu Editor]`) |
| `editor/js/Viewport.js` | fundo e grade da vista seguem o tema do editor (claro/escuro), não o do sistema; objetos da interface do jogo não ganham alças 3D; expõe o renderizador e não desenha enquanto a fase entra (`carregando`, ver `trocarCena` em `ponte/comum.js`) |
| `editor/js/Sidebar.Settings.Shortcuts.js` | atalhos do editor ficam inativos com o jogo rodando |

## Ações

Tabela gerada pelo `verificar.mjs`; não edite à mão.

<!-- acoes:inicio -->
| Ação (MCP e CLI) | O que faz | Implementada em |
|---|---|---|
| `situacao` | Inicia o servidor e informa endereço, pasta e estado do editor e da IA | `lib/cliente.mjs` |
| `calcular_rota` | Menor rota XY (4 direções) | `servidor/ia.mjs` |
| `executar_lote` | Executa várias ações em ordem numa só chamada e para no primeiro erro | `lib/cliente.mjs` |
| `historico` | Últimas mudanças feitas pela IA ou pela linha de comando | `servidor/ia.mjs` |
| `listar_projetos` | Projetos, número de fases e qual está aberto | `servidor/ia.mjs` |
| `criar_projeto` | Cria um jogo novo, em pasta própria, e abre no editor | `ponte/acoes/projeto.js` |
| `abrir_projeto` | Salva e abre outro projeto no editor | `servidor/ia.mjs` |
| `exportar_projeto` | Empacota o projeto aberto inteiro (fases, scripts e assets) num arquivo único na pasta exportados dele e devolve o caminho | `servidor/ia.mjs` |
| `importar_projeto` | Cria um projeto novo a partir de um pacote exportado e abre | `servidor/ia.mjs` |
| `publicar` | Exporta Web, EXE ou projeto Capacitor para compilar | `servidor/ia.mjs` |
| `listar_fases` | Fases do jogo na ordem, com pasta, a inicial e a aberta no editor | `servidor/ia.mjs` |
| `criar_fase` | Cria uma fase e abre | `ponte/acoes/fases.js` |
| `configurar_fase` | Modo 2D ou 3D e gravidade (Terra = 9.81) da fase aberta | `ponte/acoes/fases.js` |
| `abrir_fase` | Salva a fase atual e abre outra no editor | `ponte/acoes/fases.js` |
| `organizar_fase` | Renomeia, muda de pasta ou de posição, ou define a fase inicial | `ponte/acoes/fases.js` |
| `remover_fase` | Tira uma fase do jogo; uma cópia fica nos backups | `ponte/acoes/fases.js` |
| `ver_cena` | Resumo dos objetos da fase aberta (nome, tipo, posição, física, scripts) | `ponte/acoes/cena.js` |
| `ver_tela` | Captura a cena vista pela câmera do editor, com a interface que aparece no começo do jogo | `ponte/acoes/cena.js` |
| `adicionar_objeto` | Adiciona forma, luz ou grupo | `ponte/acoes/cena.js` |
| `alterar_objeto` | Altera só os campos informados; o restante fica como o usuário deixou | `ponte/acoes/cena.js` |
| `duplicar_objeto` | Duplica um objeto com seus scripts | `ponte/acoes/cena.js` |
| `remover_objeto` | Remove um objeto da cena (dá para desfazer) | `ponte/acoes/cena.js` |
| `desfazer` | Desfaz a última mudança, somente se ela foi feita pela IA | `ponte/acoes/cena.js` |
| `ler_script` | Lê os scripts de um objeto, com a versão de cada um | `ponte/acoes/scripts.js` |
| `salvar_script` | Cria ou substitui um script | `ponte/acoes/scripts.js` |
| `remover_script` | Remove um script de um objeto | `ponte/acoes/scripts.js` |
| `configurar_interface` | Menus e placar 2D da fase aberta | `ponte/acoes/hud.js` |
| `editar_animacao` | Animações por quadros-chave de um objeto (3D ou sprite) | `ponte/acoes/animacao.js` |
| `testar_jogo` | Roda o jogo numa cópia segurando teclas (ArrowUp, KeyW, Space...) e informa posições antes e depois, erros e uma imagem | `ponte/acoes/jogo.js` |
| `ler_console` | Últimas mensagens e erros do console do editor | `ponte/acoes/jogo.js` |
| `listar_assets` | Lista os arquivos (assets) do projeto aberto | `servidor/ia.mjs` |
| `importar_asset` | Coloca na cena um modelo (GLB/GLTF) ou uma imagem (como sprite) dos assets do projeto | `ponte/acoes/assets.js` |
| `criar_sprite` | Cria um sprite 2D a partir de uma imagem; com colunas/linhas vira folha de animação | `ponte/acoes/sprites.js` |
| `configurar_sprite` | Altera quadros, velocidade e animações de um sprite | `ponte/acoes/sprites.js` |
| `configurar_fisica` | Define a física de um objeto da raiz da cena: fixo (chão, parede), dinamico (cai e é empurrado), personagem (movido por script, com colisão e gravidade) ou nenhuma | `ponte/acoes/fisica.js` |
| `configurar_camera` | Câmera do jogo na fase aberta: vista (usa a do editor), fixa (salva a vista atual) ou seguindo um objeto em terceira, primeira, cima ou lateral | `ponte/acoes/camera.js` |
| `configurar_iluminacao` | Visual da fase aberta: clima (céu, sol, sombras, neblina) e efeitos (bloom, oclusão de ambiente, profundidade de campo) | `ponte/acoes/iluminacao.js` |
| `criar_terreno` | Cria terreno com relevo pronto e colisão | `ponte/acoes/terreno.js` |
| `esculpir_terreno` | Aplica várias pinceladas de uma vez (um único desfazer) | `ponte/acoes/terreno.js` |
| `configurar_terreno` | Texturas do terreno por camada (grama, terra, pedra, areia, neve): troca a imagem de uma camada, o tamanho da repetição em metros ou volta para cores lisas | `ponte/acoes/terreno.js` |
| `ampliar_terreno` | Aumenta um lado do terreno (norte = z negativo, leste = x positivo) | `ponte/acoes/terreno.js` |
| `criar_planeta` | Cria um planeta (bola com relevo) em que se anda em volta: com ele na cena, gravidade, controle pronto e câmera giram para o centro | `ponte/acoes/terreno.js` |
| `aplicar_textura` | Aplica uma imagem da pasta assets na superfície de um objeto ou terreno, muda a repetição ou remove | `ponte/acoes/texturas.js` |
| `configurar_animacao` | Define qual animação o modelo usa parado, andando, correndo e pulando (troca sozinho) | `ponte/acoes/efeitos.js` |
| `adicionar_animacoes` | Junta a um personagem as animações de um FBX/GLB da pasta assets (Mixamo, mesmo esqueleto) | `ponte/acoes/efeitos.js` |
| `configurar_movimento` | Animação pronta sem script (2D ou 3D) | `ponte/acoes/efeitos.js` |
| `plantar_vegetacao` | Grama e flores em um terreno | `ponte/acoes/vegetacao.js` |
| `criar_agua` | Água com ondas, refração e espuma | `ponte/acoes/agua.js` |
| `criar_particulas` | Cria um efeito de partículas em camadas ou, com objeto, liga/ajusta partículas nele | `ponte/acoes/efeitos.js` |
<!-- acoes:fim -->
