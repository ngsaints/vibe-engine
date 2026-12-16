# Vibe Player para Windows

Protótipo independente do editor. Compila o terreno quadrado e o ponto inicial do
jogador de `exemplos/primeiro-jogo/fases/fase-1/cena.json` dentro do executável.
O personagem é um modelo de teste. A iluminação direcional é calculada nos
vértices ao carregar o terreno. A física vertical usa passos de 1/120 s e
interpolação nos triângulos do chão. Ainda não há Rapier, scripts, menus, água,
vegetação, pintura do terreno, importação de outros projetos ou troca de fase.

Na raiz do repositório, com Rust e o linker do Windows disponíveis, execute

```powershell
pwsh -File player/compilar.ps1
player/target/release/vibe-player.exe
```

Use WASD para andar, Espaço para saltar e Esc para sair. O argumento `--teste`
executa 120 quadros com movimento predefinido, confere salto e pouso e encerra.
Com a variável de ambiente `VIBE_CAPTURA` apontando para um arquivo PNG, o teste
salva o quadro 60. O relógio da simulação de teste é fixo. O tempo total desse
teste não representa o FPS de um jogo completo.

O argumento `--medir 1920x1080` (ou `3840x2160`) mede o desempenho e imprime uma linha
JSON; com `--fixo`, o terreno fica guardado na placa. A comparação com o WebGL na mesma
cena e os resultados estão em [docs/COMPARACAO-PLAYER.md](../docs/COMPARACAO-PLAYER.md).
