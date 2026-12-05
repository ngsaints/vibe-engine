// Os efeitos prontos. quantidade, cor e tamanho são o que o usuário ajusta; as camadas derivam deles.
// Camada: n = fração da quantidade (ou fixo), s = fração do tamanho, vida em segundos, area/forma/y = onde nasce,
// vel/espalhar/radial = impulso, g = gravidade, arrasto, turbulencia, orbita (rad/s), tam = [início, fim],
// cores = [início, meio, fim], alfa, entra/sai = fração da vida para aparecer e sumir, soma = luz somada,
// forca = acima de 1 brilha com bloom, esticar = vira risco, tingir = aceita a cor escolhida.

export const TIPOS = {
	fogo: {
		quantidade: 180, cor: '#ff7a1a', tamanho: 0.45,
		luz: { cor: '#ff8a3a', forca: 6, alcance: 9, y: 0.8, tremer: true },
		camadas: [
			{ textura: 'chama', n: 0.42, s: 0.95, vida: [0.5, 1.05], forma: 'disco', area: [0.6, 0.1, 0.6], y: 0.15, vel: [0, 1.9, 0], espalhar: [0.15, 0.45, 0.15], g: -1.3, arrasto: 0.7, turbulencia: 2, tam: [1.25, 0.2], giro: 1.6, cores: ['#ffc654', '#f4560a', '#6e0c02'], alfa: 0.55, entra: 0.16, sai: 0.55, soma: true, forca: 1.25, tingir: true },
			{ textura: 'suave', fixo: 3, s: 3.6, vida: [0.5, 0.9], area: [0.12, 0.12, 0.12], y: 0.45, cores: ['#ff7a1a', '#ff5a0a', '#e63c00'], alfa: 0.09, entra: 0.5, sai: 0.5, soma: true, tingir: true },
			{ textura: 'suave', n: 0.14, s: 0.13, vida: [0.8, 1.8], forma: 'disco', area: [0.45, 0.1, 0.45], y: 0.25, vel: [0, 1.7, 0], espalhar: [0.5, 0.7, 0.5], g: -0.35, turbulencia: 3.5, tam: [1, 0.35], cores: ['#ffe29a', '#ff9a2e', '#ff3b0a'], soma: true, forca: 4, tremer: true, tingir: true },
			{ textura: 'fumaca', n: 0.16, s: 1.5, vida: [1.8, 2.8], forma: 'disco', area: [0.3, 0.1, 0.3], y: 1.05, vel: [0, 0.9, 0], espalhar: [0.15, 0.2, 0.15], turbulencia: 0.8, tam: [0.7, 2.2], giro: 0.8, cores: ['#3a2a24', '#332e2d', '#4b4949'], alfa: 0.3, entra: 0.3, sai: 0.6 },
		],
	},
	fumaca: {
		quantidade: 90, cor: '#9aa0aa', tamanho: 0.9,
		camadas: [
			{ textura: 'fumaca', n: 1, vida: [2.6, 4.2], forma: 'disco', area: [0.45, 0.1, 0.45], y: 0.2, vel: [0, 0.85, 0], espalhar: [0.2, 0.2, 0.2], g: -0.05, arrasto: 0.12, turbulencia: 0.6, tam: [0.55, 2.4], giro: 0.5, cores: ['#686d77', '#959ba5', '#c6cad1'], alfa: 0.5, entra: 0.15, sai: 0.65, tingir: true },
		],
	},
	chuva: {
		quantidade: 900, cor: '#bcd6ff', tamanho: 0.09,
		camadas: [
			{ textura: 'gota', n: 1, s: 0.42, vida: [0.75, 1.05], area: [22, 2, 22], vel: [0.7, -12, 0], espalhar: [0.15, 1.2, 0.15], g: 4, esticar: 0.05, cores: ['#bcd6ff', '#cfe1ff', '#e4eeff'], alfa: 0.55, entra: 0.08, sai: 0.12, forca: 1.15, tingir: true },
		],
	},
	neve: {
		quantidade: 700, cor: '#ffffff', tamanho: 0.12,
		camadas: [
			{ textura: 'floco', n: 0.85, s: 0.75, vida: [6, 9], area: [22, 3, 22], vel: [0, -1.05, 0], espalhar: [0.25, 0.25, 0.25], turbulencia: 0.9, variar: 0.5, cores: ['#ffffff', '#f4f8ff', '#e5f0ff'], alfa: 0.9, entra: 0.1, sai: 0.2, tingir: true },
			{ textura: 'suave', n: 0.15, s: 2.3, vida: [5, 7], area: [16, 3, 16], vel: [0.1, -1.35, 0], espalhar: [0.3, 0.2, 0.3], turbulencia: 1.2, cores: ['#ffffff', '#f4f8ff', '#e5f0ff'], alfa: 0.4, entra: 0.15, sai: 0.25, tingir: true },
		],
	},
	faisca: {
		quantidade: 110, cor: '#ffc24a', tamanho: 0.12,
		camadas: [
			{ textura: 'gota', n: 1, s: 0.42, vida: [0.35, 0.95], area: [0.1, 0.1, 0.1], vel: [0, 2.4, 0], radial: 3.4, g: 9, arrasto: 0.9, esticar: 0.065, cores: ['#fff6d0', '#ffc24a', '#ff5a10'], sai: 0.5, soma: true, forca: 3.5, tingir: true },
			{ textura: 'suave', fixo: 3, s: 5, vida: [0.12, 0.3], area: [0.08, 0.08, 0.08], cores: ['#fff0c0', '#ffb040', '#ff7a10'], alfa: 0.4, entra: 0.3, sai: 0.6, soma: true, forca: 1.4, tingir: true },
		],
	},
	magia: {
		quantidade: 150, cor: '#8a6bff', tamanho: 0.2,
		luz: { cor: '#8a6bff', forca: 4, alcance: 7, y: 0.2 },
		camadas: [
			{ textura: 'suave', n: 0.5, vida: [1.2, 2.2], forma: 'esfera', area: [1.3, 1.3, 1.3], vel: [0, 0.4, 0], espalhar: 0.12, orbita: 2.1, turbulencia: 0.5, tam: [1.1, 0.25], cores: ['#e9dcff', '#8a6bff', '#4fe3ff'], entra: 0.2, sai: 0.5, soma: true, forca: 2.2, tingir: true },
			{ textura: 'estrela', n: 0.16, s: 1.7, vida: [0.5, 1.1], forma: 'esfera', area: [1.6, 1.6, 1.6], vel: [0, 0.2, 0], orbita: 0.8, tam: [0.5, 1.1], giro: 1, cores: ['#ffffff', '#c9b8ff', '#7ef0ff'], entra: 0.4, sai: 0.45, soma: true, forca: 2.4, tremer: true, tingir: true },
			{ textura: 'suave', n: 0.6, s: 0.28, vida: [1.5, 2.8], forma: 'esfera', area: [2.1, 1.8, 2.1], vel: [0, 0.3, 0], orbita: 1.1, cores: ['#ffffff', '#a58cff', '#4fe3ff'], entra: 0.3, sai: 0.4, soma: true, forca: 2.6, tingir: true },
			{ textura: 'suave', fixo: 3, s: 7, vida: [1, 1.8], area: [0.2, 0.2, 0.2], cores: ['#8a6bff', '#7a5cff', '#4fb8ff'], alfa: 0.11, entra: 0.5, sai: 0.5, soma: true, tingir: true },
		],
	},
	poeira: {
		quantidade: 120, cor: '#d4bd99', tamanho: 0.18,
		camadas: [
			{ textura: 'fumaca', n: 0.6, s: 3.6, vida: [2.2, 3.8], area: [3.2, 0.4, 3.2], y: 0.15, vel: [0.45, 0.18, 0], espalhar: [0.2, 0.12, 0.2], turbulencia: 0.5, tam: [0.5, 1.9], giro: 0.4, cores: ['#bda17b', '#d0b993', '#e2d2b6'], alfa: 0.24, entra: 0.25, sai: 0.65, tingir: true },
			{ textura: 'floco', n: 0.7, s: 0.22, vida: [1.5, 3], area: [3.4, 0.8, 3.4], y: 0.3, vel: [0.7, 0.2, 0], espalhar: [0.35, 0.3, 0.35], turbulencia: 1.4, cores: ['#d9c6a6', '#cbb391', '#b59c78'], alfa: 0.7, entra: 0.2, sai: 0.4, tingir: true },
		],
	},
	explosao: {
		quantidade: 160, cor: '#ff8a1e', tamanho: 0.35, estouro: true,
		luz: { cor: '#ffa040', forca: 55, alcance: 16, y: 0.8 },
		camadas: [
			{ textura: 'chama', n: 0.3, s: 3.4, vida: [0.6, 1.2], forma: 'esfera', area: [0.7, 0.7, 0.7], radial: 3.8, arrasto: 3.2, g: -1.2, tam: [0.6, 1.55], giro: 1.6, cores: ['#ffc04a', '#ee4e08', '#2a0802'], alfa: 0.9, entra: 0.04, sai: 0.55, forca: 1.9, tingir: true },
			{ textura: 'suave', fixo: 2, s: 7.5, vida: [0.1, 0.18], tam: [0.55, 1.4], cores: ['#fff6dc', '#ffc868', '#ff8a20'], alfa: 0.65, entra: 0.05, sai: 0.8, soma: true, forca: 1.6, tingir: true },
			{ textura: 'anel', fixo: 1, s: 3, vida: [0.45, 0.45], variar: 0, tam: [0.5, 4.2], cores: ['#ffd090', '#ff9440', '#ff6010'], alfa: 0.35, entra: 0.05, sai: 0.8, soma: true, forca: 1.1, tingir: true },
			{ textura: 'gota', n: 0.6, s: 0.38, vida: [0.5, 1.4], radial: 10, vel: [0, 1.8, 0], g: 9.5, arrasto: 1.5, esticar: 0.055, cores: ['#ffd878', '#ff9a1e', '#e83a04'], sai: 0.5, soma: true, forca: 2.2, tingir: true },
			{ textura: 'fumaca', n: 0.2, s: 3.6, atraso: 0.25, vida: [1.7, 3], forma: 'esfera', area: [0.8, 0.8, 0.8], radial: 2, arrasto: 2, g: -0.55, turbulencia: 0.4, tam: [0.6, 1.9], giro: 0.6, cores: ['#3a2e29', '#55504f', '#85828a'], alfa: 0.45, entra: 0.15, sai: 0.65 },
		],
	},
	confete: {
		quantidade: 180, cor: '#ff4f8b', tamanho: 0.16, estouro: true,
		camadas: [
			{ textura: 'papel', n: 1, vida: [2, 3.4], area: [0.3, 0.1, 0.3], vel: [0, 6.5, 0], radial: 3.2, g: 6, arrasto: 1.6, turbulencia: 2.2, giro: 6, achatar: true, paleta: ['#ff4f8b', '#3fd0ff', '#ffd23f', '#7be36b', '#9a6bff'], cores: ['#ffffff', '#ffffff', '#ffffff'], entra: 0.02, sai: 0.2, forca: 1.15, tingir: true },
		],
	},
};
