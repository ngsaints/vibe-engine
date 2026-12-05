# Vibe Engine

Editor local de jogos 3D e 2D, feito para criar junto com uma IA: o que se faz na interface também se faz por **MCP** e por linha de comando. Roda no seu computador, sem conta e sem assinatura.

Construído sobre o editor do [three.js](https://threejs.org), com atalhos e termos familiares a quem vem da Unity ou da Unreal.

![Editor com o painel de terreno aberto](docs/imagens/terreno.jpg)

## Imagens

| Câmera do jogo, com visor ao vivo | Planetas em que se anda em volta |
|---|---|
| ![Painel da câmera](docs/imagens/camera.jpg) | ![Painel do planeta](docs/imagens/planeta.jpg) |

| Jogando dentro do editor | Um projeto para cada jogo |
|---|---|
| ![Jogo rodando](docs/imagens/jogando.jpg) | ![Lista de projetos](docs/imagens/projetos.jpg) |

## O que já faz

- **Projetos e fases:** cada jogo em sua pasta (`.vibeproj`), com várias fases, pastas e ordem
- **Mundo:** terreno com pincel, camadas de textura e furos para cavernas; planetas com gravidade para o centro; modo 2D
- **Visual:** climas prontos com sombras e neblina, céu HDRI, texturas, partículas
- **Jogo:** física ([Rapier](https://rapier.rs)), controle de personagem sem escrever código, câmera em primeira pessoa, terceira, de cima e lateral, animações (incluindo FBX do Mixamo) e sprites
- **Scripts** em JavaScript, com modelos prontos (coletável, porta, inimigo...)
- **Arquivos:** GLB, GLTF, FBX, PNG, JPG, WEBP, HDR, EXR, MP3, OGG, WAV
- **Entrega:** publica o jogo para **Web** (itch.io) e **Windows (.exe)**; exporta o projeto em um arquivo (`.vibe`); gera um instalador do editor para outro computador

Em construção: sons na cena, controles de toque, Android e iOS. O que está testado e o que falta está em [PLANO.md](PLANO.md) e [LEIA-ME.md](LEIA-ME.md).

## Como rodar

Feito e testado no **Windows 10/11**. Precisa do [Node.js](https://nodejs.org) 22 ou mais novo e do [Git](https://git-scm.com).

```powershell
git clone https://github.com/ngsaints/vibe-engine.git
```

1. Dê dois cliques em **Abrir Editor.bat**. Na primeira vez ele instala as bibliotecas (precisa de internet).
2. O editor abre no navegador, em `http://127.0.0.1:5178/editor/`.
3. Crie um jogo em **File > Novo projeto**: 3D, 2D ou planeta.
4. Aperte **Jogar**.

Deixe a janela do servidor aberta enquanto usa o editor. Só uma aba salva por vez.

## Criando com uma IA (MCP)

Mais de 40 ações (cena, fases, terreno, física, câmera, scripts, testes, publicação) vêm de um registro único, que gera o servidor MCP e a linha de comando.

1. Copie `.mcp.exemplo.json` para `.mcp.json` e ajuste o caminho (ou copie a configuração pronta no botão **MCP** do editor).
2. Abra o seu assistente com suporte a MCP (por exemplo, o Claude Code) na pasta do projeto.
3. Peça: *"crie uma fase com um terreno de colinas, ao entardecer, e um personagem com câmera em terceira pessoa"*.

A IA enxerga a cena, testa o jogo e pode desfazer as próprias mudanças. O botão **MCP** desliga o acesso a qualquer momento.

Pelo terminal:

```powershell
node cli.mjs ajuda
```

## Segurança

O servidor só atende a própria máquina. Os scripts de um jogo rodam dentro do editor: **abra apenas projetos de quem você confia**.

## Documentação

| Arquivo | Conteúdo |
|---|---|
| [LEIA-ME.md](LEIA-ME.md) | Como usar cada parte do editor |
| [MAPA.md](MAPA.md) | Onde está cada coisa no código |
| [PLANO.md](PLANO.md) | Para onde o projeto vai |

Para mudar o código: leia o `MAPA.md` e rode `node verificar.mjs` antes de enviar.

## Créditos

- [three.js](https://github.com/mrdoob/three.js) (MIT): em `vendor/three`, só as partes usadas, com pequenas alterações listadas no MAPA
- [Rapier](https://rapier.rs) (Apache-2.0)
- [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) e [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (MIT)
- [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk) e [zod](https://github.com/colinhacks/zod) (MIT)
- [fflate](https://github.com/101arrowz/fflate) (MIT)
- Robô das imagens: *RobotExpressive*, de Tomás Laulhé (CC0), distribuído com os exemplos do three.js

## Licença

[MIT](LICENSE). As bibliotecas de terceiros mantêm as próprias licenças.
