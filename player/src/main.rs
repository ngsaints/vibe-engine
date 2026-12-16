use base64::{engine::general_purpose::STANDARD, Engine};
use macroquad::prelude::*;
use serde_json::Value;
use std::time::Instant;

// Recorte vertical do Vale. A fase é embutida no executável sem depender do editor.
const FASE: &str = include_str!("../../exemplos/primeiro-jogo/fases/fase-1/cena.json");
const PASSO: f32 = 1.0 / 120.0;

struct Vale {
    alturas: Vec<f32>,
    n: usize,
    lado: f32,
    inicio: Vec3,
}

fn posicao(o: &Value) -> Vec3 {
    let n = |i: usize| o["matrix"][i].as_f64().unwrap() as f32;
    vec3(n(12), n(13), n(14))
}

impl Vale {
    fn ler() -> Self {
        let dados: Value = serde_json::from_str(FASE).unwrap();
        let cena = &dados["scene"];
        let objetos = cena["object"]["children"].as_array().unwrap();
        let terreno = objetos.iter().find(|o| o["name"] == "terreno").unwrap();
        let inicio = posicao(objetos.iter().find(|o| o["name"] == "jogador").unwrap());
        let g = cena["geometries"]
            .as_array()
            .unwrap()
            .iter()
            .find(|g| g["uuid"] == terreno["geometry"])
            .unwrap();
        assert_eq!(g["nx"], g["nz"]);
        assert_eq!(g["largura"], g["profundidade"]);
        let n = g["nx"].as_u64().unwrap() as usize;
        let lado = g["largura"].as_f64().unwrap() as f32;
        let bytes = STANDARD.decode(g["alturas"].as_str().unwrap()).unwrap();
        assert_eq!(bytes.len(), n * n * 2);
        let base = posicao(terreno).y;
        let alturas = bytes
            .chunks_exact(2)
            .map(|p| base + i16::from_le_bytes([p[0], p[1]]) as f32 * 0.01)
            .collect();
        Self {
            alturas,
            n,
            lado,
            inicio,
        }
    }

    fn ponto(&self, x: usize, z: usize) -> Vec3 {
        let eixo = |i: usize| (i as f32 / (self.n - 1) as f32 - 0.5) * self.lado;
        vec3(eixo(x), self.alturas[z * self.n + x], eixo(z))
    }

    fn piso(&self, p: Vec3) -> f32 {
        let eixo = |v: f32| {
            let u = (v / self.lado + 0.5).clamp(0., 1.) * (self.n - 1) as f32;
            let i = (u as usize).min(self.n - 2);
            (i, u - i as f32)
        };
        let (x, u) = eixo(p.x);
        let (z, v) = eixo(p.z);
        let a = z * self.n + x;
        let h = &self.alturas;
        // Mesma diagonal da malha do editor, inclusive em rampas.
        if u + v <= 1. {
            h[a] * (1. - u - v) + h[a + 1] * u + h[a + self.n] * v
        } else {
            h[a + self.n + 1] * (u + v - 1.) + h[a + 1] * (1. - v) + h[a + self.n] * (1. - u)
        }
    }

    fn malhas(&self) -> Vec<Mesh> {
        let mut partes = Vec::new();
        let sol = vec3(-0.7, 1., 0.45).normalize();
        let fim = self.n - 1;
        for z0 in (0..fim).step_by(40) {
            for x0 in (0..fim).step_by(40) {
                let mut vertices = Vec::new();
                let mut indices = Vec::new();
                let x1 = fim.min(x0 + 40);
                let z1 = fim.min(z0 + 40);
                let linha = (x1 - x0 + 1) as u16;
                for z in z0..=z1 {
                    for x in x0..=x1 {
                        let p = self.ponto(x, z);
                        let dx = self.ponto(fim.min(x + 1), z) - self.ponto(x.saturating_sub(1), z);
                        let dz = self.ponto(x, fim.min(z + 1)) - self.ponto(x, z.saturating_sub(1));
                        let normal = dz.cross(dx).normalize();
                        let luz = 0.38 + 0.62 * normal.dot(sol).max(0.);
                        let grama = vec3(0.34, 0.61, 0.36);
                        let pedra = vec3(0.63, 0.60, 0.53);
                        let cor = grama.lerp(pedra, ((1. - normal.y) * 3.5).min(1.)) * luz;
                        let a = vertices.len() as u16;
                        vertices.push(Vertex::new2(
                            p,
                            Vec2::ZERO,
                            Color::new(cor.x, cor.y, cor.z, 1.),
                        ));
                        if x < x1 && z < z1 {
                            indices.extend([a, a + linha, a + 1, a + 1, a + linha, a + linha + 1]);
                        }
                    }
                }
                partes.push(Mesh {
                    vertices,
                    indices,
                    texture: None,
                });
            }
        }
        partes
    }
}

/// Terreno guardado uma vez na placa de vídeo. draw_mesh, do macroquad, reenvia tudo a cada quadro.
struct TerrenoFixo {
    pipeline: miniquad::Pipeline,
    blocos: Vec<(miniquad::Bindings, i32)>,
}

impl TerrenoFixo {
    fn novo(malhas: &[Mesh]) -> Self {
        use miniquad::*;
        let ctx = unsafe { get_internal_gl().quad_context };
        let shader = ctx
            .new_shader(
                ShaderSource::Glsl {
                    vertex: "#version 100
                        attribute vec3 pos; attribute vec4 cor; uniform mat4 mvp; varying lowp vec4 c;
                        void main() { gl_Position = mvp * vec4(pos, 1.0); c = cor / 255.0; }",
                    fragment: "#version 100
                        varying lowp vec4 c; void main() { gl_FragColor = c; }",
                },
                ShaderMeta {
                    images: vec![],
                    uniforms: UniformBlockLayout {
                        uniforms: vec![UniformDesc::new("mvp", UniformType::Mat4)],
                    },
                },
            )
            .unwrap();
        let pipeline = ctx.new_pipeline(
            &[BufferLayout::default()],
            &[
                VertexAttribute::new("pos", VertexFormat::Float3),
                VertexAttribute::new("cor", VertexFormat::Byte4),
            ],
            shader,
            PipelineParams {
                depth_test: Comparison::LessOrEqual,
                depth_write: true,
                ..Default::default()
            },
        );
        let blocos = malhas
            .iter()
            .map(|m| {
                let v: Vec<([f32; 3], [u8; 4])> =
                    m.vertices.iter().map(|v| (v.position.to_array(), v.color)).collect();
                let vertices = ctx.new_buffer(
                    BufferType::VertexBuffer,
                    BufferUsage::Immutable,
                    BufferSource::slice(&v),
                );
                let indices = ctx.new_buffer(
                    BufferType::IndexBuffer,
                    BufferUsage::Immutable,
                    BufferSource::slice(&m.indices),
                );
                let ligacao = Bindings {
                    vertex_buffers: vec![vertices],
                    index_buffer: indices,
                    images: vec![],
                };
                (ligacao, m.indices.len() as i32)
            })
            .collect();
        Self { pipeline, blocos }
    }

    fn desenhar(&self, alvo: &RenderTarget, fundo: Color, mvp: Mat4) {
        use miniquad::*;
        let mut gl = unsafe { get_internal_gl() };
        gl.flush();
        let ctx = gl.quad_context;
        ctx.begin_pass(
            Some(alvo.render_pass.raw_miniquad_id()),
            PassAction::clear_color(fundo.r, fundo.g, fundo.b, 1.),
        );
        ctx.apply_pipeline(&self.pipeline);
        ctx.apply_uniforms(UniformsSource::table(&mvp));
        for (ligacao, n) in &self.blocos {
            ctx.apply_bindings(ligacao);
            ctx.draw(0, *n, 1);
        }
        ctx.end_render_pass();
    }
}

fn desenhar(
    vale: &Vale,
    terreno: &[Mesh],
    p: Vec3,
    fase: f32,
    alvo: Option<&RenderTarget>,
    fixo: Option<&TerrenoFixo>,
) {
    let fundo = Color::from_rgba(164, 211, 239, 255);
    let mut olho = p + vec3(0., 3.5, 6.);
    olho.y = olho.y.max(vale.piso(olho) + 1.);
    let camera = Camera3D {
        position: olho,
        target: p + Vec3::Y,
        up: Vec3::Y,
        aspect: alvo.map(|a| a.texture.width() / a.texture.height()),
        render_target: alvo.cloned(),
        ..Default::default()
    };
    if let (Some(fixo), Some(alvo)) = (fixo, alvo) {
        fixo.desenhar(alvo, fundo, camera.matrix());
        set_camera(&camera);
    } else {
        set_camera(&camera);
        clear_background(fundo);
        for malha in terreno {
            draw_mesh(malha);
        }
    }
    let azul = Color::from_rgba(30, 48, 73, 255);
    for lado in [-1., 1.] {
        let passo = lado * fase.sin();
        draw_cube(
            p + vec3(lado * 0.16, 0.28, passo * 0.16),
            vec3(0.23, 0.56, 0.28),
            None,
            azul,
        );
        draw_cube(
            p + vec3(lado * 0.42, 0.9, -passo * 0.18),
            vec3(0.17, 0.55, 0.2),
            None,
            ORANGE,
        );
    }
    draw_cube(p + Vec3::Y * 0.91, vec3(0.63, 0.72, 0.43), None, ORANGE);
    draw_cube(p + Vec3::Y * 1.54, vec3(0.64, 0.49, 0.53), None, WHITE);
    draw_cube(p + vec3(0., 1.54, 0.27), vec3(0.47, 0.19, 0.04), None, azul);
    set_default_camera();
}

fn janela() -> macroquad::conf::Conf {
    let mut config = Conf {
        window_title: "Vibe Player | Vale".into(),
        window_width: 960,
        window_height: 540,
        ..Default::default()
    };
    if medir().is_some() {
        #[cfg(windows)]
        unsafe {
            SetProcessDPIAware();
        }
        config.window_resizable = false;
        config.sample_count = 1;
        config.platform.swap_interval = Some(0);
    }
    macroquad::conf::Conf {
        miniquad_conf: config,
        draw_call_index_capacity: 20000,
        draw_call_vertex_capacity: 4096,
        ..Default::default()
    }
}

#[macroquad::main(janela)]
async fn main() {
    let teste = std::env::args().any(|a| a == "--teste");
    if let Some(tamanho) = medir() {
        #[cfg(windows)]
        comparar(tamanho).await;
        #[cfg(not(windows))]
        panic!("--medir requer Windows");
        return;
    }
    let inicio = Instant::now();
    let vale = Vale::ler();
    let terreno = vale.malhas();
    let mut p = vale.inicio;
    let mut vy = 0.;
    let mut tempo = 0.;
    let mut salto = false;
    let mut quadros = 0;
    let mut no_ar = false;
    let mut pousou = false;
    let mut fase = 0.;
    let limite = vale.lado * 0.5 - 0.4;
    loop {
        if is_key_pressed(KeyCode::Escape) {
            break;
        }
        let tecla = |k| is_key_down(k) as i32 as f32;
        let direcao = if teste {
            -Vec3::Z
        } else {
            vec3(
                tecla(KeyCode::D) - tecla(KeyCode::A),
                0.,
                tecla(KeyCode::S) - tecla(KeyCode::W),
            )
            .normalize_or_zero()
        };
        salto |= is_key_pressed(KeyCode::Space) || (teste && quadros == 10);
        tempo += if teste {
            1. / 60.
        } else {
            get_frame_time().min(0.1)
        };
        while tempo >= PASSO {
            if salto && p.y <= vale.piso(p) + 0.001 {
                vy = 5.;
                no_ar = true;
            }
            salto = false;
            p += direcao * (4. * PASSO);
            p.x = p.x.clamp(-limite, limite);
            p.z = p.z.clamp(-limite, limite);
            vy -= 12. * PASSO;
            p.y += vy * PASSO;
            let piso = vale.piso(p);
            if p.y <= piso {
                p.y = piso;
                vy = 0.;
                pousou |= no_ar;
                no_ar = false;
            }
            fase += direcao.length() * PASSO * 10.;
            tempo -= PASSO;
        }
        desenhar(&vale, &terreno, p, fase, None, None);
        let azul = Color::from_rgba(30, 48, 73, 255);
        draw_rectangle(14., 14., 345., 36., azul);
        draw_text(
            &format!("VALE   |   WASD   Espaco   Esc   |   {} FPS", get_fps()),
            25.,
            38.,
            19.,
            WHITE,
        );
        if teste && quadros == 60 {
            if let Some(destino) = std::env::var_os("VIBE_CAPTURA") {
                get_screen_data().export_png(destino.to_str().unwrap());
            }
        }
        next_frame().await;
        quadros += 1;
        if teste && quadros == 120 {
            assert!(pousou && p.z < vale.inicio.z - 7. && p.y >= vale.piso(p));
            println!(
                "120 quadros, salto e pouso OK. Tempo total: {:?}",
                inicio.elapsed()
            );
            break;
        }
    }
}

fn medir() -> Option<(i32, i32)> {
    let mut args = std::env::args().skip_while(|a| a != "--medir");
    args.next()?;
    match args.next().as_deref() {
        None | Some("1920x1080") => Some((1920, 1080)),
        Some("3840x2160") => Some((3840, 2160)),
        _ => panic!("Use --medir 1920x1080 ou --medir 3840x2160"),
    }
}

#[cfg(windows)]
#[link(name = "user32")]
extern "system" {
    fn SetProcessDPIAware() -> i32;
}

#[cfg(windows)]
#[link(name = "opengl32")]
extern "system" {
    fn glGetString(nome: u32) -> *const std::ffi::c_char;
}

#[cfg(windows)]
fn processo() -> (f64, f64) {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> isize;
        fn GetProcessTimes(
            p: isize,
            inicio: *mut u64,
            fim: *mut u64,
            kernel: *mut u64,
            usuario: *mut u64,
        ) -> i32;
    }
    #[link(name = "psapi")]
    extern "system" {
        fn GetProcessMemoryInfo(p: isize, dados: *mut Contadores, tamanho: u32) -> i32;
    }
    #[repr(C)]
    #[derive(Default)]
    struct Contadores {
        tamanho: u32,
        faltas: u32,
        pico: usize,
        residente: usize,
        outros: [usize; 6],
    }
    let mut dados = Contadores::default();
    let tamanho = std::mem::size_of_val(&dados) as u32;
    let (mut kernel, mut usuario) = (0, 0);
    unsafe {
        let p = GetCurrentProcess();
        assert_ne!(GetProcessMemoryInfo(p, &mut dados, tamanho), 0);
        assert_ne!(
            GetProcessTimes(p, &mut 0, &mut 0, &mut kernel, &mut usuario),
            0
        );
    }
    (
        (kernel + usuario) as f64 / 10000.,
        dados.residente as f64 / 1048576.,
    )
}

#[cfg(windows)]
async fn comparar(tamanho: (i32, i32)) {
    let gpu = unsafe {
        let nome = glGetString(0x1F01); // GL_RENDERER
        assert!(!nome.is_null(), "GPU desconhecida");
        std::ffi::CStr::from_ptr(nome)
            .to_string_lossy()
            .into_owned()
    };
    for software in [
        "software",
        "swiftshader",
        "llvmpipe",
        "softpipe",
        "gdi generic",
        "basic render",
        "warp",
    ] {
        assert!(
            !gpu.to_lowercase().contains(software),
            "Renderização por software: {gpu}"
        );
    }
    let inicio = Instant::now();
    let vale = Vale::ler();
    let terreno = vale.malhas();
    let fixo = std::env::args()
        .any(|a| a == "--fixo")
        .then(|| TerrenoFixo::novo(&terreno));
    // Imagem do tamanho exato, mostrada depois na janela: o mesmo que o navegador faz com o canvas.
    let alvo = render_target_ex(
        tamanho.0 as u32,
        tamanho.1 as u32,
        RenderTargetParams {
            sample_count: 1,
            depth: true,
        },
    );
    let mut p = vale.inicio;
    let mut vy = 0.;
    let mut tempos = Vec::with_capacity(600);
    let mut primeiro = 0.;
    let mut cpu = 0.;
    let mut anterior = inicio;
    for i in 0..780 {
        if i == 180 {
            cpu = processo().0;
            anterior = Instant::now();
        }
        for _ in 0..2 {
            let velocidade = if i < 480 { -4. } else { 4. };
            p.z += velocidade * PASSO;
            vy -= 12. * PASSO;
            p.y += vy * PASSO;
            let piso = vale.piso(p);
            if p.y <= piso {
                p.y = piso;
                vy = 0.;
            }
        }
        desenhar(&vale, &terreno, p, (i + 1) as f32 / 6., Some(&alvo), fixo.as_ref());
        draw_texture_ex(
            &alvo.texture,
            0.,
            0.,
            WHITE,
            DrawTextureParams {
                dest_size: Some(vec2(screen_width(), screen_height())),
                flip_y: true,
                ..Default::default()
            },
        );
        next_frame().await;
        let agora = Instant::now();
        if i == 0 {
            primeiro = agora.duration_since(inicio).as_secs_f64() * 1000.;
        }
        if i >= 180 {
            tempos.push(agora.duration_since(anterior).as_secs_f64() * 1000.);
        }
        anterior = agora;
    }
    let (fim, memoria) = processo();
    if let Some(destino) = std::env::var_os("VIBE_CAPTURA") {
        desenhar(&vale, &terreno, p, 130., Some(&alvo), fixo.as_ref());
        unsafe { get_internal_gl() }.flush();
        alvo.texture.get_texture_data().export_png(destino.to_str().unwrap());
    }
    tempos.sort_unstable_by(f64::total_cmp);
    println!(
        "{}",
        serde_json::json!({
            "gpu": gpu, "largura": alvo.texture.width(), "altura": alvo.texture.height(),
            "fps": 600000. / tempos.iter().sum::<f64>(),
            "medianaMs": (tempos[299] + tempos[300]) / 2.,
            "p95Ms": tempos[569], "p99Ms": tempos[593],
            "cpuMs": (fim - cpu) / 600., "primeiroMs": primeiro,
            "memoriaMiB": memoria, "posicao": p.to_array()
        })
    );
}
