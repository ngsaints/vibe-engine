#![windows_subsystem = "windows"]

use std::{
    env,
    io::{BufRead, BufReader},
    os::windows::process::CommandExt,
    path::Path,
    process::{Child, Command, Stdio},
    sync::mpsc,
    thread,
    time::Duration,
};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

fn servidor(raiz: &Path) -> Command {
    let node = raiz.join("node/node.exe");
    let mut cmd = Command::new(if node.is_file() { node } else { "node.exe".into() });
    cmd.current_dir(raiz)
        .arg("servidor/servidor.mjs")
        .creation_flags(0x08000000); // CREATE_NO_WINDOW
    cmd
}

fn iniciar(raiz: &Path) -> Result<(Child, tauri::Url), Box<dyn std::error::Error>> {
    let mut filho = servidor(raiz)
        .arg("--desktop")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()?;
    let saida = filho.stdout.take().unwrap();
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        for linha in BufReader::new(saida).lines().map_while(Result::ok) {
            if let Some(url) = linha.strip_prefix("VIBE_READY ") {
                let _ = tx.send(url.to_owned());
            }
        }
    });
    let endereco = rx.recv_timeout(Duration::from_secs(30))?;
    let url = tauri::Url::parse(&endereco)?;
    if url.scheme() != "http" || url.host_str() != Some("127.0.0.1") || url.path() != "/editor/" {
        return Err("Endereço do editor inválido".into());
    }
    Ok((filho, url))
}

fn main() {
    let exe = env::current_exe().unwrap();
    let raiz = exe.parent().unwrap().to_owned();
    let pasta = raiz.clone();
    let resultado = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(janela) = app.get_webview_window("main") {
                let _ = janela.unminimize();
                let _ = janela.set_focus();
            }
        }))
        .setup(move |app| {
            let Ok((mut filho, url)) = iniciar(&pasta) else {
                avisar();
                app.handle().exit(1);
                return Ok(());
            };
            let origem = url.origin();
            // Sem permissões de IPC para a página. O editor continua usando a API local.
            let janela = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("Vibe Engine")
                .inner_size(1280., 800.)
                .min_inner_size(800., 540.)
                .maximized(true)
                .disable_drag_drop_handler()
                .on_navigation(move |destino| destino.origin() == origem)
                .build();
            if janela.is_err() {
                drop(filho.stdin.take());
                let _ = filho.wait();
                navegador(&pasta);
                app.handle().exit(0);
                return Ok(());
            }
            // Manter o stdin aberto enquanto o aplicativo existir.
            app.manage(filho);
            Ok(())
        })
        .run(tauri::generate_context!());
    if resultado.is_err() {
        navegador(&raiz);
    }
}

fn navegador(raiz: &Path) {
    if servidor(raiz).args(["--abrir", "--encerrar-ocioso", "--alternativa"]).spawn().is_err() {
        avisar();
    }
}

fn avisar() {
    #[link(name = "user32")]
    extern "system" {
        fn MessageBoxW(hwnd: usize, text: *const u16, title: *const u16, flags: u32) -> i32;
    }
    let mensagem: Vec<_> = "O servidor do editor não iniciou. Verifique se outra instalação está aberta ou se a porta está ocupada.\0".encode_utf16().collect();
    let titulo: Vec<_> = "Vibe Engine\0".encode_utf16().collect();
    unsafe { MessageBoxW(0, mensagem.as_ptr(), titulo.as_ptr(), 0x10); }
}
