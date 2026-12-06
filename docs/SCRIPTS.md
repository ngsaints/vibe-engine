# Escrevendo scripts

Um **script** dá comportamento a um objeto: girar, sumir quando o jogador chega perto, perseguir, abrir uma porta. É um trecho de JavaScript guardado dentro da fase e executado quando o jogo roda.

Este guia serve para quem escreve à mão e para quem pede a uma IA. O conteúdo é o mesmo: a diferença está só em como você cria o script.

Antes de escrever código, veja se já existe algo pronto, sem script: personagem controlável, câmera que segue, movimento (girar, flutuar, vaivém), animação, partículas, menus e placar. Isso tudo se configura nos painéis do editor ou nas ações da IA.

## Criar um script

### Pelo editor

1. Clique em **Scripts**, na barra do topo.
2. Clique em **Novo script**.
3. Escolha o **Objeto**, o modelo em **Começar com** (ou *Em branco*) e dê um **Nome**.
4. Clique em **Criar e editar**. O código abre no editor de texto.
5. Altere o que quiser. O código é salvo ao editar. O botão **Guia**, no alto do editor de código, mostra as funções, o que você tem à mão e **receitas** (girar, flutuar, perseguir, somar pontos...) que se inserem no código com um clique.
6. Aperte **Jogar** para ver o resultado. Os scripts só rodam no jogo, não na edição.

Um objeto pode ter vários scripts. Para renomear ou apagar, clique com o botão direito no script, na lista.

### Pela IA (MCP ou linha de comando)

| Ação | Para quê |
|---|---|
| `ler_script` | Lê os scripts de um objeto. Devolve o código e a **versão** de cada um |
| `salvar_script` | Cria ou substitui. Aceita `codigo` ou `modelo` (`vazio`, `girar`, `coletavel`, `porta`, `inimigo`, `tecla`) |
| `remover_script` | Remove um script |
| `testar_jogo` | Roda o jogo numa cópia, segura teclas e diz o que se moveu |
| `ler_console` | Mostra erros e mensagens do jogo |

Para **substituir** um script que já existe, a IA precisa enviar a `versao` obtida em `ler_script`. Assim ela nunca apaga uma alteração que você fez à mão no meio do caminho.

Um pedido que funciona bem: *"Faça o objeto `porta_1` abrir (subir 3 metros) quando o personagem chegar a 2 metros, e confira com testar_jogo."*

## Como um script é escrito

O arquivo é um conjunto de funções com nomes fixos. O motor chama cada uma na hora certa. Não é preciso ligar nada: basta declarar.

```js
const VELOCIDADE = 90; // graus por segundo

function init() {
	// roda uma vez, quando o jogo começa
}

function update( event ) {
	// roda a cada quadro. event.delta é o tempo do quadro, em milissegundos
	this.rotation.y += ( VELOCIDADE * Math.PI / 180 ) * event.delta / 1000;
}
```

### Funções que o motor chama

| Função | Quando |
|---|---|
| `init()` | Uma vez, quando o jogo é montado |
| `start()` | Quando o jogo começa a rodar |
| `stop()` | Quando o jogo termina |
| `update( event )` | A cada quadro. `event.delta` em milissegundos |
| `keydown( event )`, `keyup( event )` | Tecla apertada ou solta. `event.code` é a tecla, como `KeyE`, `Space`, `ArrowUp` |
| `pointerdown( event )`, `pointerup( event )`, `pointermove( event )` | Mouse ou toque |

Use sempre `event.delta` para mover ou girar. Assim o objeto anda na mesma velocidade em qualquer computador.

### O que existe dentro do script

| Nome | O que é |
|---|---|
| `this` | O objeto dono do script. Posição, rotação, escala e visibilidade (veja abaixo) |
| `scene` | A fase. `scene.getObjectByName( 'portal' )` acha um objeto pelo nome |
| `camera`, `renderer`, `player` | A câmera do jogo, o desenhista e o reprodutor |
| `THREE` | A biblioteca [three.js](https://threejs.org/docs/). Vetores, matemática e tudo mais |
| `jogo` | Fases, pontos e interface. Veja a seção seguinte |
| `console.log( ... )` | Escreve no console: ajuda a achar erros |

Funções de uso interno, como `scene.userData.principal` (o identificador do personagem principal), são usadas pelos modelos. Para pegar o personagem principal:

```js
const principal = () => scene.getObjectByProperty( 'uuid', scene.userData.principal );
```

### Mover e girar o objeto

As unidades são **metros**, com **Y para cima**. Os campos de `this` são os do three.js:

```js
this.position.x += 1;          // metros
this.rotation.y = Math.PI;     // radianos (180 graus)
this.scale.set( 2, 2, 2 );
this.visible = false;          // some
```

Atenção: dentro do script os ângulos são em **radianos**. As ações da IA e os painéis do editor usam **graus**.

### Distância e colisão simples

```js
const heroi = principal();
if ( heroi && heroi.position.distanceTo( this.position ) < 1.5 ) {
	// o personagem chegou perto
}
```

## O objeto `jogo`

Está disponível em qualquer script.

| Uso | O que faz |
|---|---|
| `jogo.proxima()` | Vai para a próxima fase. Depois da última, volta à inicial |
| `jogo.irPara( 'planeta' )` | Vai para uma fase, pelo **id** ou pelo **nome** |
| `jogo.reiniciar()` | Reinicia a fase atual |
| `jogo.inicio()` | Volta à fase inicial e zera os dados |
| `jogo.fase`, `jogo.nomeFase` | Id e nome da fase atual |
| `jogo.dados` | Um objeto que **sobrevive entre as fases**: pontos, chaves, vidas. Guarde ali o que o jogo precisa lembrar |
| `jogo.abrir( 'pausa' )`, `jogo.fechar( 'pausa' )` | Abre ou fecha uma tela de interface |
| `jogo.pausar()`, `jogo.pausado` | Pausa ou continua, e diz se está pausado |
| `jogo.aoClicar( 'Nome', função )` | Chama a função quando o jogador clica no botão ou no objeto |
| `jogo.clicar( 'Nome' )` | Faz o clique, como se fosse o jogador |
| `jogo.elemento( 'Nome' )` | O elemento HTML de um item da interface, para quem quer mexer no CSS |
| `jogo.interface()` | Diz quais telas estão abertas e os textos mostrados |

Trocar de fase acontece depois do quadro atual: o script continua até o fim da função.

### Mostrar pontos na tela

Os textos da interface aceitam marcas entre chaves, preenchidas com `jogo.dados`. Se o script faz `jogo.dados.pontos = 3`, um texto `Pontos: {pontos}` mostra `Pontos: 3`. Use `{pontos:0}` para ter um valor inicial. Veja o placar do jogo de exemplo.

## Física

A física só vale para objetos que estão **na raiz da cena** (fora de grupos). O que o script pode ler e pedir:

| Uso | O que faz |
|---|---|
| `this.userData.fisica.noChao` | `true` quando o personagem está apoiado no chão |
| `this.userData.fisica.pular = 6` | Pede um pulo, com essa velocidade, se estiver no chão |

Para mover um personagem com física, mexa em `this.position` no `update` (a colisão e a gravidade continuam valendo). Para não escrever script nenhum, ligue o **controle** do personagem: setas ou WASD, Shift para correr e Espaço para pular.

## Sprites 2D

`this.userData.sprite.atual = 'andando'` troca a animação do sprite pelo nome.

## Modelos prontos

Estes são os modelos de **Começar com** e do campo `modelo` da IA. Servem de exemplo para o que escrever:

| Modelo | Comportamento |
|---|---|
| `girar` | Gira o objeto continuamente |
| `coletavel` | Some quando o personagem chega perto e soma um ponto em `jogo.dados.pontos` |
| `porta` | Leva para a próxima fase quando o personagem encosta |
| `inimigo` | Persegue o personagem e reinicia a fase se o alcançar |
| `tecla` | Liga e desliga o objeto ao apertar `E` por perto |

O jogo de exemplo usa `coletavel` nos cristais e `porta` no portal.

## Exemplo completo: porta que só abre com todos os cristais

```js
const PONTOS_NECESSARIOS = 3;
const DISTANCIA = 1.5;
const principal = () => scene.getObjectByProperty( 'uuid', scene.userData.principal );

function update() {
	const heroi = principal();
	if ( ! heroi || heroi.position.distanceTo( this.position ) > DISTANCIA ) return;
	if ( ( jogo.dados.pontos || 0 ) >= PONTOS_NECESSARIOS ) jogo.proxima();
}
```

## Boas práticas

- Declare valores que você pode querer ajustar no topo, em maiúsculas (`const VELOCIDADE = 3`), como nos modelos.
- Use `event.delta` em tudo que depende de tempo.
- Evite criar objetos novos (`new THREE.Vector3()`) dentro do `update`: crie uma vez fora e reutilize.
- Guarde o que precisa passar de uma fase para outra em `jogo.dados`, não em variáveis do script: elas voltam ao início a cada fase.
- Se o jogo não se comporta como esperado, abra o console do navegador (F12) ou peça à IA `ler_console`.

## Autocompletar

### No editor de código

Digite e as sugestões aparecem sozinhas; **Ctrl+Espaço** abre a lista na hora. Funcionam o `jogo` (com a explicação de cada função), a `scene`, a `camera`, o `renderer`, o `THREE` e o `this` dentro das funções do script (um objeto da cena: `this.position`, `this.rotation`...). `Ctrl+I` mostra o tipo e `Ctrl+O` a documentação do que está sob o cursor.

### Fora do editor (VS Code e outros)

O arquivo [tipos/vibe-engine.d.ts](../tipos/vibe-engine.d.ts) descreve `jogo`, `scene`, `camera`, `renderer`, `player`, `THREE` e o argumento do `update`. Para ativá-lo no VS Code:

1. Na pasta onde ficam os scripts, instale os tipos do three.js: `npm install --save-dev @types/three`.
2. Crie ao lado um `jsconfig.json`:

```json
{
	"compilerOptions": { "checkJs": true, "module": "esnext", "moduleResolution": "bundler" },
	"include": ["*.js", "caminho/para/vibe-engine.d.ts"]
}
```

3. Para o `this` e o `event`, anote a função:

```js
/** @this {THREE.Object3D} */
function update( /** @type {EventoDeQuadro} */ event ) {
	this.position.x += event.delta / 1000;
}
```

O arquivo `.d.ts` é gerado do mesmo lugar que o autocompletar do editor (`compartilhado/tipos-script.mjs`) e conferido pelo `node verificar.mjs`.

## Limites desta versão

- O script enxerga a cena toda e pode alterar qualquer objeto. Abra somente projetos de origem confiável (veja [SECURITY.md](../SECURITY.md)).
- Para estender o **editor** (ferramentas, receitas, modelos de script) existem os plugins: veja [PLUGINS.md](PLUGINS.md). Plugins não entram no jogo publicado.
