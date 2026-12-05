// Desenha e captura na mesma tarefa, antes de o navegador limpar o canvas.
export function fotografar(desenhar, canvas) {
	desenhar();
	return canvas.toDataURL('image/jpeg', 0.85);
}
