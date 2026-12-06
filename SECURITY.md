# Política de segurança

## Versões com suporte

A Vibe Engine está em desenvolvimento ativo. Correções de segurança são feitas na versão mais recente.

| Versão | Suporte |
|---|---|
| 0.1.x | Sim |
| Anteriores | Não |

## Como relatar uma vulnerabilidade

**Não abra uma issue pública.** Use o relatório privado do GitHub: na página do repositório, abra a aba **Security** e clique em **Report a vulnerability**.

Inclua, se puder:

- o que acontece e qual o impacto;
- os passos para repetir o problema;
- a versão da engine e o sistema operacional;
- uma sugestão de correção, se tiver.

Você receberá uma resposta em até 7 dias. Os mantenedores corrigem o problema, publicam uma versão nova e citam o seu nome nas notas da versão, se você quiser.

## O que o projeto considera uma vulnerabilidade

- Acesso ao servidor local a partir de outra máquina ou de um site aberto no navegador.
- Leitura ou gravação de arquivos fora da pasta de projetos.
- Execução de código ao abrir, importar ou exportar um projeto ou um asset, sem que o usuário tenha aceitado rodar o jogo.
- Falhas no instalador ou na atualização.

## O que faz parte do modelo atual

- O servidor aceita conexões apenas da própria máquina (`127.0.0.1`).
- Os scripts de um jogo são executados dentro do editor. Abrir um projeto de origem desconhecida equivale a rodar um programa desconhecido: **abra somente projetos de origem confiável**.
- O acesso da IA pelo MCP pode ser desligado a qualquer momento pelo botão **MCP** do editor.
- O instalador do Windows ainda não tem assinatura digital, então o SmartScreen pode avisar. Confira o SHA-256 publicado nas notas de cada versão antes de executar.
