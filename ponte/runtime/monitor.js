// Amostra o último desenho do renderer. Não confunde quantidade de recursos com bytes.
export function monitorar(renderer) {
	const dados = globalThis.jogo?.desempenho ?? {};
	const painel = document.createElement('output');
	painel.style.cssText = 'position:fixed;top:max(12px,env(safe-area-inset-top));left:12px;z-index:2147483647;background:#101927ed;color:#91f5cf;border:1px solid #ffffff25;border-radius:10px;padding:9px 13px;font:12px/1.6 monospace;white-space:pre;pointer-events:none';
	painel.hidden = new URLSearchParams(location.search).get('monitor') !== '1';
	document.body.append(painel);
	function alternar(e) {
		if (e.key === 'F8' && !e.repeat) painel.hidden = !painel.hidden;
	}
	window.addEventListener('keydown', alternar);
	let inicio = performance.now(), quadros = 0;
	return {
		atualizar() {
			const agora = performance.now();
			const tempo = agora - inicio;
			if (document.hidden || tempo > 1500) {
				inicio = agora;
				quadros = 0;
				return;
			}
			quadros++;
			if (tempo < 500) return;
			const { render, memory } = renderer?.info ?? {};
			Object.assign(dados, {
				fps: Math.round(1000 * quadros / tempo), ms: +(tempo / quadros).toFixed(1),
				chamadas: render?.drawCalls ?? render?.calls, triangulos: render?.triangles,
				texturas: memory?.textures, geometrias: memory?.geometries,
			});
			if (!painel.hidden) painel.textContent = [
				`${dados.fps} FPS   ${dados.ms} ms`,
				`${dados.chamadas ?? '–'} chamadas · ${dados.triangulos ?? '–'} triângulos`,
				`${dados.texturas ?? '–'} texturas · ${dados.geometrias ?? '–'} geometrias`,
			].join('\n');
			inicio = agora;
			quadros = 0;
		},
		parar() {
			window.removeEventListener('keydown', alternar);
			painel.remove();
		},
	};
}
