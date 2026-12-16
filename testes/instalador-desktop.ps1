# Teste interativo em pasta, atalhos e porta isolados. Execute depois de gerar o instalador.
$ErrorActionPreference = 'Stop'
$base = Join-Path ([IO.Path]::GetTempPath()) ('vibe-desktop-' + [guid]::NewGuid())
$pasta = Join-Path $base 'Vibe Engine'
$atalhos = Join-Path $base 'Atalhos'
$instalador = Join-Path $PSScriptRoot '..\instalador\vibe-engine-instalar.exe'
$anterior = $env:MEU_EDITOR_PORTA
$dados = $env:MEU_EDITOR_DADOS
$webview = $env:WEBVIEW2_USER_DATA_FOLDER
$app = $null
try {
    $env:MEU_EDITOR_DADOS = $pasta
    $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $base 'webview'
    $porta = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $porta.Start()
    $env:MEU_EDITOR_PORTA = $porta.LocalEndpoint.Port
    $porta.Stop()
    $url = "http://127.0.0.1:$env:MEU_EDITOR_PORTA/api/status"
    $inst = Start-Process -FilePath $instalador -ArgumentList "--silencioso --sem-abrir --pasta `"$pasta`" --atalhos-em `"$atalhos`"" -WindowStyle Hidden -PassThru -Wait
    if ($inst.ExitCode -ne 0) { throw "Instalador falhou: $($inst.ExitCode)" }
    $atalho = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $atalhos 'Vibe Engine.lnk'))
    $exe = Join-Path $pasta 'VibeEngine.exe'
    if ($atalho.TargetPath -ne $exe -or $atalho.Arguments) { throw 'Atalho incorreto' }
    $app = Start-Process -FilePath $exe -WorkingDirectory $pasta -WindowStyle Hidden -PassThru
    $status = $null
    for ($i = 0; $i -lt 60; $i++) {
        if ($app.HasExited) { throw "Tauri encerrou com $($app.ExitCode)" }
        try { $status = Invoke-RestMethod $url -TimeoutSec 2 } catch { $status = $null }
        if ($status.editorAberto -and $status.raiz -eq $pasta) { break }
        Start-Sleep -Milliseconds 500
    }
    if (!$status.editorAberto -or $status.raiz -ne $pasta) { throw 'Editor instalado sem conexão' }
    Write-Output 'Instalação isolada, atalho, janela Tauri e conexão do editor OK.'
    $app.Refresh()
    if (!$app.CloseMainWindow() -or !$app.WaitForExit(10000)) { throw 'Falha ao fechar a janela' }
    Start-Sleep -Seconds 2
    $ativo = $null
    try { $ativo = Invoke-RestMethod $url -TimeoutSec 2 } catch {}
    if ($ativo) { throw 'Servidor ainda ativo' }
    Write-Output 'Janela e servidor encerrados.'
} finally {
    if ($app -and !$app.HasExited) { $app.Kill(); $app.WaitForExit(5000) | Out-Null }
    $env:MEU_EDITOR_PORTA = $anterior
    $env:MEU_EDITOR_DADOS = $dados
    $env:WEBVIEW2_USER_DATA_FOLDER = $webview
    Write-Output "Pasta do teste: $base"
}
