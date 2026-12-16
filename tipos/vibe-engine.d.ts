// Gerado por node verificar.mjs --atualizar-mapa a partir de compartilhado/tipos-script.mjs. Não edite à mão.
// Tipos dos scripts da Vibe Engine, para o VS Code e outros editores. Veja docs/SCRIPTS.md ("Autocompletar fora do editor").
// O three.js vem do pacote @types/three: npm install --save-dev @types/three
import type * as THREE_TIPOS from 'three';

// O three.js inteiro, tipos e valores, também como o nome global THREE (como nos scripts).
export * from 'three';
export as namespace THREE;

declare global {
	/** Fases, pontos e interface do jogo. */
	interface Jogo {
		/** Menor caminho na grade de S até G, evitando #. Sem rota retorna uma lista vazia. */
		readonly navegacao: { calcularRota(grade: string[]): Promise<{ x: number, y: number }[]> };
		/** FPS, ms por quadro, chamadas, triangulos, texturas e geometrias. F8 abre o monitor. */
		readonly desempenho: any;
		/** Sobrevive entre as fases: pontos, chaves, vidas. Textos da interface mostram com {pontos}. */
		dados: Record<string, any>;
		/** Id da fase atual. */
		readonly fase: string;
		/** Nome da fase atual. */
		readonly nomeFase: string;
		/** Se o jogo está pausado. */
		readonly pausado: boolean;
		/** Vai para uma fase, pelo id ou pelo nome. */
		irPara( fase: string ): void;
		/** Vai para a próxima fase; depois da última, volta à inicial. */
		proxima(): void;
		/** Reinicia a fase atual. */
		reiniciar(): void;
		/** Volta à fase inicial e zera os dados. */
		inicio(): void;
		/** Abre uma tela da interface (por exemplo, "pausa"). */
		abrir( tela: string ): void;
		/** Fecha uma tela da interface. */
		fechar( tela: string ): void;
		/** Pausa ou continua o jogo. Sem argumento, alterna. */
		pausar( pausar?: boolean ): void;
		/** Chama a função quando o jogador clica no botão ou no objeto 3D com esse nome. */
		aoClicar( nome: string, funcao: () => void ): void;
		/** Faz o clique, como se fosse o jogador. Devolve false se não achou. */
		clicar( nome: string ): boolean;
		/** O elemento HTML de um item da interface, para mexer no CSS. */
		elemento( nome: string ): HTMLElement|null;
		/** Telas abertas e textos mostrados agora. */
		interface(): { abertas: string[], pausado: boolean, textos: string[] };
	}

	/** O reprodutor do jogo. */
	interface Player {
		/** O elemento onde o jogo é desenhado. */
		dom: HTMLElement;
		width: number;
		height: number;
	}

	/** Argumento de update( event ). */
	interface EventoDeQuadro {
		/** Tempo desde o início do jogo, em milissegundos. */
		time: number;
		/** Tempo do quadro, em milissegundos. */
		delta: number;
	}

	/** A fase. scene.getObjectByName( "nome" ) acha um objeto. */
	const scene: THREE_TIPOS.Scene;
	/** A câmera do jogo. */
	const camera: THREE_TIPOS.PerspectiveCamera;
	/** O desenhista da cena. */
	const renderer: THREE_TIPOS.WebGLRenderer;
	/** O reprodutor do jogo. */
	const player: Player;
	/** Fases, pontos e interface. */
	const jogo: Jogo;
}

export {};
