# Plano do produto

Decisões do dono do projeto (04/12/2026).

## Para onde vai

Deixar o editor **bem redondo**, aberto para qualquer pessoa usar e melhorar.

## Princípio: a IA gasta pouco com o repetitivo

O motor deve entregar tudo mastigado. O modelo se conecta por **MCP (preferido)** ou CLI e usa tokens no que é criativo: cenário, ideias, regras do jogo.

Ainda a fazer:

- [x] Respostas curtas: `ver_cena` resumida por padrão, com detalhe sob pedido.
- [x] Ações em lote: montar vários objetos em uma chamada (`executar_lote`).
- [x] Modelos de script (girar, coletável, porta, inimigo, tecla) no painel e no MCP.
- [ ] Comportamentos prontos, sem escrever script: personagem em terceira pessoa, câmera que segue, coletável, porta, inimigo, placar.
- [ ] Modelos de jogo prontos para começar.
- [x] Guia curto para a IA, entregue na conexão; campos explicados, leitura e remoção marcadas, teste de ponta a ponta (`testes/mcp.mjs`).
- [ ] Poucas ferramentas: a própria lista do MCP também custa tokens.
- [ ] Medir os tokens de uma tarefa padrão antes e depois.

## Fases e organização

- [x] Painel de fases com pastas, ordem e fase inicial, também no MCP e na CLI.
- [ ] Modelos prontos reutilizáveis entre fases (como Prefabs e Blueprints).

## Construção de jogos

- [x] Terreno (esculpir, pintar, ampliar), modo 2D, animação automática, controle pronto, movimentos, partículas e gravidade.
- [ ] Testar importação do Mixamo com arquivos reais.
- [x] Câmera que segue o personagem (terceira, primeira, cima, lateral e fixa).
- [ ] Personagem carregado por plataforma móvel.

## Padrões do mercado (regra: usar os formatos que todo mundo já usa)

- [x] Modelos GLB/glTF e FBX; imagens PNG, JPG, WEBP.
- [ ] Conjuntos de textura PBR (cor, normal, rugosidade, oclusão, metal) reconhecidos pelo nome do arquivo, também por camada do terreno.
- [ ] Terreno: importar e exportar mapa de altura (PNG em tons de cinza e RAW 16 bits), como Unity e Unreal.
- [x] Céu e luz com HDRI (.hdr / .exr) ou panorama 360° em PNG/JPG.
- [x] Planeta em que se anda em volta (gravidade para o centro).
- [x] Arquivo de projeto (.meu3d): exportar e abrir o jogo inteiro, pela interface e pela IA.
- [ ] Publicar o jogo para o jogador: ver "Exportação para plataformas".
- [x] Partículas com visual caprichado e importar efeitos prontos (folhas de quadros, texturas próprias).
- [x] Iluminação pronta: climas, sombras, neblina, lâmpada e tocha, no painel e no MCP.
- [ ] Sons na cena (música e efeitos).

## IA trabalhando em paralelo

Cada fase já fica em pasta própria. Hoje a IA só mexe na fase aberta no editor, uma de cada vez. Falta: ações com a fase escolhida sem trocar a vista do usuário, e reserva de fase para duas IAs não se atropelarem.

## Interface

- Sempre moderna, com vidro (glassmorphism).
- Dois temas, claro (cinzas, azul fechado) e escuro (carvão, âmbar), sóbrios e fáceis de usar; só as variáveis de `ponte/interface/tema.css` mudam entre eles.

## Scripts e extensões

- [x] Guia de scripts (`docs/SCRIPTS.md`) e Guia dentro do editor, com receitas.
- [x] Autocompletar no editor de código e tipos `.d.ts` para o VS Code.
- [x] Plugins do editor (API 1): botões, painéis, receitas e modelos de script, ligados pelo usuário; exemplo em `plugins/`.
- [ ] Plugins no jogo: sistemas de execução e ações para a IA, com o jogo publicado levando junto o que o plugin traz.
- [ ] Instalar plugin por link ou arquivo, com conferência de origem.

## Código aberto

- [x] Licença MIT.
- [ ] Manter os avisos das bibliotecas: three.js (MIT), Rapier (Apache-2.0), three-gpu-pathtracer, three-mesh-bvh, MCP SDK e zod (MIT). O robô de exemplo é CC0.
- [x] Tirar caminhos desta máquina (`.mcp.json` fica fora do repositório; há um exemplo).
- [x] Repositório público no GitHub: `ngsaints/vibe-engine`.
- [ ] Não publicar as pastas `projetos/` e `instalador/` nem o `editor.json`.
- [x] Instalador de um clique para outro computador (leva o Node.js, licença MIT; incluir o texto completo da licença antes de distribuir ao público). Falta assinatura digital.
- [ ] Conferir a disponibilidade do nome (INPI e USPTO). Nome e extensões ficam em `compartilhado/marca.mjs`; identificadores internos (formato `meu-editor-3d/projeto`, cabeçalho, variáveis de ambiente) continuam, para não quebrar o que existe.
- [ ] Abrir um projeto com dois cliques no arquivo (associar a extensão no Windows, com instalador).
- [x] `vendor/three` incluído só com as partes usadas; as alterações estão no `MAPA.md`.

## Exportação para plataformas (Web e Windows prontos; o resto planejado)

O jogo já é tecnologia web (JavaScript e three.js; a física Rapier já roda em WebAssembly). Não é preciso reescrever em WebAssembly: faz-se **uma exportação web** e as outras plataformas a embrulham.

| Etapa | Entrega | Como | O que precisa | Custo de loja (conferir antes de pagar) |
|---|---|---|---|---|
| 1. Web | Pasta/ZIP com `index.html`, para itch.io ou qualquer hospedagem | Gerador próprio, com todos os nossos sistemas (o Publish do three.js não os inclui) | Só o editor | Nenhum |
| 2. Toque e telas | Alavanca virtual, botão de pulo, telas pequenas, desempenho, ícone e tela de carregamento | No motor, vale para celular e web | Um celular para testar | Nenhum |
| 3. Android | APK para testar; AAB para a Play Store | Capacitor | Android Studio e JDK | Google Play: US$ 25 uma vez; conta pessoal nova exige teste fechado com 12 pessoas por 14 dias |
| 4. Windows | `.exe` / instalador | Electron (mais simples, maior) ou Tauri (menor, exige Rust) | Node (Electron) | Microsoft Store: conta individual sem taxa segundo fontes recentes |
| 5. iOS | App para App Store | Capacitor | Mac com Xcode 26 ou mais novo, ou serviço de build na nuvem | Apple: US$ 99 por ano |

- **UWP (Universal Windows):** não começar por ele. A Microsoft mantém, mas sem desenvolvimento ativo, e indica Windows App SDK/WinUI para apps novos.
- Pronto: File > Publicar (Web e Windows) e a ação `publicar`. O .exe é um lançador compilado pelo `csc` do Windows que abre o jogo numa janela do Edge (sem Electron, nada para instalar). Falta ícone próprio e assinatura.
- Android no estilo Cordova também exige o SDK do Android; deixado para depois.
