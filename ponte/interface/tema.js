// Aplica o tema (tema.css) e reúne os ícones SVG e os nomes exibidos na interface.
// Regra visual: nada de emoji ou caractere fazendo papel de ícone. Ícone novo entra aqui.

const GUARDADO = 'me-tema';

/** O tema escolhido; na primeira vez, o do sistema. */
export const temaAtual = () => localStorage.getItem(GUARDADO) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro');

/** Veste a página (e avisa a vista 3D, que escolhe o fundo e a grade). */
export function aplicarTema(tema, lembrar = false) {
	document.documentElement.dataset.tema = tema;
	if (lembrar) localStorage.setItem(GUARDADO, tema);
	window.dispatchEvent(new Event('me-tema'));
}

/** Veste o editor. Devolve uma promessa que termina quando a folha de estilo chegou. */
export function montarTema() {
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = '/ponte/interface/tema.css';
	const vestido = new Promise((ok) => { link.onload = link.onerror = ok; });
	document.body.appendChild(link); // depois do main.css (que fica no body) para prevalecer
	// O estilo original escurece sozinho conforme o sistema. Quem manda no claro e no escuro é o nosso tema.css.
	for (const folha of document.styleSheets) {
		if (!folha.href?.endsWith('/css/main.css')) continue;
		for (let i = folha.cssRules.length - 1; i >= 0; i--) {
			if (folha.cssRules[i].conditionText?.includes('prefers-color-scheme: dark')) folha.deleteRule(i);
		}
	}
	aplicarTema(temaAtual());
	return vestido;
}

/** Tira a tela de abertura (posta pelo index.html do editor). */
export const mostrarEditor = () => document.documentElement.classList.remove('me-abrindo');

// Grade de 24, traço 1.75, pontas arredondadas.
const svg = (conteudo) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${conteudo}</svg>`;
const cheio = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`;
const ponto = (x, y, r = 1.7) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;

export const ICONES = {
	jogar: svg(cheio('M8 5.9c0-.9 1-1.5 1.8-1l9.300 6.100c.7.5.7 1.5 0 2L9.800 19.100c-.8.500-1.800-.1-1.8-1z')),
	parar: svg('<rect x="6.5" y="6.5" width="11" height="11" rx="2.500" fill="currentColor" stroke="none"/>'),
	janela: svg('<path d="M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/><path d="M14 4h6v6M20 4l-9 9"/>'),
	conteudo: svg('<path d="M3.500 7.500a2 2 0 0 1 2-2h3.700l2.2 2.4h7.1a2 2 0 0 1 2 2v7.100a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>'),
	plugins: svg('<rect x="3.500" y="13.500" width="7" height="7" rx="1.800"/><rect x="13.500" y="13.500" width="7" height="7" rx="1.800"/><rect x="3.500" y="3.500" width="7" height="7" rx="1.800"/><path d="M17 3.500v7M13.500 7h7"/>'),
	ajuda: svg('<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .9-1 1.700M12 17h.01"/>'),
	atalhos: svg('<rect x="2.500" y="6" width="19" height="12" rx="3"/><path d="M6.500 10h.01M10.200 10h.01M13.800 10h.01M17.500 10h.01M8.500 14h7"/>'),
	ia: svg('<path d="M11 4.500c.7 3.900 2.600 5.800 6.500 6.500-3.900.7-5.8 2.600-6.500 6.500-.7-3.9-2.600-5.8-6.500-6.500 3.900-.7 5.800-2.600 6.5-6.500z"/><path d="M18.500 16v4M16.500 18h4"/>'),
	fases: svg('<path d="M12 3.800 20.500 8 12 12.200 3.500 8z"/><path d="M3.500 12 12 16.200 20.500 12M3.500 16 12 20.200 20.500 16"/>'),
	mapa: svg('<path d="M9 5 4 7v12l5-2 6 2 5-2V5l-5 2z"/><path d="M9 5v12M15 7v12"/>'),
	modo: svg('<path d="M12 3.500 19.500 7.700v8.600L12 20.500l-7.500-4.200V7.700z"/><path d="M4.800 7.900 12 12l7.200-4.1M12 12v8.2"/>'),
	projeto: svg('<rect x="3.500" y="7.500" width="17" height="12" rx="2.800"/><path d="M9 7.500V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.500M3.500 12.500h17M10.500 12.500v2h3v-2"/>'),
	pacote: svg('<path d="M4 9.500v8a2.500 2.500 0 0 0 2.500 2.500h11a2.500 2.500 0 0 0 2.500-2.500v-8"/><path d="M12 15V3.800M7.800 8 12 3.800 16.200 8"/>'),
	abrir: svg('<path d="M4 9.500v8a2.500 2.500 0 0 0 2.500 2.500h11a2.500 2.500 0 0 0 2.500-2.500v-8"/><path d="M12 3.500v11.200M7.800 10.500 12 14.700l4.200-4.200"/>'),
	planeta: svg('<circle cx="12" cy="12" r="6"/><path d="M6.300 10.200C4 11 2.700 12.200 3 13.500c.5 2.100 5.200 2.300 10.600.5s9.200-4.900 7.9-6.900c-.6-1-2.400-1.300-4.7-.9"/>'),
	terreno: svg('<path d="M3 18.500 9.200 8.300l3.6 5.600 2.200-3 6 7.600z"/><circle cx="17" cy="6" r="1.900"/>'),
	efeitos: svg('<path d="M12 3v3.500M12 17.500V21M3 12h3.500M17.500 12H21M5.800 5.800l2.400 2.4M15.800 15.8l2.4 2.4M18.200 5.800l-2.4 2.4M8.200 15.800l-2.4 2.4"/>'),
	camera: svg('<rect x="3" y="7" width="13" height="11" rx="3"/><path d="m16 11.500 5-3v8l-5-3"/>'),
	personagem: svg('<circle cx="12" cy="7" r="3.200"/><path d="M5.500 20c0-3.900 2.900-6.500 6.500-6.500s6.500 2.600 6.500 6.500"/>'),
	olho: svg('<path d="M2.800 12S6 5.800 12 5.800 21.200 12 21.200 12 18 18.200 12 18.200 2.800 12 2.800 12z"/><circle cx="12" cy="12" r="2.700"/>'),
	certo: svg('<circle cx="12" cy="12" r="8.500"/><path d="m8.300 12.300 2.600 2.600 4.900-5.300"/>'),
	furo: svg('<ellipse cx="12" cy="13" rx="8" ry="4.500" stroke-dasharray="3 2.600"/><path d="M12 3.500v7M9.500 8l2.500 2.500L14.500 8"/>'),
	tapar: svg('<ellipse cx="12" cy="14" rx="8" ry="4.500"/><path d="M12 10.500v-7M9.500 6 12 3.500 14.500 6"/>'),
	codigo: svg('<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14"/>'),
	luz: svg('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>'),
	lampada: svg('<path d="M9.500 17.500h5M10.500 20.500h3M12 3.500a6 6 0 0 0-3.500 10.900c.7.600 1 1.2 1 2.1h5c0-.9.300-1.500 1-2.1A6 6 0 0 0 12 3.500z"/>'),
	fechar: svg('<path d="M7 7l10 10M17 7 7 17"/>'),
	mais: svg('<path d="M12 5.500v13M5.500 12h13"/>'),
	opcoes: svg(ponto(5.5, 12) + ponto(12, 12) + ponto(18.5, 12)),
	bandeira: svg('<path d="M6 20.500V4.500M6 5h11.500l-2.8 4 2.8 4H6"/>'),
	ajustes: svg('<path d="M4 7h9M18.500 7H20M4 17h3.500M13 17h7"/><circle cx="15.700" cy="7" r="2.500"/><circle cx="10.200" cy="17" r="2.500"/>'),
	editar: svg('<path d="M4.500 19.500 5.500 15 15.800 4.700a2.100 2.100 0 0 1 3 3L8.500 18z"/><path d="m13.800 6.700 3 3"/>'),
	duplicar: svg('<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="2.500"/><path d="M15.500 8.500V6.500a2.500 2.500 0 0 0-2.5-2.5H6.500A2.500 2.500 0 0 0 4 6.500V13a2.500 2.500 0 0 0 2.500 2.500h2"/>'),
	lixeira: svg('<path d="M4.500 7h15M9.500 7V5.500A1.500 1.500 0 0 1 11 4h2a1.500 1.500 0 0 1 1.5 1.5V7M6.500 7l.8 11a2 2 0 0 0 2 1.900h5.4a2 2 0 0 0 2-1.9l.8-11M10 11v5M14 11v5"/>'),
	imagem: svg('<rect x="3.500" y="4.500" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.600"/><path d="m5 17.500 5-4.500 3.500 3 2.5-2 4 3.5"/>'),
	som: svg('<path d="M9.500 17.500V6l10-2v11.500"/><circle cx="7" cy="17.500" r="2.500"/><circle cx="17" cy="15.500" r="2.500"/>'),
	filme: svg('<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M3.500 9.500h17M8 5l2 4.500M13.500 5l2 4.5"/>'),
	objeto: svg('<path d="M12 4 19 8v8l-7 4-7-4V8z"/><path d="M5 8l7 4 7-4M12 12v8"/>'),
	fisica: svg('<path d="M12 4v10M8 10l4 4 4-4M5 19.500h14"/>'),
	movimento: svg('<path d="M5 10a7 7 0 0 1 12-3.500L19 9M19 4v5h-5M19 14a7 7 0 0 1-12 3.500L5 15M5 20v-5h5"/>'),
	cima: svg('<path d="M12 18.500v-13M6.500 11 12 5.500 17.500 11"/>'),
	baixo: svg('<path d="M12 5.500v13M6.500 13l5.500 5.500 5.5-5.5"/>'),
	direita: svg('<path d="M5.500 12h13M13 6.500l5.500 5.500-5.5 5.5"/>'),
	esquerda: svg('<path d="M18.500 12h-13M11 6.500 5.500 12 11 17.500"/>'),
	suavizar: svg('<path d="M3.500 10c2.800-3.5 5.7 3.500 8.5 0s5.700-3.500 8.5 0M3.500 16c2.800-3.5 5.700 3.500 8.500 0s5.700-3.500 8.500 0"/>'),
	aplanar: svg('<path d="M12 4v9M8 9l4 4 4-4M4 18h16"/>'),
	pintar: svg('<path d="M19.800 4.200a2 2 0 0 0-2.800 0l-7.500 8 2.800 2.800 8-7.500a2.200 2.200 0 0 0-.5-3.300z"/><path d="M9.500 14c-2.5 0-3.5 1.500-3.5 3.500 0 1-.8 2-2 2.500 3.500 1 7.500.3 7.500-3.5"/>'),
	atualizar: svg('<path d="M19 12a7 7 0 1 1-2.3-5.2L19 9M19 4v5h-5"/>'),
	desfazer: svg('<path d="M8 6 4 10l4 4M4 10h10a5.500 5.500 0 0 1 0 11h-3"/>'),
	fogo: svg('<path d="M12 3.500c.8 3.8 5.5 5.700 5.500 10.500a5.500 5.500 0 0 1-11 0c0-2.200 1-3.700 2.3-4.800.2 1.7 1 2.600 2.2 2.600.3-3-1.200-5.1 1-8.300z"/>'),
	fumaca: svg('<path d="M7.500 18.500h9a4 4 0 0 0 .4-8 5.500 5.500 0 0 0-10.6 1.200 3.500 3.500 0 0 0 1.2 6.8z"/>'),
	chuva: svg('<path d="M7.500 14.500h9a3.600 3.600 0 0 0 .4-7.2 5.200 5.2 0 0 0-10 1.2 3.100 3.100 0 0 0 .6 6z"/><path d="M8.500 17.500 7.500 20M13 17.500 12 20M17.500 17.500l-1 2.5"/>'),
	neve: svg('<path d="M12 3.500v17M4.600 7.800l14.800 8.400M19.4 7.800 4.600 16.200M9.800 4.800 12 6.800l2.2-2M9.800 19.200l2.2-2 2.200 2"/>'),
	faisca: svg('<path d="M13 3.500 6 13.500h5.2l-.7 7 7.5-10.500h-5.3z"/>'),
	magia: svg('<path d="m4.500 19.500 10-10M16 4v3M16 12v2M11 6h2M19.500 8.500H22M13.800 8.800l1.9 1.9"/>'),
	poeira: svg(ponto(7, 9, 1.5) + ponto(13, 6.5, 1.1) + ponto(17.5, 11, 1.8) + ponto(10, 15, 2) + ponto(16, 17.5, 1.2) + ponto(5.5, 18, 1)),
	explosao: svg('<path d="m12 3 2 5 5-2-2 5 4.500 2-5 1.500 1.5 5.500-4.500-3-2.5 4.5-1-5.500-5.500 1 3.5-4L3 9.500l5.5-.5L7.500 4z"/>'),
	grama: svg('<path d="M4 20c.3-4.500 1.6-7.500 4-9.500-.4 3.5.2 6.5 1 9.500M10 20c-.2-7 1-12 3.500-15.500-.6 5.500 0 10.5 1 15.500M16 20c.2-3.800 1.600-6.800 4-8.5-1 2.8-1.2 5.500-1 8.500M3 20h18"/>'),
	flor: svg('<circle cx="12" cy="8.500" r="2.200"/><path d="M12 6.300c-.8-3-4.5-2-3.7.5-2.8.200-2.500 4 .3 3.8-1.3 2.600 2 4.300 3.4 1.9 1.400 2.4 4.7.7 3.4-1.9 2.800.2 3.100-3.600.3-3.8.800-2.500-2.900-3.500-3.7-.5zM12 12.5V21M12 18c-1.5-2-3.5-2.500-5-2"/>'),
	arrancar: svg('<path d="m8.500 19.500-4-4a1.800 1.8 0 0 1 0-2.5l8-8a1.800 1.800 0 0 1 2.500 0l4.500 4.500a1.800 1.800 0 0 1 0 2.500l-7.500 7.500zM8 9.500l6.500 6.500M8.500 19.500H20"/>'),
	tema: svg('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'),
	agua: svg('<path d="M12 3.500c3 3.600 5 6.100 5 8.600a5 5 0 0 1-10 0c0-2.500 2-5 5-8.600z"/><path d="M3.500 19.500c1.400-1.600 2.8-1.600 4.300 0s2.800 1.600 4.2 0 2.800-1.600 4.300 0 2.800 1.600 4.2 0"/>'),
	interface: svg('<rect x="3" y="4.500" width="18" height="15" rx="2.500"/><path d="M6.500 8h6"/><rect x="8" y="12" width="8" height="4" rx="1.500"/>'),
	painel: svg('<rect x="4" y="5" width="16" height="14" rx="2.500"/><path d="M4 9.500h16"/>'),
	texto: svg('<path d="M5 7V5.500h14V7M12 5.500v13M9.500 18.500h5"/>'),
	botao: svg('<rect x="3" y="7.500" width="18" height="9" rx="3"/><path d="M8.500 12h7"/>'),
	barra: svg('<rect x="3" y="9" width="18" height="6" rx="3"/><path d="M6 12h7"/>'),
	pausa: svg('<path d="M9 6.500v11M15 6.500v11"/>'),
	clique: svg('<path d="m10 10 9.500 3.600-4.200 1.7-1.7 4.200zM7 3.800v2.400M3.800 7h2.400M4.800 11.700l1.700-1.7M11.700 4.800 10 6.500"/>'),
	animar: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 15.500h18M8 15.500v3.500M16 15.500v3.500"/><path d="m12 7.500 2.800 2.800-2.8 2.800-2.8-2.800z"/>'),
	chave: svg('<path d="m12 4.500 7.500 7.500-7.5 7.500L4.500 12z"/>'),
	gravar: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500" fill="currentColor" stroke="none"/>'),
	osso: svg('<path d="m9 15 6-6"/><path d="M15 9a2.600 2.600 0 1 1 2.700-4.2A2.600 2.600 0 1 1 15 9zM9 15a2.600 2.600 0 1 1-2.700 4.2A2.600 2.600 0 1 1 9 15z"/>'),
	confete: svg('<path d="M4.500 19.500 9 8.500l6.500 6.5zM14 5.500c1 .8 1 2 0 3M17 11.500c1.200-.8 2.4-.6 3.200.2M18.500 4.500h.01M20 8h.01M10.500 4h.01"/>'),
};

/** Nomes para mostrar ao usuário (os identificadores internos não têm acento). */
const NOMES = {
	fogo: 'Fogo', fumaca: 'Fumaça', chuva: 'Chuva', neve: 'Neve', faisca: 'Faísca', magia: 'Magia', poeira: 'Poeira', explosao: 'Explosão', confete: 'Confete',
	automatico: 'Automático', grama: 'Grama', terra: 'Terra', pedra: 'Pedra', areia: 'Areia',
	plano: 'Plano', colinas: 'Colinas', montanhas: 'Montanhas', ilha: 'Ilha',
	girar: 'Girar', flutuar: 'Flutuar', vaivem: 'Vai e vem', pulsar: 'Pulsar',
	norte: 'Norte', sul: 'Sul', leste: 'Leste', oeste: 'Oeste',
	flores: 'Flores', lago: 'Lago', mar: 'Mar', tropical: 'Tropical', pantano: 'Pântano',
};
export const nomeDe = (id) => NOMES[id] ?? id;

/** Elemento com um ícone, para usar fora de botões. */
export function icone(nome, classe = '') {
	const e = document.createElement('span');
	e.className = ('me-icone ' + classe).trim();
	e.innerHTML = ICONES[nome]; // somente os SVGs fixos deste arquivo
	return e;
}
