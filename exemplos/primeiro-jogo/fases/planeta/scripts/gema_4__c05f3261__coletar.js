// Some quando o personagem principal chega perto e soma um ponto.
const DISTANCIA = 1.3;
const principal = () => scene.getObjectByProperty( 'uuid', scene.userData.principal );

function update() {
	const heroi = principal();
	if ( ! this.visible || ! heroi || heroi.position.distanceTo( this.position ) > DISTANCIA ) return;
	this.visible = false;
	jogo.dados.pontos = ( jogo.dados.pontos || 0 ) + 1;
	console.log( 'Pontos:', jogo.dados.pontos );
}
