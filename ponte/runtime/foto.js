// Desenha e captura na mesma tarefa, antes de o navegador limpar o canvas.
export function fotografar(desenhar, canvas, porCima) {
	desenhar();
	return (porCima ? juntar(canvas, porCima) : canvas).toDataURL('image/jpeg', 0.85);
}

/** O desenho do jogo com a interface por cima, num canvas só. */
export function juntar(canvas, porCima, destino = document.createElement('canvas')) {
	if (destino.width !== canvas.width || destino.height !== canvas.height) { destino.width = canvas.width; destino.height = canvas.height; }
	const ctx = destino.getContext('2d');
	ctx.drawImage(canvas, 0, 0);
	if (porCima) ctx.drawImage(porCima, 0, 0, destino.width, destino.height);
	return destino;
}
