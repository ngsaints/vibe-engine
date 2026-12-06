// Modelos prontos de script. Usados pelo painel Scripts e pela ação salvar_script (campo "modelo").
// "this" é o objeto; "scene" é a fase; o personagem principal é scene.userData.principal.

const principal = "const principal = () => scene.getObjectByProperty( 'uuid', scene.userData.principal );\n";

export const MODELOS_DE_SCRIPT = {
	vazio: {
		nome: 'Em branco',
		codigo: `// Um script é um conjunto de funções com nomes fixos. Apague o que não usar.
// "this" é este objeto (this.position, this.rotation, this.visible); "scene" é a fase;
// "jogo" cuida de fases e pontos (jogo.proxima(), jogo.dados.pontos). Receitas: botão Guia.
// Metros, Y para cima, ângulos em radianos.

function init() {
	// roda uma vez, quando o jogo começa
}

function update( event ) {
	// roda a cada quadro; event.delta é o tempo em milissegundos
}

function keydown( event ) {
	// uma tecla foi apertada: event.code
}
`,
	},
	girar: {
		nome: 'Girar',
		codigo: `const GRAUS_POR_SEGUNDO = 90;

function update( event ) {
	this.rotation.y += ( GRAUS_POR_SEGUNDO * Math.PI / 180 ) * event.delta / 1000;
}
`,
	},
	coletavel: {
		nome: 'Item coletável',
		codigo: `// Some quando o personagem principal chega perto e soma um ponto.
const DISTANCIA = 1.3;
${principal}
function update() {
	const heroi = principal();
	if ( ! this.visible || ! heroi || heroi.position.distanceTo( this.position ) > DISTANCIA ) return;
	this.visible = false;
	jogo.dados.pontos = ( jogo.dados.pontos || 0 ) + 1;
	console.log( 'Pontos:', jogo.dados.pontos );
}
`,
	},
	porta: {
		nome: 'Porta para a próxima fase',
		codigo: `// Quando o personagem principal encosta, vai para a próxima fase.
const DISTANCIA = 1.5;
${principal}
function update() {
	const heroi = principal();
	if ( heroi && heroi.position.distanceTo( this.position ) < DISTANCIA ) jogo.proxima();
}
`,
	},
	inimigo: {
		nome: 'Inimigo que persegue',
		codigo: `const VELOCIDADE = 2;
const ENXERGA = 10; // metros
const ALCANCE = 1;
${principal}
function update( event ) {
	const heroi = principal();
	if ( ! heroi ) return;
	const dx = heroi.position.x - this.position.x, dz = heroi.position.z - this.position.z;
	const distancia = Math.hypot( dx, dz );
	if ( distancia > ENXERGA ) return;
	if ( distancia < ALCANCE ) return jogo.reiniciar();
	const passo = VELOCIDADE * event.delta / 1000 / distancia;
	this.position.x += dx * passo;
	this.position.z += dz * passo;
	this.rotation.y = Math.atan2( dx, dz );
}
`,
	},
	tecla: {
		nome: 'Ação por tecla',
		codigo: `// Aperte E perto do objeto.
const DISTANCIA = 2.5;
${principal}
function keydown( event ) {
	const heroi = principal();
	if ( event.code !== 'KeyE' || ! heroi || heroi.position.distanceTo( this.position ) > DISTANCIA ) return;
	this.visible = ! this.visible;
}
`,
	},
};
