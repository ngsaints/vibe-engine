# Vibe Engine

Editor local de jogos 3D e 2D, construído sobre o editor do [Three.js](https://threejs.org), feito para criar jogos junto com uma IA: tudo o que a interface faz também está disponível por **MCP** e por linha de comando. Sem nuvem e sem assinatura.

## O que tem

- Projetos (`.vibeproj`) com várias fases, exportação em um arquivo (`.vibe`) e instalador para outro computador
- Terreno com pincel e camadas de textura, planetas em que se anda em volta, iluminação e céu HDRI
- Física (Rapier), câmera do jogo, personagem com controle pronto, animações, sprites e partículas
- Publicação do jogo para **Web** e **Windows (.exe)**
- Ações para IA declaradas num único registro, que gera o MCP e a linha de comando

## Como rodar

Precisa de Windows 10 ou 11 e do [Node.js](https://nodejs.org) 22 ou mais novo.

```powershell
git clone https://github.com/ngsaints/vibe-engine.git
```

Depois, dê dois cliques em **Abrir Editor.bat** (na primeira vez ele instala as bibliotecas).

Para ligar uma IA por MCP, copie `.mcp.exemplo.json` para `.mcp.json` e ajuste o caminho, ou use o botão **MCP** no topo do editor, que mostra a configuração pronta.

## Documentação

| Arquivo | Conteúdo |
|---|---|
| [LEIA-ME.md](LEIA-ME.md) | Como usar o editor |
| [MAPA.md](MAPA.md) | Onde está cada coisa no código |
| [PLANO.md](PLANO.md) | Para onde o produto vai |

## Créditos

[three.js](https://github.com/mrdoob/three.js) (MIT, em `vendor/three`, com pequenas alterações listadas no MAPA), [Rapier](https://rapier.rs) (Apache-2.0), [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) e [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (MIT), [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk) (MIT), [zod](https://github.com/colinhacks/zod) (MIT) e [fflate](https://github.com/101arrowz/fflate) (MIT).

## Licença

[MIT](LICENSE). As bibliotecas de terceiros mantêm as próprias licenças.
