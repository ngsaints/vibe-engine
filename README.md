<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/marca/logo-clara.svg">
    <img src="docs/marca/logo.svg" width="440" alt="Vibe Engine">
  </picture>
</h1>

<p align="center">
  <strong>Editor de jogos 3D e 2D, local, com integração nativa a agentes de IA.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/licen%C3%A7a-MIT-4c63f0?style=flat-square" alt="Licença MIT">
  <img src="https://img.shields.io/badge/plataforma-Windows-2b2f45?style=flat-square" alt="Windows">
  <img src="https://img.shields.io/badge/MCP-compat%C3%ADvel-7b5cf0?style=flat-square" alt="Compatível com MCP">
  <img src="https://img.shields.io/badge/three.js-r187-2b2f45?style=flat-square" alt="three.js r187">
</p>

<p align="center">
  <a href="https://github.com/ngsaints/vibe-engine/releases/latest"><strong>Baixar para Windows</strong></a> ·
  <a href="#instalação">Instalação</a> ·
  <a href="#recursos">Recursos</a> ·
  <a href="#integração-com-ia">Integração com IA</a> ·
  <a href="LEIA-ME.md">Manual</a> ·
  <a href="PLANO.md">Roteiro</a>
</p>

![Editor com a ferramenta de terreno](docs/imagens/terreno.jpg)

## Visão geral

O Vibe Engine é um ambiente de desenvolvimento de jogos executado inteiramente na máquina do desenvolvedor. Parte do editor do [three.js](https://threejs.org) e acrescenta o que é preciso para produzir um jogo: projetos e fases, física, terreno, iluminação, câmera, scripts e publicação.

As principais operações da interface também estão disponíveis por **MCP** (Model Context Protocol) e por linha de comando. Uma pessoa e um agente de IA trabalham sobre o mesmo projeto, com histórico e desfazer.

- **Local:** sem conta, assinatura ou envio do projeto a um servidor
- **Formatos de mercado:** GLB/glTF, FBX, texturas, HDRI
- **Convenções conhecidas:** atalhos e termos próximos aos da Unity e da Unreal

## Recursos

| Área | O que inclui |
|---|---|
| **Projetos** | Vários projetos (`.vibeproj`), cada um com fases organizadas em pastas; pacote único (`.vibe`) para backup e transferência |
| **Mundo** | Terreno com escultura, camadas de textura e recortes; planetas com gravidade radial; grama e flores pintadas com pincel; oceano com ondas de vento (FFT), reflexo, refração, espuma e vista debaixo d'água; pincel de água para lagos e rios em qualquer fase, inclusive planetas e 2D; modo 2D |
| **Renderização** | Céu atmosférico com sol e nuvens, texturas fotográficas de terreno, sombras e neblina, céu HDRI, tom de cinema, bloom, oclusão de ambiente e profundidade de campo, materiais PBR, partículas em camadas com suporte a folhas de quadros |
| **Gameplay** | Física [Rapier](https://rapier.rs), controlador de personagem, câmera em primeira pessoa, terceira, superior e lateral |
| **Animação** | Janela com linha do tempo e quadros-chave para objetos, peças, ossos e sprites; folha de sprites montada com cliques; clipes de modelos GLB e FBX (inclusive Mixamo) e movimentos prontos. A IA lê os ossos e cria animações |
| **Interface do jogo** | Menus e placar editados visualmente, com modelos prontos, botões que agem sem script, aparência livre e objetos 3D clicáveis |
| **Scripts** | JavaScript por objeto, com modelos, receitas, autocompletar e edição dentro ou fora do editor |
| **Plugins** | Extensões do editor: ferramentas, receitas e modelos de script, ligadas e desligadas pelo usuário |
| **Publicação** | Web (ZIP para itch.io ou hospedagem própria) e executável para Windows; instalador do editor para outra máquina |

## Interface

| Menus e placar editados na própria vista | Animação por quadros-chave, inclusive de ossos |
|:---:|:---:|
| ![Editor de menus do jogo](docs/imagens/interface.jpg) | ![Janela de animação](docs/imagens/animacao.jpg) |
| **Pincel de água** | **Edição de planetas** |
| ![Lago pintado com o pincel](docs/imagens/agua.jpg) | ![Ferramenta de planeta](docs/imagens/planeta.jpg) |
| **Câmera do jogo com pré-visualização ao vivo** | **Gerenciador de projetos** |
| ![Painel de câmera](docs/imagens/camera.jpg) | ![Lista de projetos](docs/imagens/projetos.jpg) |

**Execução dentro do editor**

![Jogo em execução](docs/imagens/jogando.jpg)

## Instalação

### Instalador para Windows (recomendado)

Para usar a engine, sem instalar mais nada. Requer Windows 10 ou 11, 64 bits.

1. Abra a página da [versão mais recente](https://github.com/ngsaints/vibe-engine/releases/latest) e baixe **vibe-engine-instalar.exe**.
2. Dê dois cliques no arquivo. Como ele ainda não tem assinatura digital, o Windows pode avisar: clique em **Mais informações** e em **Executar assim mesmo**.
3. Ao terminar, o editor abre em uma janela própria nas distribuições desktop. Depois, use o atalho **Vibe Engine** na Área de Trabalho ou no menu Iniciar.

O instalador leva o editor, as bibliotecas e o Node.js, não pede senha de administrador e instala em `%LOCALAPPDATA%\Programs\VibeEngine`.

| Tarefa | Como fazer |
|---|---|
| **Fechar** | Aguarde o aviso de salvamento e feche a janela do editor. Se abriu pelo terminal, encerre também o servidor com Ctrl+C. |
| **Atualizar** | Rode o instalador da versão nova. Os projetos são mantidos |
| **Desinstalar** | Apague a pasta de instalação e os dois atalhos. Os projetos ficam em `projetos`, dentro dela: copie antes |

### Pelo código-fonte

Para quem quer alterar a engine. Requer [Node.js](https://nodejs.org) 22 ou superior e [Git](https://git-scm.com).

```powershell
git clone https://github.com/ngsaints/vibe-engine.git
```

Execute **Abrir Editor.bat**, dentro da pasta criada. Na primeira execução as dependências são instaladas (requer internet).

### Aplicativo desktop para Windows

O editor usa Tauri 2 com WebView2 e o mesmo servidor local do MCP. O atalho abre
`VibeEngine.exe`. Mantenha o executável junto à pasta da engine. Para abrir no
navegador, execute `npm run editor` na raiz do código-fonte.

Para compilar no Windows, instale Rust, as ferramentas C++ do Visual Studio e
WebView2 conforme os [pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/).
Execute `npm ci` e `npm run desktop` antes de gerar o instalador. O gerador inclui
`VibeEngine.exe` quando presente. Sem esse arquivo a distribuição usa o navegador.
O jogador não precisa instalar Tauri para rodar jogos exportados.

### Primeiros passos

O editor abre em `http://127.0.0.1:5178/editor/`, já com um jogo de exemplo: aperte **Jogar**, siga o caminho, junte os cristais e atravesse o portal até o planeta. Mantenha a janela do servidor aberta durante o uso. Rode uma cópia de cada vez: todas usam o mesmo endereço.

## Integração com IA

As ações do editor são declaradas em um registro único, que gera o servidor MCP e a linha de comando. Há mais de 40, cobrindo cena, fases, terreno, água, vegetação, física, câmera, scripts, testes automáticos e publicação. A IA recebe um guia curto ao conectar, lê a cena em formato resumido e faz várias mudanças numa chamada.

1. Copie `.mcp.exemplo.json` para `.mcp.json` e ajuste o caminho, ou use a configuração exibida no botão **MCP** do editor.
2. Abra um assistente compatível com MCP, como o Claude Code, na pasta do projeto.
3. Descreva a tarefa. Por exemplo: *"Crie uma fase com terreno montanhoso ao entardecer e câmera em terceira pessoa."*

Pelo terminal:

```powershell
node cli.mjs ajuda
```

O acesso da IA pode ser desligado a qualquer momento pelo botão **MCP**.

### Scripts

Para dar comportamento a um objeto, clique em **Scripts**, na barra do topo, e em **Novo script**. Dentro do editor de código, o botão **Guia** mostra as funções disponíveis e receitas prontas para inserir. O editor de código completa `jogo`, `scene`, `this` e o three.js enquanto você digita, e há tipos (`.d.ts`) para o VS Code. A referência completa, para você e para a IA, está em [docs/SCRIPTS.md](docs/SCRIPTS.md).

### Plugins

O botão **Plugins**, na barra do topo, liga extensões do editor: ferramentas, receitas para o Guia e modelos de script. Há um plugin de exemplo em `plugins/exemplo-estatisticas`, e o guia para criar o seu está em [docs/PLUGINS.md](docs/PLUGINS.md). Plugins rodam código dentro do editor: ligue só os de origem confiável.

## Arquitetura

```
Agente de IA (MCP)  ─┐
                     ├─>  servidor local  ─>  editor no navegador  ─>  projetos/
Terminal (CLI)      ─┘
```

O [MAPA.md](MAPA.md) indica onde fica cada parte do código. Antes de enviar uma alteração, rode `node verificar.mjs`.

## Estado do projeto

Em desenvolvimento ativo. Próximos itens: áudio na cena, controles de toque, texturas PBR completas, mapa de altura e publicação para Android e iOS. Detalhes no [PLANO.md](PLANO.md).

## Contribuir

Contribuições são bem-vindas: relatos de problemas, ideias, testes, documentação e código. Leia o [guia de contribuição](CONTRIBUTING.md) e o [Código de Conduta](CODE_OF_CONDUCT.md). Para relatar uma vulnerabilidade, veja o [SECURITY.md](SECURITY.md).

## Segurança

O servidor aceita conexões apenas da própria máquina. Os scripts de um jogo são executados dentro do editor: **abra somente projetos de origem confiável**.

## Créditos

| Componente | Licença |
|---|---|
| [three.js](https://github.com/mrdoob/three.js), em `vendor/three`, com alterações listadas no MAPA | MIT |
| [Rapier](https://rapier.rs) | Apache-2.0 |
| [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) e [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | MIT |
| [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk) e [zod](https://github.com/colinhacks/zod) | MIT |
| [fflate](https://github.com/101arrowz/fflate) | MIT |
| Texturas de terreno do [Poly Haven](https://polyhaven.com), em `ponte/texturas` | CC0 |

## Licença

Distribuído sob a licença [MIT](LICENSE). Componentes de terceiros mantêm as próprias licenças.
