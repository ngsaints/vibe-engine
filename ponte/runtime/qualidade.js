// Perfil de qualidade ("alta" ou "celular"): reduz trabalho da placa de vídeo em celulares sem mudar o computador.
let perfil = null;

/** 'alta' ou 'celular'. Ordem: ?qualidade= na URL, globalThis.MEU_JOGO.qualidade, depois detecção de tela de toque. */
export function perfilDeQualidade() {
	if (perfil) return perfil;
	const param = typeof location === 'object' ? new URLSearchParams(location.search).get('qualidade') : null;
	if (param === 'alta' || param === 'celular') return (perfil = param);
	const fixo = globalThis.MEU_JOGO?.qualidade;
	if (fixo === 'alta' || fixo === 'celular') return (perfil = fixo);
	const toque = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
	return (perfil = toque ? 'celular' : 'alta');
}

export const ehCelular = () => perfilDeQualidade() === 'celular';

/** Limita a filtragem anisotrópica em celulares para poupar memória e largura de banda. */
export const anisotropia = (valor) => (ehCelular() ? Math.min(valor, 2) : valor);

/**
 * No celular, limita a resolução inicial a 1.5x e ajusta dinamicamente pelo FPS em janelas de 2 s:
 * abaixo de 45 FPS cai 0.25 (mínimo 0.75); acima de 58 FPS por duas janelas seguidas sobe 0.25.
 */
export function ajustarResolucao(renderer) {
	if (!renderer || !ehCelular()) return { atualizar() {}, parar() {} };
	const teto = Math.min(globalThis.devicePixelRatio || 1, 1.5);
	const minimo = Math.min(0.75, teto);
	let escala = teto, tempo = 0, quadros = 0, boas = 0;
	renderer.setPixelRatio(escala);
	return {
		atualizar(dt) {
			if (dt <= 0 || dt > 0.25) return; // ignora pausas longas (ex.: aba em segundo plano)
			tempo += dt;
			quadros++;
			if (tempo < 2) return;
			const fps = quadros / tempo;
			tempo = 0;
			quadros = 0;
			let proxima = escala;
			if (fps < 45) {
				boas = 0;
				proxima = Math.max(minimo, escala - 0.25);
			} else if (fps > 58) {
				boas++;
				if (boas >= 2) {
					boas = 0;
					proxima = Math.min(teto, escala + 0.25);
				}
			} else {
				boas = 0;
			}
			if (proxima !== escala) {
				escala = proxima;
				renderer.setPixelRatio(escala);
			}
		},
		parar() {},
	};
}
