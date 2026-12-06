// Plugin de exemplo. Mostra os quatro recursos da API 1: botão, painel, receita e modelo de script.
// Guia completo: docs/PLUGINS.md. Copie esta pasta, troque o nome e mexa à vontade.

export default function ( vibe ) {

	const { elemento, botao } = vibe.ui;

	/** Conta o que há na fase aberta. */
	function contar() {

		const total = { objetos: 0, malhas: 0, luzes: 0, scripts: 0, triangulos: 0 };
		vibe.editor.scene.traverse( ( objeto ) => {

			if ( objeto === vibe.editor.scene ) return;
			total.objetos ++;
			if ( objeto.isLight ) total.luzes ++;
			if ( objeto.isMesh ) {

				total.malhas ++;
				const geometria = objeto.geometry;
				total.triangulos += geometria.index ? geometria.index.count / 3 : ( geometria.attributes.position?.count ?? 0 ) / 3;

			}

			total.scripts += vibe.editor.scripts[ objeto.uuid ]?.length ?? 0;

		} );
		return total;

	}

	const painel = vibe.painel( {
		titulo: 'Estatísticas da fase',
		montar( corpo ) {

			const total = contar();
			const linhas = [
				[ 'Objetos', total.objetos ],
				[ 'Malhas', total.malhas ],
				[ 'Luzes', total.luzes ],
				[ 'Scripts', total.scripts ],
				[ 'Triângulos', Math.round( total.triangulos ).toLocaleString( 'pt-BR' ) ],
			];
			for ( const [ nome, valor ] of linhas ) corpo.append( elemento( 'div', 'me-registro', `${nome}: ${valor}` ) );
			corpo.append( botao( 'Atualizar', () => painel.abrir() ) );

		},
	} );

	vibe.botao( 'Estatísticas da fase', () => painel.alternar() );

	vibe.receita( 'Piscar (liga e desliga)', `const INTERVALO = 0.5; // segundos
let tempo = 0;

function update( event ) {
	tempo += event.delta / 1000;
	if ( tempo < INTERVALO ) return;
	tempo = 0;
	this.visible = ! this.visible;
}
` );

	vibe.modeloDeScript( 'Vai e volta', `// Anda entre a posição inicial e um ponto, sem parar.
const DESLOCAMENTO = { x: 3, y: 0, z: 0 }; // metros
const VELOCIDADE = 1; // quanto maior, mais rápido
let tempo = 0, inicio = null;

function update( event ) {
	if ( inicio === null ) inicio = this.position.clone();
	tempo += event.delta / 1000 * VELOCIDADE;
	const t = ( Math.sin( tempo ) + 1 ) / 2;
	this.position.set( inicio.x + DESLOCAMENTO.x * t, inicio.y + DESLOCAMENTO.y * t, inicio.z + DESLOCAMENTO.z * t );
}
` );

}
