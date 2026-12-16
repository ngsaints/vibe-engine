#![no_std]

// Uma instância por contexto JS. O chamador preenche a grade e copia a rota
// antes da próxima chamada. Não há alocação nem callbacks durante a busca.
const MAX: usize = 128 * 128;
static mut GRADE: [u8; MAX] = [0; MAX];
static mut FILA: [u16; MAX] = [0; MAX];
static mut ANTERIOR: [u16; MAX] = [0; MAX];

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

#[no_mangle]
pub extern "C" fn grade() -> *mut u8 {
    core::ptr::addr_of_mut!(GRADE).cast()
}

#[no_mangle]
pub extern "C" fn rota() -> *const u16 {
    core::ptr::addr_of!(FILA).cast()
}

// Busca em largura com custo uniforme. A fila vira a saída em ordem inversa.
#[no_mangle]
pub unsafe extern "C" fn buscar(w: usize, h: usize, inicio: usize, fim: usize) -> usize {
    if w == 0 || h == 0 || w > 128 || h > 128 || inicio >= w * h || fim >= w * h {
        return 0;
    }
    for i in 0..w * h {
        ANTERIOR[i] = u16::MAX;
    }
    ANTERIOR[inicio] = inicio as u16;
    FILA[0] = inicio as u16;
    let (mut ler, mut gravar) = (0, 1);
    while ler < gravar {
        let mut p = FILA[ler] as usize;
        ler += 1;
        if p == fim {
            let mut n = 0;
            loop {
                FILA[n] = p as u16;
                n += 1;
                if p == inicio { return n; }
                p = ANTERIOR[p] as usize;
            }
        }
        let mut visitar = |q: usize| {
            if GRADE[q] != b'#' && ANTERIOR[q] == u16::MAX {
                ANTERIOR[q] = p as u16;
                FILA[gravar] = q as u16;
                gravar += 1;
            }
        };
        if p % w + 1 < w { visitar(p + 1); }
        if p + w < w * h { visitar(p + w); }
        if p % w > 0 { visitar(p - 1); }
        if p >= w { visitar(p - w); }
    }
    0
}
