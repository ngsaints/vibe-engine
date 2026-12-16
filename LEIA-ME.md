# Vibe Engine

Editor oficial do Three.js (r187, licença MIT) rodando na sua máquina, salvando em pasta e ligado à IA.

## Abrir

Use o atalho **Vibe Engine** ou dê dois cliques em **Abrir Editor.bat**. A versão desktop abre uma janela Tauri com WebView2. O servidor roda em segundo plano em http://127.0.0.1:5178/editor/. Na versão para navegador, mantenha a janela do servidor aberta.

## Botões do topo

| Botão | Faz |
|---|---|
| **Fases** (nome da fase) | Cria, abre, ordena e organiza as fases em pastas |
| **▶ Jogar** | Roda o jogo. Parar: o mesmo botão ou `Esc` |
| Ícone de janela ao lado do Jogar | Joga em uma janela pop-up ou em nova guia |
| **Conteúdo** | Navegador de arquivos: importe e arraste para a cena |
| **Interface** | Menus e placar do jogo (ver abaixo) |
| **Animação** | Linha do tempo para animar o objeto selecionado (ver abaixo) |
| **Atalhos** | Lista dos atalhos estilo Unreal |
| Ícone de meio círculo | Alterna entre **modo claro** e **modo escuro**; a escolha fica lembrada (na primeira vez, segue o sistema) |
| **MCP** | Liga ou desliga a IA, mostra a configuração e as últimas mudanças |

A barra de baixo, com **▶ ❚❚ ■**, é o player de animações: ela só aparece quando o objeto selecionado tem animação própria (um personagem GLB ou FBX). Para rodar o jogo, use **Jogar**, no topo.

## Exemplo

Aperte **▶ Jogar**: as setas ou `WASD` movem o robô e `Espaço` pula. A parede segura, as caixas caem e podem ser empurradas, a moeda gira.

## Fases

Clique no nome da fase no topo. **Nova fase** cria uma com chão e luzes. Clique abre, arraste ordena, `⋯` renomeia, move para pasta, duplica, define a inicial ou exclui (com cópia nos backups).

**Jogar** começa pela fase aberta. Nos scripts:

```js
jogo.irPara('fase-2');    // pelo id ou pelo nome
jogo.proxima();           // segue a ordem da lista
jogo.reiniciar();
jogo.dados.pontos = 10;   // continua valendo na fase seguinte
```

## Texturas

Arraste uma imagem (PNG, JPG, WEBP) do computador para o **Conteúdo** e depois para cima de um objeto: escolha **Textura**. Ou selecione o objeto e, no painel, **Textura > Importar imagem do computador**. Há três usos: **cor** (a foto da superfície), **relevo** (mapa normal, o azulado) e **rugosidade** (o que brilha ou é fosco). **Repetir** controla quantas vezes a imagem se repete.

## Conteúdo

Tudo o que você importa fica em `assets/` dentro do projeto, vale para todas as fases dele e aparece separado em **Modelos**, **Texturas**, **Céus**, **Fontes** e **Sons**.

## Guardar, mandar e abrir projetos

Um **projeto** é um jogo (por exemplo, "Mario Galaxy"); uma **fase** é um nível dentro dele. Cada projeto tem a própria pasta em `projetos/`, com um arquivo `.vibeproj`, e o editor salva nela sozinho. O botão com o nome do projeto, no topo, abre a lista de projetos: criar, abrir, renomear e excluir (a pasta vai para `projetos/.lixeira`).

| File | O que faz |
|---|---|
| **Novo projeto** | Cria outro jogo, em pasta própria; os demais não mudam |
| **Abrir projeto** | Mostra a lista de projetos |
| **Salvar** | Grava na pasta (já acontece sozinho) |
| **Importar projeto** | Cria um projeto a partir de um arquivo `.vibe` |
| **Exportar projeto** | Baixa o jogo inteiro num `.vibe` |
| **Nova fase** | Acrescenta um nível ao jogo aberto |
| **Importar arquivos** | Leva ao Conteúdo: GLB, GLTF, FBX, PNG, JPG, WEBP, HDR, EXR, TTF, OTF, WOFF, MP3, OGG, WAV |
| **Exportar fase como** | Só a fase aberta, em GLB, OBJ, STL e outros, para usar em outros programas |

No `.vibe` vão todas as fases, os scripts e os arquivos importados. Backups, histórico e a chave da IA ficam de fora.

**Importar projeto** mostra o que há no arquivo antes de criar o projeto. Um projeto traz códigos que rodam no seu editor: abra só os de quem você confia. Quem receber o arquivo precisa deste editor para abrir; ele ainda não é um jogo publicado para o jogador.

## Mudar o nome da pasta do editor

**Renomear pasta.bat** troca o nome desta pasta para o do editor (ex.: `VibeEngine`). Feche o Claude Code antes. Ele pergunta antes de fechar o editor, ajusta o `.mcp.json` e leva as anotações do Claude sobre o projeto. Se a pasta estiver em uso, nada muda.

## Instalar o editor em outro computador

**File > Instalar em outro PC** cria `instalador/<editor>-instalar.exe`, com o editor, as bibliotecas e o Node: no outro computador, dois cliques e abre. Instala na pasta do usuário (sem senha de administrador) e cria atalhos na Área de Trabalho e no menu Iniciar. Dá para levar o projeto aberto junto. Rodar um instalador novo por cima atualiza o editor e não toca nos projetos que já estão lá (feche o editor antes). Não é preciso internet; só Windows 10 ou 11.

## Levar para outro computador

1. No computador atual: **File > Exportar projeto** gera um arquivo `.vibe` com tudo (fases, scripts e arquivos importados).
2. No outro, com o editor aberto: **File > Importar projeto** e escolha o `.vibe`.

O `.vibeproj` fica dentro da pasta do projeto e sozinho não leva os arquivos. O outro computador precisa do editor: use o instalador acima.

## Foto e vídeo do jogo

Menu **Render**: **Foto do jogo** salva um PNG e **Vídeo do jogo** grava alguns segundos (MP4 ou WebM, conforme o navegador), pela câmera do jogo ou pela vista de agora. Saem com tudo o que aparece ao Jogar. Durante a gravação dá para controlar o personagem pelo teclado; trocar de fase no meio não é suportado.

## Publicar para quem vai jogar

**File > Publicar jogo** (a IA usa a ação `publicar`). Sai em `publicado/`, dentro do projeto:

| Destino | Sai | Como usar |
|---|---|---|
| **Web** | `<jogo>-web.zip` e a pasta `web/` | No itch.io, envie o ZIP e marque "This file will be played in the browser". Precisa estar num site: abrir o `index.html` com dois cliques não funciona |
| **Windows** | `<jogo>.exe` | Dois cliques. Usa o Edge, que já vem no Windows, e o compilador do próprio Windows: nada para instalar. Sem assinatura digital, em outro computador o Windows pode pedir "Mais informações > Executar assim mesmo" |

**A publicação já sai otimizada, sem perda de qualidade:** malhas e animações vão na precisão que a placa de vídeo usa, a física vai como arquivo `.wasm`, o código do motor vai sem os blocos de documentação e os arquivos do Conteúdo que nenhuma fase cita ficam de fora (a janela mostra quais). Se um script seu monta o caminho de um arquivo da pasta `assets` por conta própria, todos vão junto.

Android e iOS ainda não: ver `PLANO.md`. No celular também faltam os controles de toque.

## Primeira abertura

Uma instalação nova abre o **Primeiro jogo**: a fase **Vale** (caminho, cristais para juntar e um portal) e a fase **Planeta**. Serve para experimentar; pode ser apagado depois de criar outro projeto.

## Planeta

**Fases > Nova fase > Planeta: andar em volta** (ou **Terreno > Nova fase de planeta**) cria uma fase pronta para jogar, como em Super Mario Galaxy: o personagem anda em volta da bola, pula, desvia de árvores e pega as gemas. A câmera acompanha e, arrastando o mouse, gira em volta.

Com o painel **Terreno** aberto numa fase dessas dá para subir, descer, suavizar, aplanar e pintar o planeta, mudar o raio, gerar outro relevo (liso, colinas, montanhas, crateras) e criar um segundo planeta (o personagem é puxado pelo mais próximo). Modelos e imagens arrastados do Conteúdo já ficam em pé; **End** assenta o objeto selecionado. Uma textura de planeta em formato mapa-múndi (2:1) pode ser arrastada sobre ele.

## Iluminação

Botão **Luz**: escolha **Amanhecer, Dia, Entardecer, Noite, Nublado** ou **Espaço**. Céu, sol, sombras e neblina entram juntos. Amanhecer, Dia, Entardecer e Nublado têm céu calculado pela física da atmosfera, com disco do sol e nuvens, que muda com a direção e a altura do sol. Ajuste direção e altura do sol, intensidade e neblina em tempo real. **Lâmpada** e **Tocha** acrescentam luzes no centro da vista. No jogo, as sombras acompanham o personagem principal.

**Espaço** e **Noite** têm Via Láctea, nebulosas discretas e milhares de estrelas.

**Pela IA:** copie a imagem para a pasta `assets` do projeto (a ação `situacao` diz onde fica) e peça `configurar_iluminacao` com `ceu: "meu-ceu.hdr"`; `ceu: ""` volta ao céu do clima e `giroCeu` vira o panorama.

**Céu próprio:** em Luz > Céu, use **Importar céu** com uma imagem 360°: HDRI (**.hdr** ou **.exr**, o padrão da Unity e da Unreal) ou panorama PNG/JPG na proporção 2:1. Ele aparece no fundo, ilumina e reflete nos objetos; **Giro do céu** vira o panorama. No Conteúdo, os HDRIs ficam na aba **Céus** (dois cliques aplicam). Sites como o Poly Haven oferecem HDRIs gratuitos (CC0). A direção do sol não é lida da imagem: ajuste no controle para a sombra combinar.

**Efeitos visuais** (no mesmo painel, valem por fase):

- **Bloom**: brilho que vaza em volta de luzes e materiais que brilham.
- **Oclusão de ambiente**: escurece de leve cantos e pontos de contato, e dá peso aos objetos.
- **Desfoque do fundo** (profundidade de campo): como uma lente de câmera. Com **Foco** em 0, o nítido acompanha o personagem principal.

O visor **Ao vivo** do painel mostra o resultado; no editor eles só aparecem ao **Jogar** e no jogo publicado. Efeitos pedem mais da placa de vídeo: em máquina fraca, deixe em 0. Precisam do renderizador WebGL (o padrão) e, na vista 2D, só o bloom vale.

## Scripts

Botão **Scripts** no topo: lista os scripts da fase por objeto. **Novo script** parte de um modelo pronto (girar, item coletável, porta para a próxima fase, inimigo que persegue, ação por tecla ou em branco). Clique abre o código.

## Menus e placar (interface do jogo)

O equivalente ao **Canvas** da Unity ou ao **UMG** da Unreal. Botão **Interface** no topo, escolha um modelo pronto e aperte **Jogar**:

| Modelo | O que vem |
|---|---|
| **Principal** | Menu principal com o nome do jogo, **Jogar** e **Sair**. O jogo espera até apertar Jogar |
| **Pausa** | **Continuar**, **Reiniciar a fase** e **Voltar ao começo**. Abre com a tecla ou com um botão **Pausar** |
| **Placar** | Pontos, barra de vida e botão **Pausar** |
| **Vazia** | Uma tela em branco para montar do seu jeito |

**Vira um objeto?** Sim. Cada **tela** (um menu ou o placar) é um objeto da lista **Scene**, e os itens (**Painel, Texto, Botão, Imagem, Barra**) ficam dentro dela. Dá para renomear, duplicar (`Ctrl+D`), excluir, desfazer e pôr script, como em qualquer objeto. Painéis podem ter itens dentro. As telas valem para a fase em que estão.

**Editar:** selecione um item e a vista mostra uma moldura com a tela do jogo. Arraste para mover e puxe o quadradinho do canto para mudar o tamanho. **Preso em** (âncora) diz de que canto ou lado o item mede a distância, e o conjunto cresce ou encolhe com a tela. Em **Prévia** veja em computador, tablet ou celular em pé.

**Botões sem script.** Em **Ao clicar**: Jogar / continuar, Ir para uma fase, Próxima fase, Reiniciar a fase, Abrir uma tela, Fechar uma tela, Pausar, Voltar ao começo do jogo e Sair. **Sair** fecha o jogo no `.exe` e na janela de teste; na versão Web o botão não aparece. **Reiniciar** pelo botão devolve os dados (pontos etc.) a como estavam no começo da fase e não repete o menu já fechado.

**Textos e barras com valores.** `Pontos: {pontos}` mostra `jogo.dados.pontos`; `{vida:100}` mostra 100 enquanto não houver valor; `{fase}` é o nome da fase. A **Barra** lê uma chave de `jogo.dados` (ex.: `vida`, máximo 100). O script modelo **Item coletável** já soma em `pontos`.

**Cada tela:** **Aparece ao começar**, **Pausa o jogo** (scripts, física e animações esperam), **Escolher no teclado** (setas e `Enter` escolhem os botões) e **Tecla que abre**. Com a tecla **Esc ou P**: no editor e na janela de teste o `Esc` para o jogo, então use `P`; no jogo publicado valem as duas.

Em scripts:

```js
jogo.abrir('pausa');   jogo.fechar('pausa');   jogo.pausar();   jogo.pausado
jogo.aoClicar('botao_comprar', () => { jogo.dados.moedas -= 5; });   // dentro de init()
jogo.dados.vida = 60;                       // a barra e os textos acompanham
scene.getObjectByName('titulo').userData.ui.texto = 'Fim';
this.visible = false;                       // num script do item: esconde
```

### Personalizar: os modelos são só o começo

A árvore é livre: qualquer item entra em qualquer tela ou dentro de outro (**Dentro de**, ou arrastando na lista **Scene**), e **Para trás / Para frente** decide quem fica por cima. Em **Aparência**, no painel:

| O quê | Opções |
|---|---|
| **Texto** | Fonte (prontas ou um arquivo **TTF, OTF, WOFF** seu), tamanho, peso, alinhamento |
| **Cores e forma** | Cor do fundo, do texto e da borda, opacidade, cantos arredondados, espessura da borda |
| **Imagens próprias** | Item **Imagem**, ou **Imagem de fundo** em painéis e botões, com **Bordas fixas (9-slice)** para a moldura não esticar |
| **Estados do botão** | Cor e imagem sob o ponteiro e ao apertar, e **Desativado** |
| **Reaproveitar** | **Usar esta aparência nos outros botões** da mesma tela |

**CSS próprio (avançado):** selecione a tela e escreva CSS de verdade, com animações, transições e o que mais quiser. Selecione itens por `#nome`, pelo tipo (`.botao`, `.texto`, `.painel`, `.barra`, `.imagem`) ou pela **Classe CSS** que você der. O que você escreve vence a aparência pronta e não mexe no editor.

```css
#titulo { letter-spacing: 8px; text-transform: uppercase; }
.botao:hover { scale: 1.05; }
#painel_loja { background: url(asset:madeira.png) center / cover; }
```

**HTML e script:** `jogo.elemento('nome')` devolve o elemento do item, para pôr o conteúdo que quiser:

```js
function init() {
	const ficha = jogo.elemento('ficha');   // um painel da tela
	ficha.innerHTML = '<b>Inventário</b>';
	ficha.addEventListener('pointerdown', () => jogo.dados.aberto = true);
}
```

Nas fotos e nos vídeos o CSS e o HTML aparecem, mas sem as animações do seu CSS e sem o desfoque atrás dos painéis; arquivos de fora (endereços da internet) também não.

**Menu 3D:** monte o menu com objetos da própria cena (texto 3D em **Add**, formas, modelos, sprites). Selecione um deles e, no painel do objeto, em **Clique no jogo**, escolha a ação (ex.: **Ir para uma fase**). Ao jogar, o objeto cresce de leve sob o mouse e reage ao clique ou toque. Para um menu em fase separada, crie a fase "Menu", defina-a como **inicial** e deixe a câmera **Fixa**.

**Foto, vídeo e publicação** saem com a interface; no menu **Render** dá para deixá-la de fora.

**Pela IA:** `configurar_interface` (modelo pronto, itens pelo nome, `ajustes` da tela com `css`, ou `objeto` + `acao` para o clique 3D); `testar_jogo` aceita `clicar: ["botao_jogar"]` e `ver_tela` aceita `tela`.

## Botão direito

Na lista **Scene** e na vista: focar, renomear, duplicar, novo script, **agrupar** (o objeto vira filho de um grupo novo, parado no mesmo lugar), **desfazer o grupo** (aparece nos grupos e nos modelos importados, e solta o que está dentro), copiar para a IA, animar, personagem principal, física, assentar e excluir. Com vários objetos escolhidos: agrupar, desagrupar, copiar para a IA e excluir todos. Na câmera: configurar ou fixar a vista. No chão ou no vazio: adicionar objetos ali, ou escolher e excluir o próprio chão ou terreno. O menu do navegador não aparece junto; só os campos de texto mantêm o menu normal (copiar e colar).

## Câmera

Escolha o **personagem principal** na janela da Câmera, ou no painel do objeto. O **visor ao vivo** mostra o que o jogador vai ver enquanto você ajusta.

Botão **Câmera**: **Do editor** (padrão), **Fixa** (salva a vista de agora), **3ª pessoa**, **1ª pessoa**, **De cima** ou **Lateral**. Escolha quem seguir, a distância e a altura. Em 3ª e 1ª pessoa, arraste com o mouse para olhar em volta; o controle pronto anda na direção da câmera. É uma câmera por fase.

## Terreno

Botão **Terreno**: crie com relevo pronto, esculpa com **Subir, Descer, Suavizar, Aplanar, Pintar, Furar, Tapar** (segure o botão esquerdo) e amplie cada lado. O terreno já tem colisão. O pincel vai de 25 cm a 20 m de raio; **Mais detalhe** divide as células de um terreno antigo.

Cavernas: este tipo de terreno (mapa de altura, como na Unity e na Unreal) não faz teto. Use **Furar** e encaixe um modelo de caverna ou túnel.

Ele já vem com **camadas de textura** fotográficas (PBR, com relevo e brilho; do Poly Haven, uso livre CC0): grama com falhas de terra, areia nas baixadas, pedra nas encostas e neve no alto. Elas se misturam pelas frestas e não mostram repetição ao longe. Clique numa camada na paleta e pinte. **Auto** devolve a escolha automática. Dá para trocar a imagem de cada camada por uma sua (clique na camada > **Usar minha imagem**, ou solte a imagem em cima dela) e ajustar o tamanho da repetição. Prefira imagens sem emenda ("seamless") de 1K ou 2K; o mapa de **cor** é o que entra na camada.

## 2D

O botão **3D / 2D** alterna a vista; o modo fica salvo na fase. Em **Fases > Nova fase > 2D: plataforma pronta** vem um jogo de plataforma para testar. No modo 2D o botão direito arrasta a vista.

## Animação: linha do tempo e quadros-chave

Como a janela **Animation** da Unity. Selecione um objeto e clique em **Animação** no topo (ou **Animar este objeto** no painel, ou no botão direito).

1. Com o cursor vermelho em **0**, clique em **Chave** (ou tecla **K**).
2. Leve o cursor para outro tempo, por exemplo **1,00**.
3. Mova, gire ou aumente o objeto com as alças (`Espaço` troca a alça). A chave é gravada sozinha (**Gravar sozinho**).
4. **Tocar** mostra o resultado. Arraste os losangos para mudar o tempo; `Delete` apaga a chave escolhida. `Ctrl+Z` desfaz.

Em **Toca quando** escolha **Sempre (parado)**, **Andando**, **Correndo**, **Pulando** (para o personagem) ou **Só por script**. Há **Duração**, **Repetir** (ou uma vez só) e **Passagem** reta ou suave.

| O objeto é | Dá para animar |
|---|---|
| **Modelo com esqueleto** (GLB/FBX do Mixamo ou do Blender) | Cada osso: escolha na lista à esquerda e gire. As animações que vieram no arquivo também aparecem |
| **Montado em peças** (porta, robô, máquina) | Cada peça |
| **Uma peça só, sem ossos** | O objeto inteiro. Para dobrar braços e pernas ele precisa de esqueleto antes: auto-rig do Mixamo ou Blender |
| **Sprite (2D)** | Aba **Quadros**: informe colunas e linhas da folha e clique no primeiro e no último desenho. Aba **Movimento**: posição, tamanho e giro por quadros-chave |

**2D ou 3D?** No 3D o que se move são o objeto, as peças ou os ossos. No 2D há dois jeitos, que podem andar juntos: a **folha de sprites** (vários desenhos mostrados em sequência, como um desenho animado) e os **quadros-chave**, que deslocam o desenho pela tela.

A animação do **objeto inteiro** é relativa: se você mudar o objeto de lugar, ela vai junto. No instante 0, mover o objeto muda o lugar dele; depois de 0, grava a chave. Com a janela aberta o arquivo continua guardando a pose de descanso.

Em scripts: `this.userData.animacao.tocar = 'abrir';` (`null` volta ao automático).

**Pela IA:** `editar_animacao` só com o objeto lista peças, ossos e animações; com `nome` e `chaves` (`{ parte, t, posicao, rotacao, escala }`, somados à pose atual) cria ou altera.

## Animações, movimentos, partículas e gravidade

Tudo no painel do objeto selecionado:

| Item | Como funciona |
|---|---|
| **Controle: Teclado (pronto)** | Personagem anda com setas/WASD, corre com Shift e pula com Espaço, sem script |
| **Animações do modelo** | Escolha qual toca parado, andando, correndo e pulando: a troca é automática |
| **Sprite com controle** | Usa sozinho as animações chamadas parado, andando, correndo e pulando |
| **Movimento pronto** | Girar, flutuar, ir e voltar, pulsar. Objeto fixo que se move vira plataforma móvel |
| **Partículas** | Menu **Efeitos**: fogo, fumaça, chuva, neve, faísca, magia, poeira, explosão, confete (ver abaixo) |
| **Gravidade** | Da fase: **Fases > Ajustes desta fase**. De um objeto: campo **Gravidade (x)** |

## Partículas

Cada efeito pronto soma camadas (o fogo, por exemplo, tem chamas, brasas, clarão e fumaça). No painel do objeto: **quantidade, tamanho, velocidade, brilho, cor** e, em fogo, magia e explosão, a **luz do efeito**, que ilumina em volta ao Jogar (até 4 por fase; objeto que já tem uma lâmpada não ganha outra). Com **Bloom** ligado no painel Iluminação, fogo, faíscas e magia brilham.

**Efeito próprio:** use **Importar imagem do efeito** com um PNG de fundo transparente. Se for uma folha de quadros (sprite sheet / flipbook, como na Unity), informe **colunas** e **linhas**: os quadros tocam durante a vida de cada partícula. O tipo escolhido dá o movimento; a imagem, a aparência. **Mistura: Brilho** soma luz (fogo, energia); **Normal** cobre o fundo (fumaça, folhas).

Explosão e confete disparam uma vez ao começar; para repetir, num script: `this.userData.particulas.estourar = true`. Precisam do renderizador WebGL (o padrão).

## Grama e flores

No painel **Terreno**, em **Vegetação**: **Cobrir de grama** planta onde a textura é grama (fora da terra, das encostas e da água) e **Espalhar flores** faz manchas coloridas. Com os pincéis **Grama**, **Flores** e **Arrancar** você pinta à mão, como o *Paint Details* da Unity. Ajuste altura, densidade, vento e cores. **Usar minha imagem de tufo** troca o desenho da grama por um PNG de fundo transparente.

A vegetação recebe a luz, a sombra e a neblina da fase (a sombra só aparece ao Jogar), balança ao vento e some depois de 70 m. Não tem colisão e ainda não se curva quando o personagem passa. Só em terreno, não em planeta. A IA usa a ação `plantar_vegetacao`.

## Água

No painel **Terreno**, botão **Adicionar água** (a IA usa a ação `criar_agua`). Para fazer um lago, cave o terreno e ajuste o **nível** da água. Estilos prontos: **Lago, Mar, Tropical** e **Pântano**; no painel do objeto você muda tamanho, cores, ondas, velocidade, espuma e transparência. Em **Qualidade: Alta** (o padrão) as ondas são movidas por vento e calculadas na placa de vídeo (o método FFT dos oceanos de cinema), com espuma nas cristas, brilho do sol, luz atravessando a onda, reflexo da paisagem, fundo distorcido que some na profundidade e luz desenhada no chão. O controle **Ondas** é a força do vento; num lago pequeno as ondas ficam curtas sozinhas. Para um mar, crie a água com 200 a 400 m de largura. Em máquina fraca use **Leve**: quatro ondas simples e reflexo só do céu.

**Oceano no planeta:** com um planeta na cena, o painel **Terreno** mostra **Adicionar oceano**. A água envolve a bola, enche o que estiver abaixo do **nível do mar** e acompanha o pincel: cavou, encheu. Pela IA, `criar_agua` com `objeto` = planeta (e `remover` para tirar). No planeta não há reflexo da paisagem, só do céu.

**Debaixo d'água:** quando a câmera mergulha numa água plana de qualidade Alta, a vista muda: a cor some com a distância, feixes descem da superfície, a luz dança no chão e, olhando para cima, o céu aparece numa janela redonda. Não vale no planeta nem no 2D.

**Tom de cinema:** em **Luz > Efeitos visuais** (ou `cinema` em `configurar_iluminacao`) liga a curva de cor de filme. Com um pouco de **Bloom**, o rastro do sol na água brilha. Aparece ao Jogar e na prévia do painel.

Os painéis têm um **x** no canto de cima, e abrir um painel grande fecha os outros. Ao criar um terreno numa fase básica, o chão plano sai junto (Ctrl+Z desfaz). Ao trocar de fase, a nova é preparada antes de aparecer, sem congelar a tela.

**Modo livre:** aperte **V** (ou o botão **Modo livre**, no canto da vista) para voar pela fase com **W A S D**, **E/Q** para subir e descer, Shift para correr e a roda para a velocidade; arraste para olhar. **Controle (joystick)** funciona direto, sem ligar nada: analógico esquerdo anda, direito olha, gatilhos sobem e descem, LB/RB mudam a velocidade.

**Velocidade do voo:** o controle **Velocidade**, ao lado do botão **Modo livre**, vai de 0,5 a 5000 m/s (a roda do mouse também muda, e vale em qualquer tipo de fase, inclusive 2D). Em **Auto** (o padrão) ela cresce sozinha quanto mais longe você está do cenário, boa para atravessar um planeta ou o espaço; mexer na barra fixa o valor, que fica guardado, e **Auto** volta ao automático.

**Selecionar vários, agrupar e desfazer:** **Shift + arrastar** desenha uma caixa de seleção, como nos programas de CAD: da esquerda para a direita escolhe só o que cabe inteiro dentro; da direita para a esquerda (caixa pontilhada), tudo o que ela toca. **Shift + clique** soma ou tira um objeto, **Ctrl+A** escolhe todos e **Delete** apaga os escolhidos. **Ctrl+G** agrupa os escolhidos, com a base do grupo como ponto de apoio, e **Ctrl+Shift+G** desfaz o grupo. Luzes, câmeras, terreno, planeta, personagem principal e objetos com física ainda não entram em grupo, porque a física e a luz só valem para o que está solto na fase. Na caixinha de ferramentas, no canto da vista, ficam os botões **Desfazer**, **Refazer**, **Agrupar**, **Desagrupar** e **Copiar para a IA**.

**Copiar para a IA:** com um objeto escolhido, **Alt+C** (ou o último botão da caixinha) copia o nome, o tipo, onde ele está dentro da fase, a posição, a rotação, a escala, os scripts e o id. Cole na conversa para a IA saber exatamente de qual objeto você fala. A IA também vê o que você escolheu: a ação `ver_cena` mostra `selecionado` e, com vários, `selecionados`.

**Pincel de água:** no painel **Terreno**, em **Água com pincel**, escolha **Pintar água** e arraste na vista; **Secar** apaga. Vale em qualquer fase: no terreno e no planeta o leito é cavado (ajuste a **Fundura**) e passar o pincel por um caminho faz um rio; num chão plano fica uma poça rasa; nas fases 2D a água é pintada de lado. Cada traço é um único desfazer. Pela IA: `criar_agua` com `pintar` (lista de pontos), `fundura` e `apagar`.

Limites: ainda não há nado nem objetos boiando (o personagem anda pelo fundo), não há vista de baixo d'água, e na vista 2D vale a versão leve. A água se seleciona clicando nela na vista (e arrasta-se com a alça de mover); na água pintada o clique só vale onde há água. O botão **Pintar água com o pincel**, no fim do painel **Terreno** e no painel da própria água, abre o pincel. Precisa do renderizador WebGL.

## Mixamo

1. No Mixamo, baixe o personagem em **FBX, With Skin**, e arraste para o **Conteúdo** e depois para a cena.
2. Baixe cada animação **do mesmo personagem** em **FBX, Without Skin**. Dê nomes como `parado.fbx`, `andando.fbx`, `correndo.fbx`, `pulando.fbx`.
3. Selecione o personagem e arraste cada arquivo para a cena. Os estados são reconhecidos pelo nome.

## Física e sprites

Selecione um objeto: o painel à esquerda mostra **Física** (fixo, dinâmico, personagem). Para uma folha de sprites, informe colunas, linhas, quadros por segundo e animações (`andar:0-3, pular:4-5`).

Em scripts:

```js
this.userData.fisica.noChao          // personagem está no chão?
this.userData.fisica.pular = 5;      // pula
this.userData.sprite.atual = 'andar'; // troca a animação
```

## Onde fica cada projeto (`projetos/<nome>/`)

| Item | Conteúdo |
|---|---|
| `<nome>.vibeproj` | Nome do jogo, lista, ordem e pastas das fases, e qual é a inicial |
| `fases/<id>/cena.json` | Cena, objetos, materiais e modelos importados da fase |
| `fases/<id>/scripts/` | Um arquivo `.js` por script. Pode editar por fora: o editor recebe a mudança |
| `assets/` | Modelos, imagens e sons do navegador de conteúdo |
| `backups/` | Cópias anteriores da cena e dos scripts |
| `historico-ia.jsonl` | O que a IA ou a linha de comando mudaram |

## IA e linha de comando

O arquivo `.mcp.json` registra o servidor `vibe-engine`: abra uma sessão do Claude Code nesta pasta.
A IA precisa do editor aberto. Só uma aba fica ativa por vez (a última aberta).

```
node cli.mjs ajuda
node cli.mjs ver_cena
```

Ao conectar, a IA recebe um guia curto de como trabalhar. `ver_cena` responde um resumo (detalhe de um objeto sob pedido), `executar_lote` faz várias mudanças numa chamada e campo errado volta com a lista do que é aceito. Quem mexe no código confere com `node testes/mcp.mjs`, que monta uma fase pelo MCP num editor de teste.

## Mudar o editor

Veja **MAPA.md**. Depois de mudar código: `node verificar.mjs`

## Limites atuais

- Animação: não há editor de curvas, eventos no meio do clipe nem criação de esqueleto (auto-rig); a aba Quadros do sprite usa intervalos seguidos de quadros.

- Interface do jogo: caixa de texto, lista com rolagem e afins não têm item pronto (dá para montar por script com `jogo.elemento`). Controles de toque (analógico e botão de pulo) ainda não existem.

- **File > Publish** (exportar o jogo) ainda não leva física nem animação de sprite.
- Física só em objetos direto na raiz da cena: caixa, esfera, cápsula ou a malha do terreno.
- Personagem em cima de plataforma móvel não é carregado por ela.
- Importação de FBX do Mixamo ainda não foi testada com um arquivo real.
- Modelos animados grandes deixam o arquivo da fase pesado.
- No terreno, uma textura aplicada em **Cor** cobre as camadas.
- Texturas ficam embutidas no arquivo da fase.
- Sons entram no Conteúdo, mas ainda não vão para a cena.
- Sem editor visual de lógica (tipo Blueprints).
- Cada fase tem os próprios scripts; ainda não há objetos ou scripts compartilhados entre fases.
- Não edite `cena.json` por fora com o editor aberto: ele será sobrescrito.
- O histórico de desfazer não é mantido ao recarregar a página.
- Modelos importados ficam dentro de `cena.json`, que cresce com eles.
- A exportação com compressão Draco ainda baixa um componente da internet. O uso sem internet não foi testado.
- Scripts rodam no seu navegador: não dê Play em projetos de origem desconhecida.
