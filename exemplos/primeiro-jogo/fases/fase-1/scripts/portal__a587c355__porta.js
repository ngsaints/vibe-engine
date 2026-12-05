// Quando o personagem principal encosta, vai para a próxima fase.
const DISTANCIA = 1.5;
const principal = () => scene.getObjectByProperty( 'uuid', scene.userData.principal );

function update() {
	const heroi = principal();
	if ( heroi && heroi.position.distanceTo( this.position ) < DISTANCIA ) jogo.proxima();
}
