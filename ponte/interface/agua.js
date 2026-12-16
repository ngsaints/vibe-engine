// Prévia animada da água dentro do editor (no jogo quem desenha é runtime/agua.js).
import * as THREE from 'three';
import { estado } from '../comum.js';
import { criarAguaDe } from '../runtime/agua.js';
import { abrirMascara, temAgua, CELULA } from '../runtime/agua-pintada.js';

/**
 * A água da prévia mora fora da cena e não deixa o clique passar por ela: este "picker" (o editor procura
 * por esse nome nos auxiliares) faz a superfície visível valer como o objeto da água. Num retângulo vale o
 * retângulo; na água pintada, só onde o pincel passou.
 */
function criarPicker(objeto) {
	const picker = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ visible: false }));
	picker.name = 'picker';
	picker.userData.object = objeto;
	picker.matrixAutoUpdate = false;
	const plano = new THREE.Plane(), ponto = new THREE.Vector3(), normal = new THREE.Vector3(), centro = new THREE.Vector3();
	let mascara = null, feita = null;
	picker.raycast = (raio, achados) => {
		const d = objeto.userData.agua;
		if (!d || !objeto.visible || objeto.geometry) return; // o oceano de um planeta se escolhe pelo planeta
		objeto.updateWorldMatrix(true, false);
		normal.set(0, d.emPe ? 0 : 1, d.emPe ? 1 : 0).transformDirection(objeto.matrixWorld);
		plano.setFromNormalAndCoplanarPoint(normal, centro.setFromMatrixPosition(objeto.matrixWorld));
		if (!raio.ray.intersectPlane(plano, ponto)) return;
		const distancia = raio.ray.origin.distanceTo(ponto);
		if (distancia < raio.near || distancia > raio.far) return;
		const local = objeto.worldToLocal(ponto.clone());
		const lado = d.emPe ? local.y : local.z;
		let dentro;
		if (d.pintada) {
			if (feita !== d.pintada.dados) { mascara = abrirMascara(d.pintada); feita = d.pintada.dados; }
			dentro = temAgua(mascara, local.x + (mascara.nx * CELULA) / 2 + mascara.x0 * CELULA, lado + (mascara.ny * CELULA) / 2 + mascara.y0 * CELULA);
		} else dentro = Math.abs(local.x) <= d.largura / 2 && Math.abs(lado) <= d.profundidade / 2;
		if (dentro) achados.push({ distance: distancia, point: ponto.clone(), object: picker });
	};
	return picker;
}

export function montarAgua() {
	const { editor } = estado;
	const vivas = new Map(); // uuid -> { superficie, chave }
	const inicio = performance.now();
	setInterval(() => {
		const agora = (performance.now() - inicio) / 1000; // o mesmo instante para todas as águas
		const presentes = new Set();
		if (!estado.jogando && !document.hidden) {
			editor.scene.traverse((objeto) => {
				const dados = objeto.userData.agua;
				if (!dados || !objeto.visible) return;
				presentes.add(objeto.uuid);
				// o traço do pincel muda só a máscara (ou as pinceladas): a superfície é aproveitada
				const chave = JSON.stringify({ ...dados, pintada: !!dados.pintada, pocas: undefined }) + (objeto.geometry ? objeto.geometry.uuid : '');
				let viva = vivas.get(objeto.uuid);
				if (viva?.chave !== chave) {
					viva?.superficie.descartar();
					viva?.picker.removeFromParent();
					viva = { superficie: criarAguaDe(objeto, { mergulho: false }), chave };
					viva.superficie.malha.matrixAutoUpdate = false;
					viva.picker = criarPicker(objeto);
					editor.sceneHelpers.add(viva.superficie.malha, viva.picker);
					vivas.set(objeto.uuid, viva);
				}
				const retrato = dados.pintada?.dados ?? JSON.stringify(dados.pocas ?? null);
				if (viva.retrato !== undefined && viva.retrato !== retrato) viva.superficie.repintar?.(dados.pintada ?? dados.pocas);
				viva.retrato = retrato;
				objeto.updateWorldMatrix(true, false);
				viva.superficie.malha.matrix.copy(objeto.matrixWorld);
				viva.superficie.malha.matrixWorldNeedsUpdate = true;
				viva.superficie.atualizar(editor.scene, objeto.matrixWorld, agora);
			});
		}
		const sumiram = [...vivas.keys()].filter((id) => !presentes.has(id));
		for (const id of sumiram) { vivas.get(id).superficie.descartar(); vivas.get(id).picker.removeFromParent(); vivas.delete(id); }
		if (vivas.size || sumiram.length) editor.signals.cameraChanged.dispatch(editor.camera); // redesenha a vista
	}, 40);
}
