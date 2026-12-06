# Como contribuir com a Vibe Engine

Obrigado pelo interesse. A Vibe Engine é código aberto (licença [MIT](LICENSE)) e qualquer pessoa pode propor melhorias. Este guia explica como fazer isso sem perder tempo.

Ao participar, você concorda em seguir o [Código de Conduta](CODE_OF_CONDUCT.md).

## Jeitos de ajudar

- **Relatar um problema.** Abra uma [issue](../../issues/new/choose) com os passos para repetir o erro.
- **Sugerir uma ideia.** Descreva o que você quer fazer e por quê, antes de pensar em como.
- **Testar.** Jogue o exemplo, crie fases, conecte uma IA e conte o que travou ou confundiu.
- **Escrever código ou documentação.** Veja abaixo.
- **Traduzir ou revisar textos.** A interface e a documentação são em português do Brasil.

Issues com a etiqueta `good first issue` são boas para começar.

## Antes de escrever código

1. Procure nas [issues](../../issues) se alguém já tratou do assunto.
2. Para mudanças grandes (um sistema novo, uma ação nova da IA, mudança na interface), abra uma issue ou uma discussão antes. Assim você não gasta dias numa direção que não cabe no [PLANO.md](PLANO.md).
3. Correções pequenas (erro de texto, bug pontual) podem ir direto para um pull request.

## Preparar o ambiente

Requer [Node.js](https://nodejs.org) 22 ou superior e [Git](https://git-scm.com). O editor roda no Windows; o Edge ou o Chrome são usados nos testes.

```powershell
git clone https://github.com/<seu-usuario>/vibe-engine.git
cd vibe-engine
node servidor/servidor.mjs --abrir
```

Na primeira execução as dependências são instaladas (requer internet). O editor abre em `http://127.0.0.1:5178/editor/`.

Faça o fork do repositório no GitHub, crie uma ramificação para a sua mudança (`git switch -c corrige-pincel-de-agua`) e trabalhe nela, não na `main`.

## Onde mexer

O [MAPA.md](MAPA.md) diz onde fica cada parte do código e o que atualizar junto. Consulte-o antes de mudar qualquer coisa. Resumo das regras do projeto:

- **Ações da IA** são declaradas só em `compartilhado/acoes.mjs`. O servidor MCP e a linha de comando são gerados a partir dele: não edite os dois à mão.
- **Código novo fica fora de `vendor/`.** Se for preciso alterar o código original do three.js, anote a mudança na tabela do `MAPA.md`.
- **O nome do editor e as extensões dos arquivos** ficam só em `compartilhado/marca.mjs`.
- **Seus projetos de jogo** ficam em `projetos/` e não entram no repositório. Os testes usam outra pasta, definida por `MEU_EDITOR_DADOS` e `MEU_EDITOR_PORTA`, para não mexer nos seus jogos.
- **Formatos e termos padrão do mercado**: glTF/GLB, FBX, texturas PBR, mapa de altura, HDRI, nomes como em Unity e Unreal.
- **IA via MCP gasta poucos tokens**: prefira ações de alto nível e respostas curtas.

### Interface

- Sóbria e moderna, com vidro (glassmorphism). Sem degradês e sem ícones coloridos.
- Tema claro e escuro: cores e efeitos ficam só nas variáveis de `ponte/interface/tema.css`. Elementos novos usam as classes `me-*` e precisam funcionar nos dois temas.
- Sem emoji ou caractere de texto (★ ⋯ ♪) como ícone. Use os SVGs de `ponte/interface/tema.js` e crie os que faltarem no mesmo traço.
- Textos da interface em português.

## Conferir antes de enviar

Depois de mudar código, rode:

```powershell
node verificar.mjs
```

Ele confere sintaxe, ações, textos e o tamanho da lista de ferramentas que a IA recebe. Se você criou ou mudou uma ação, rode com `--atualizar-mapa`:

```powershell
node verificar.mjs --atualizar-mapa
```

Se mexeu em uma ação, no MCP ou em algo do jogo que a IA usa, rode também o teste de ponta a ponta (abre um editor de teste num Edge sem janela):

```powershell
node testes/mcp.mjs
```

Para mudanças visuais, abra o editor e confira nos dois temas. Anexe uma captura de tela ao pull request.

## Enviar o pull request

1. Faça commits pequenos, com mensagem que diga o que mudou e por quê.
2. Envie a ramificação para o seu fork e abra o pull request contra a `main`.
3. Preencha o modelo do pull request. Um pull request deve tratar de uma coisa só.
4. Responda aos comentários da revisão. Pode levar alguns dias: os mantenedores revisam no tempo livre.

A revisão olha se a mudança funciona, se segue as regras acima e se cabe no rumo do projeto. Nem toda proposta será aceita, e isso não diminui a contribuição: se a ideia não couber no núcleo, ela pode virar um plugin no futuro.

## Licença das contribuições

Ao enviar um pull request, você declara que o trabalho é seu (ou que você pode compartilhá-lo) e aceita que ele seja distribuído sob a licença [MIT](LICENSE) do projeto. Não envie código, texturas, modelos ou sons de terceiros sem licença compatível, e indique a origem e a licença de qualquer arquivo novo em `ponte/texturas` ou nos exemplos. Prefira conteúdo CC0.

## Segurança

Não relate vulnerabilidades em issues públicas. Veja o [SECURITY.md](SECURITY.md).
