# Use a instalação normal de Cargo ou o kit GNU isolado desta máquina.
$ErrorActionPreference = 'Stop'
$kit = Join-Path $HOME 'AppData/Local/VibeEngineDev'
$manifesto = Join-Path $PSScriptRoot 'Cargo.toml'
if (Test-Path -LiteralPath "$kit/lib/libshcore.a") {
    $env:RUSTUP_HOME = "$kit/rustup"
    $env:CARGO_HOME = "$kit/cargo"
    $env:Path = "$kit/cargo/bin;$env:Path"
    $env:RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'
    $env:RUSTFLAGS = '-Clink-self-contained=yes -Clinker-flavor=ld.lld -Clinker=rust-lld.exe'
    $env:WINAPI_NO_BUNDLED_LIBRARIES = '1'
    cargo rustc --locked --release --manifest-path $manifesto -- -L "native=$kit/lib"
} else {
    cargo build --locked --release --manifest-path $manifesto
}
exit $LASTEXITCODE
