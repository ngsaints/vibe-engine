# Vale no Windows — Rust e WebGL

Na raiz do projeto, com Node 22.4+ com WebSocket global, Edge, PowerShell e o ambiente de compilação descrito em [player/README.md](../player/README.md), execute

```powershell
node testes/comparar-player.mjs
```

Use a mesma fonte de energia e o mesmo perfil de desempenho durante o teste. Feche programas pesados e mantenha as janelas visíveis. O comando compila em release com `player/compilar.ps1`, serve apenas a página, a fase e os módulos locais do Three.js em 127.0.0.1 e porta livre. Cada rodada abre processos novos, um lado por vez. O Edge usa um perfil temporário por execução e CDP. Em cada resolução são cinco rodadas, invertendo a ordem a cada uma. O Rust entra de dois jeitos: **Rust fixo** (`--fixo`) guarda o terreno na placa, como o WebGL e como um player de verdade faria; **Rust** é o protótipo, que reenvia o terreno a cada quadro. Para testar só o executável, use `player/target/release/vibe-player.exe --medir 1920x1080` ou `--medir 3840x2160`. A página depende do servidor do comparador para os contadores de processos.

## Cena e relógios

- Fase 1 de `exemplos/primeiro-jogo`, com alturas i16 little-endian em centímetros mais a base do terreno. São 241 × 241 pontos, 36 blocos de 40 × 40 células e 115.200 triângulos. Todos os blocos são enviados, com a mesma diagonal usada na interpolação do chão.
- A normal vem de dz × dx. A mistura entre grama e pedra usa min(1, 3,5 × (1 − normal.y)). A luz multiplica a cor por 0,38 + 0,62 × max(0, normal · sol), com sol normalizado de (−0,7, 1, 0,45). Cores em bytes e saída linear no Three.js. Sem iluminação dinâmica, sombras, texturas de cena, água, interface ou scripts do jogo.
- Sete cubos. Câmera a (0, 3,5, 6) do jogador, pelo menos 1 acima do chão, mirando 1 acima dos pés. FOV vertical 45°, planos 0,01 e 10.000.
- Dois passos de 1/120 s por quadro, gravidade 12, velocidade 4 em −Z por 8 s e +Z por 5 s. Os 180 primeiros quadros aquecem e os 600 seguintes contam. São 3 + 10 segundos **simulados**. A duração real varia com a máquina. O movimento continua na passagem entre as etapas.
- 1920 × 1080 e 3840 × 2160 sem MSAA. Os dois desenham numa imagem do tamanho exato, mostrada reduzida na janela: no Rust, um render target; no WebGL, o drawing buffer do canvas. Assim a medida não depende do tamanho do monitor. Swap interval zero no Rust e `--disable-frame-rate-limit --disable-gpu-vsync` no Edge. O driver ou compositor ainda pode limitar a apresentação.
- Confira os PNGs em `player/target/comparacao/` antes de interpretar a tabela. A primeira execução de cada lado redesenha o instante de 13 s após medir. Compare horizonte, silhueta, pose e cor. O comparador verifica também a posição final. Arredondamento, rasterização e conversão para bytes podem mudar pixels.

## Como ler

O JSON de cada execução sai no stdout do player ou em `window.__resultado`. O comparador grava as 30 execuções em `player/target/comparacao/resultados.json`. A tabela mostra mediana, mínimo e máximo entre as cinco execuções de cada lado.

- FPS é 600 dividido pelos segundos reais medidos. Os tempos em ms vão de uma retomada do laço à próxima, incluindo espera. A mediana usa os dois centrais, p95 e p99 usam as posições 570 e 594 em ordem crescente.
- Primeiro quadro em ms vai do início da leitura do JSON já em memória até a retomada após o primeiro desenho. Exclui abertura de processo, criação de contexto, importação de módulos e transferência HTTP. Não mede quando o monitor mostrou o quadro.
- CPU em ms por quadro soma tempo de usuário e kernel dividido por 600. Rust usa GetProcessTimes. No Edge, o servidor lê SystemInfo.getProcessInfo por CDP no início e no fim. Inclui a comunicação nas bordas e o trabalho do navegador. Processos encerrados antes da segunda amostra podem escapar à conta.
- Memória em MiB é o conjunto residente após a medição, antes da captura. No Edge soma WorkingSet64 dos PIDs da instância isolada informados pelo CDP, incluindo navegador, GPU e renderizadores. Páginas compartilhadas podem contar mais de uma vez. Não mede VRAM.
- A GPU vem de GL_RENDERER ou WEBGL_debug_renderer_info. A comparação rejeita renderizadores de software conhecidos e nomes de modelo divergentes após remover detalhes do driver. Nomes diferentes para a mesma placa podem impedir a comparação. Duas placas idênticas não se distinguem pelo nome.

## Alcance e resultados

O ensaio compara macroquad/OpenGL e Three.js/WebGL no Edge, incluindo diferenças de envio de malhas, agrupamento, composição e agendamento. O WebGL mantém buffers de geometria e usa requestAnimationFrame. No modo Rust o macroquad reenvia as malhas; no Rust fixo só os cubos. Os dois usam next_frame. Não isola o custo da linguagem nem prevê Android, a cena completa, scripts, Rapier ou o editor.

Registre máquina, GPU, driver, versão do Edge, data e revisão. Preencha cada célula com mediana [mínimo–máximo]. Compare p95 e p99 além do FPS e confira se o ganho se mantém acima da variação entre rodadas.

### 16/12/2026 · RTX 4060, Windows 11

Duas sessões do comparador, com cinco rodadas por motor. Células com mediana [mínimo–máximo]. A primeira sessão parou antes do 4K.

| Sessão | Pixels | Motor | FPS | p95 ms | CPU ms/quadro | Primeiro ms | MiB |
|---|---|---|---|---|---|---|---|
| 1 | 1920 × 1080 | Rust fixo | 1475 [1440–1918] | 1,07 | 0,57 | 15 | 89 |
| 1 | 1920 × 1080 | WebGL | 998 [818–1050] | 1,40 | 3,71 | 97 | 733 |
| 1 | 1920 × 1080 | Rust | 633 [474–720] | 2,25 | 2,76 | 21 | 115 |
| 2 | 1920 × 1080 | Rust fixo | 548 [393–932] | 4,02 | 1,22 | 27 | 89 |
| 2 | 1920 × 1080 | WebGL | 845 [690–859] | 1,70 | 4,36 | 133 | 733 |
| 2 | 1920 × 1080 | Rust | 461 [125–576] | 3,12 | 3,23 | 27 | 112 |
| 2 | 3840 × 2160 | Rust fixo | 873 [459–981] | 1,76 | 1,04 | 29 | 89 |
| 2 | 3840 × 2160 | WebGL | 858 [736–955] | 1,50 | 4,28 | 126 | 730 |
| 2 | 3840 × 2160 | Rust | 425 [91–542] | 3,32 | 3,18 | 28 | 114 |

**FPS inconclusivo.** As sessões se contradizem em Full HD. Logo depois da segunda, outros programas ocupavam cerca de 50% da placa, que estava em modo econômico (P5). Repita com o computador livre.

**O que se repetiu nas duas sessões**, Rust fixo contra WebGL: de 3,6 a 6,5 vezes menos CPU por quadro, cerca de 8 vezes menos memória residente e o primeiro quadro de 4 a 6 vezes mais cedo. A memória do Edge inclui o navegador inteiro; num WebView do Android a diferença pode ser outra.

Imagens conferidas a olho em Full HD, Rust fixo e WebGL: terreno, cores, câmera e pose equivalentes.

**Leitura:** a cena é leve demais para limitar a placa de vídeo. Num jogo com sombras, água e efeitos, o custo da placa tende a ser o mesmo nos dois. Falta medir num Android antes de decidir ampliar o player.
