# Escrevendo plugins

Um **plugin** acrescenta algo ao editor: uma ferramenta num painel, receitas no Guia de scripts, modelos de script. É uma pasta com um arquivo JavaScript, que o usuário liga e desliga no painel **Plugins**, na barra do topo.

Plugins mexem no **editor**. O que vai para o jogo continua sendo o que está na fase e nos scripts: por isso, receitas e modelos de script (que viram código comum dentro do projeto) funcionam também no jogo publicado, e um painel do editor, não.

## Instalar e usar

1. Clique em **Plugins**, na barra do topo, e em **Abrir a pasta de plugins**.
2. Coloque ali a pasta do plugin (por exemplo, `meu-plugin`, com o `plugin.json` dentro).
3. Volte ao painel, ligue o plugin e confirme o aviso.

Os plugins ligados carregam sozinhos nas próximas vezes que o editor abrir. Ao desligar, tudo o que o plugin trouxe (botões, painéis, receitas, modelos) some na hora. O código que já foi carregado só sai da memória quando você recarrega o editor.

> **Só instale plugins de origem confiável.** Um plugin roda dentro do editor com os mesmos poderes de um script: pode ler e alterar o projeto aberto. Por isso só você, pelo editor, consegue ligá-lo: a IA e a linha de comando não conseguem.

## Criar o seu

A forma mais rápida é copiar `plugins/exemplo-estatisticas`, trocar o nome da pasta e mexer.

```
plugins/
  meu-plugin/
    plugin.json
    plugin.js
```

O nome da pasta é o **id**: só letras minúsculas, números e hífen (`meu-plugin`).

### plugin.json

```json
{
	"nome": "Meu plugin",
	"versao": "1.0.0",
	"descricao": "Uma frase sobre o que ele faz.",
	"autor": "Seu nome",
	"api": 1,
	"principal": "plugin.js"
}
```

| Campo | Para quê |
|---|---|
| `nome`, `descricao`, `autor`, `versao` | Aparecem no painel Plugins |
| `api` | Versão da API em que o plugin foi feito. Hoje é `1`. Se a engine mudar de forma incompatível, plugins antigos ficam desligados com um aviso, em vez de quebrar |
| `principal` | O arquivo JavaScript que é carregado. Pode ficar de fora (`plugin.js`) |

### plugin.js

O arquivo exporta uma função, que recebe o objeto `vibe`:

```js
export default function ( vibe ) {

	vibe.receita( 'Girar', 'function update( event ) {\n\tthis.rotation.y += event.delta / 1000;\n}\n' );

}
```

Se a função devolver outra função, ela roda quando o plugin é desligado (para soltar o que você criou por fora, como um `setInterval` ou um ouvinte).

## O objeto `vibe` (API 1)

| Uso | O que faz |
|---|---|
| `vibe.botao( texto, aoClicar, { icone, titulo } )` | Põe um botão no cartão do plugin, no painel Plugins |
| `vibe.painel( { titulo, montar( corpo ) } )` | Cria um painel flutuante. Devolve `{ abrir(), fechar(), alternar(), corpo }`. A função `montar` roda a cada vez que o painel abre |
| `vibe.receita( titulo, codigo )` | Acrescenta uma receita ao botão **Guia** do editor de código |
| `vibe.modeloDeScript( nome, codigo )` | Acrescenta um modelo à lista **Começar com**, ao criar um script |
| `vibe.avisar( texto, erro )` | Mostra um aviso no alto da tela. Com `true` no segundo argumento, em vermelho |
| `vibe.ui` | `elemento( tag, classe, texto )`, `botao( texto, aoClicar, opcoes )` e `icone( nome )`, para montar telas com a mesma aparência do editor, nos modos claro e escuro |
| `vibe.dados.ler( chave, padrao )`, `vibe.dados.gravar( chave, valor )` | Guarda um valor do seu plugin no navegador |
| `vibe.editor` | O editor do three.js inteiro (`scene`, `selected`, `execute`, `signals`...). É a saída para quem precisa de mais |
| `vibe.THREE` | A biblioteca three.js |
| `vibe.versao` | A versão da API (`1`) |

Para mexer no projeto de um jeito que o usuário possa **desfazer**, use os comandos do editor (`vibe.editor.execute( new SetPositionCommand( ... ) )`). Mudanças feitas direto num objeto não entram no histórico.

### Aparência

Use `vibe.ui` e as classes `me-*` do editor (`me-registro`, `me-texto`, `me-subtitulo`, `me-botao`). Elas já mudam sozinhas entre os temas claro e escuro. Evite cores e tamanhos soltos no código do plugin.

### Erros

Se o plugin falhar ao carregar, ele é desligado, o erro aparece no cartão dele e o editor segue funcionando. Detalhes ficam no console do navegador (F12), com o prefixo `[plugin id]`.

## Exemplo completo

`plugins/exemplo-estatisticas` tem um botão, um painel que conta objetos, luzes, scripts e triângulos da fase, uma receita e um modelo de script.

## Limites desta versão

- Plugins só existem no editor: não entram no jogo publicado. O que muda o jogo são scripts, e receitas e modelos entregam scripts.
- Um plugin não cria ações novas para a IA (o MCP). A lista de ferramentas da IA é fixa, para gastar poucos tokens.
- Não há ainda uma loja ou instalação por link: copie a pasta.
- Para mexer nos arquivos do editor em si, o caminho é contribuir com a engine (veja o [CONTRIBUTING.md](../CONTRIBUTING.md)).
