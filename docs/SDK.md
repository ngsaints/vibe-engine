# Vibe SDK

## Navegação em grade (Rust e WebAssembly)

Em um script do jogo, calcule a rota quando o destino ou o mapa mudar.
Evite repetir a busca em cada quadro.

```js
function start() {
    jogo.navegacao.calcularRota(['S#G', '...']).then((rota) => {
        jogo.dados.rota = rota;
    }).catch(console.error);
}
```

No MCP, use `calcular_rota` com `{"grade":["S#G","..."]}`. A ferramenta só calcula o caminho.
Cada string representa uma linha do mapa. Use até 128 × 128 células, linhas de mesma largura,
um início S, um destino G, pontos para piso e # para paredes. A busca em largura usa quatro
direções de custo igual. Devolve a menor rota com os dois extremos ou [] se não houver passagem.
Entradas inválidas geram erro. A origem (0,0) fica no canto superior esquerdo, com x para a direita
e y para baixo. Em 3D, converta as células para o plano XZ do cenário. A grade é fornecida pelo
autor do jogo e não é inferida das colisões.

A publicação procura `navegacao` ou `calcularRota` nos scripts de todas as fases.
Se montar o nome dinamicamente, inclua o comentário `// navegacao` no script para garantir a inclusão.
O runtime carrega o módulo na primeira chamada e reutiliza a instância.

O arquivo `compartilhado/navegacao.wasm` já vem compilado. Para reconstruir após editar
`rust/navegacao.rs`, use Rust com `rustup target add wasm32-unknown-unknown` e execute
`npm run wasm`. Valide com `node testes/navegacao.mjs` e `node testes/exportacao.mjs`.

O padrão que todo recurso do motor segue: o que fica salvo no jogo, o que o script enxerga, o que a IA pode pedir e o que um plugin pode estender. **Recurso novo (áudio, animação, física...) entra por aqui.**

## As quatro partes

| Parte | Fonte única | O que sai dela |
|---|---|---|
| **Componentes**: dados salvos nos objetos e na fase (`userData`) | `compartilhado/componentes.mjs` | valores padrão e validação no editor e no jogo; migração de projetos antigos; tipos no `.d.ts`; campos das ações da IA; tabela do `MAPA.md` |
| **API dos scripts**: `jogo`, `this`, `scene` | `compartilhado/tipos-script.mjs` | autocompletar do editor e `tipos/vibe-engine.d.ts` |
| **Ações da IA**: MCP e CLI | `compartilhado/acoes.mjs` | ferramentas do MCP, comandos da CLI, tabela do `MAPA.md` |
| **Plugins**: objeto `vibe` | `ponte/plugins.js` e `docs/PLUGINS.md` | botões, painéis, receitas e, na API 2, componentes e sistemas |

O `node verificar.mjs` confere que as quatro estão em dia entre si.

## Componentes

Um componente é uma chave de `userData` com formato declarado. Os nomes que já existem continuam (`fisica`, `agua`, `sprite`...) para não quebrar projeto nenhum.

```js
// compartilhado/componentes.mjs (sem imports: também roda no navegador)
{
	nome: 'agua',                 // chave em userData
	em: 'objeto',                 // 'objeto' | 'cena' | 'interface'
	versao: 1,                    // sobe quando o formato muda; ver Migração
	descricao: 'Água com ondas, refração e espuma',
	sistema: 'ponte/runtime/agua.js',
	campos: {
		estilo:      { tipo: 'opcao', opcoes: ['lago', 'mar', 'tropical', 'pantano'], padrao: 'lago' },
		largura:     { tipo: 'numero', min: 0.1, padrao: 20, doc: 'metros' },
		ondas:       { tipo: 'numero', min: 0, max: 2, padrao: 0.4, doc: '0 lisa, 2 mar agitado' },
		cor:         { tipo: 'cor', padrao: '#2a6f8f' },
		qualidade:   { tipo: 'opcao', opcoes: ['alta', 'leve'], padrao: 'alta' },
	},
}
```

Tipos de campo: `numero` (`min`, `max`, `inteiro`), `texto`, `sim` (booleano), `cor` (`#rrggbb`), `opcao` (`opcoes`), `vetor` (`{ x, y, z }`), `lista` (`de`: outro campo), `objeto` (`campos`), `arquivo` (nome na pasta assets), `ref` (nome ou id de objeto). O formato é JSON puro, sem zod, para servir no navegador e no Node.

### Uso no código (`compartilhado/sdk.mjs`)

| Função | O que faz |
|---|---|
| `ler(alvo, 'agua')` | Dados completos: o que está salvo + padrões, já migrado. Não muda o objeto |
| `gravar(alvo, 'agua', parcial)` | Valida, junta ao que existe e grava. Erro em português, com o campo e o limite |
| `tem(alvo, 'agua')` | Se o objeto tem o componente |
| `remover(alvo, 'agua')` | Tira o componente |
| `validar('agua', dados)` | Só confere, sem gravar |

Os `completarAgua`, `completarVisual` e afins viram `ler(...)`. Ações da IA e painéis do editor gravam por `gravar(...)`, então a regra de limite fica num lugar só.

### Migração

O componente salvo sem `v` está na versão 1. Ao mudar o formato:

1. suba `versao` no registro;
2. acrescente `migrar: { 2: (dados) => novoFormato }`, que leva da versão 1 para a 2;
3. `ler` aplica as migrações em ordem e `gravar` grava `v: 2`.

Projeto antigo sempre abre. Nunca se apaga campo sem migração.

## API dos scripts por áreas

O objeto `jogo` cresce por áreas, uma por sistema, todas descritas em `compartilhado/tipos-script.mjs`:

| Área | Para quê | Quando |
|---|---|---|
| `jogo.*` (atual) | fases, dados, interface, pausa | pronto |
| `jogo.componente(objeto, nome)` | ler e mudar componentes de um script, com validação | base do SDK |
| `jogo.desempenho` | FPS, draw calls, perfil de qualidade | etapa de desempenho |
| `jogo.entrada` | teclado, toque e controle num só lugar (eixos e botões) | etapa de exportação |
| `jogo.som` | tocar, parar, música, volume por canal | etapa de áudio |
| `jogo.anim` | estados de animação e eventos | etapa de animação |
| `jogo.fisica` | forças, raios, gatilhos, juntas | etapa de física |

Nomes em português, como o resto do motor; `scene`, `camera`, `renderer` e `THREE` ficam como no three.js, porque é assim que qualquer exemplo da internet usa.

## Versão do SDK

`SDK_VERSAO` (SemVer) em `compartilhado/componentes.mjs`, separada da versão do editor:

- campo, componente ou área nova: sobe a MENOR;
- mudar ou tirar algo que scripts e plugins usam: sobe a MAIOR, com migração e aviso nas notas da versão.

Plugins declaram em `plugin.json` a versão que pedem (`"sdk": "^1.0.0"`); o editor avisa se não bate.

## Regra para recurso novo

Todo recurso novo do motor entra pelas quatro portas, nesta ordem:

1. **componente** em `componentes.mjs`, se guarda dados;
2. **sistema** em `ponte/runtime/` lendo por `ler(...)`;
3. **área do `jogo`** em `tipos-script.mjs`, se o script precisa mexer;
4. **ação da IA** em `acoes.mjs`, curta e de alto nível, gravando por `gravar(...)`;
5. **documentação**: `docs/SCRIPTS.md` e a linha no `MAPA.md`.

O `verificar.mjs` cobra: componente sem sistema, campo sem explicação, ação que grava componente sem passar por `gravar`, área sem descrição.

## Etapas da base

1. `compartilhado/componentes.mjs` com `SDK_VERSAO` e o formato; `compartilhado/sdk.mjs` com `ler`, `gravar`, `tem`, `remover`, `validar` e migração.
2. Primeiro componente passado para o registro: `agua` (é o mais usado depois de `ui`), como modelo para os outros.
3. `verificar.mjs`: confere o registro e gera a tabela de componentes do `MAPA.md` e os tipos no `.d.ts`.
4. Os outros componentes (`fisica`, `sprite`, `particulas`, `animacao`, `vegetacao`, `movimento`, `controle`, `clique`, `textura`, `iluminacao`, `visual`, `camera`), um por vez, sem mudar o que fica salvo.
5. `jogo.componente(...)` para os scripts.
6. Campos das ações da IA gerados a partir dos componentes, onde couber (economiza tokens e evita limites diferentes entre IA e painel).

A `ui` (interface do jogo) entra por último: é a maior e já tem validação própria em `ponte/acoes/hud.js`.
