# Vibe Engine

Editor local de jogos baseado no editor do Three.js. O usuário escreve em português.

- Antes de mudar código, consulte `MAPA.md`.
- Ações da IA são declaradas só em `compartilhado/acoes.mjs`; MCP e CLI são gerados a partir dele.
- Depois de mudar código: `node verificar.mjs` (use `--atualizar-mapa` se criou ou mudou ação).
- Mudou ação, MCP ou algo do jogo que a IA usa: rode também `node testes/mcp.mjs` (editor de teste num Edge sem janela).
- Código novo fica fora de `vendor/`. Se precisar alterar o original, anote na tabela do `MAPA.md`.
- `projetos/` são os jogos do usuário (um por pasta): para alterá-los, prefira as ferramentas do MCP, que têm desfazer. Testes usam outra pasta: `MEU_EDITOR_DADOS` e `MEU_EDITOR_PORTA`.
- Nome do editor e extensões dos arquivos ficam só em `compartilhado/marca.mjs`.
- Interface: moderna, com vidro (glassmorphism), sóbria e fácil de usar (sem cara infantil: sem degradês nem ícones coloridos). Há tema claro e escuro: cores e efeitos só nas variáveis de `ponte/interface/tema.css`; elementos novos usam as classes `me-*` e precisam funcionar nos dois.
- IA conectando por MCP deve gastar poucos tokens: prefira ações de alto nível e respostas curtas.
- O código é aberto (licença MIT). Veja `PLANO.md`; se existir `PLANO.local.md` (fora do repositório), leia também.
- Acabamento refinado, sem cara de design genérico: nada de emoji ou caractere (★ ⋯ ♪) como ícone. Use os SVGs de `ponte/interface/tema.js` e crie os que faltarem no mesmo traço.
- Prefira sempre formatos e termos padrão do mercado (glTF/GLB, FBX, texturas PBR, mapa de altura, HDRI, nomes como Unity e Unreal).
