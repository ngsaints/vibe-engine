// Animação de sprites durante o jogo. Dados em objeto.userData.sprite.

export function primeiroQuadro(dados) {
	return dados.animacoes?.[dados.atual]?.[0] ?? 0;
}

export function aplicarQuadro(textura, { colunas = 1, linhas = 1 }, quadro) {
	textura.repeat.set(1 / colunas, 1 / linhas);
	textura.offset.set((quadro % colunas) / colunas, 1 - (Math.floor(quadro / colunas) + 1) / linhas);
}

export function criarSprites(cena) {
	const itens = [];
	cena.traverse((objeto) => {
		const dados = objeto.userData.sprite;
		if (!dados || !objeto.material?.map) return;
		// Cada sprite precisa da própria textura para ter o próprio quadro.
		objeto.material = objeto.material.clone();
		objeto.material.map = objeto.material.map.clone();
		itens.push({ objeto, tempo: 0, tocando: null });
	});
	return {
		atualizar(dt) {
			for (const item of itens) {
				const dados = item.objeto.userData.sprite;
				if (item.tocando !== dados.atual) { item.tocando = dados.atual; item.tempo = 0; }
				else item.tempo += dt;
				const [de, ate] = dados.animacoes?.[dados.atual] ?? [0, dados.colunas * dados.linhas - 1];
				dados.quadro = de + (Math.floor(item.tempo * dados.fps) % (ate - de + 1));
				aplicarQuadro(item.objeto.material.map, dados, dados.quadro);
			}
		},
	};
}
