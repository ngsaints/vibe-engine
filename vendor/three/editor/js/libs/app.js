/* global THREE */ /* assigned at ./app/index.html */

const APP = {

	Player: function () {

		let renderer;

		const loader = new THREE.ObjectLoader();
		let camera, scene;
		let sistemas; // [Meu Editor] fisica, sprites...
		// A cena do Player é uma cópia criada por ObjectLoader. Os sistemas
		// gerenciam separadamente os recursos compartilhados que adicionam depois.
		function recursosDaCena( cena ) {

			const recursos = new Set();
			for ( const fundo of [ cena.background, cena.environment ] ) if ( fundo?.isTexture ) recursos.add( fundo );
			cena.traverse( objeto => {

				if ( objeto.isInstancedMesh ) recursos.add( objeto );
				if ( objeto.geometry && ! objeto.isSprite ) recursos.add( objeto.geometry );
				if ( objeto.skeleton ) recursos.add( objeto.skeleton );
				if ( objeto.shadow ) recursos.add( objeto.shadow );
				for ( const material of [].concat( objeto.material || [] ) ) {

					recursos.add( material );
					for ( const valor of Object.values( material ) ) if ( valor?.isTexture ) recursos.add( valor );

				}

			} );
			return recursos;

		}
		let recursos = new Set();
		// [Meu Editor] troca de fase durante o jogo
		const eu = this;
		let trocando = false, sessao = 0, manualAtual = false;
		this.troca = null;

		async function trocarFase( pedido ) {

			trocando = true;
			const minha = sessao;

			try {

				const json = await pedido;
				if ( ! json || minha !== sessao ) return;
				eu.stop();
				await eu.load( json );
				if ( minha !== sessao ) return;
				eu.setSize( eu.width, eu.height );
				eu.play( manualAtual );

			} catch ( e ) {

				console.error( ( e.message || e ), ( e.stack || '' ) );

			} finally {

				trocando = false;
				eu.troca = null;
				if ( APP.trocaConcluida ) APP.trocaConcluida();

			}

		}

		let events = {};

		const dom = document.createElement( 'div' );

		this.dom = dom;
		this.canvas = null;

		this.width = 500;
		this.height = 500;

		this.load = async function ( json ) {

			const geracao = sessao;
			for ( const recurso of recursos ) recurso.dispose?.();
			recursos.clear();
			if ( ! trocando && APP.novaPartida ) APP.novaPartida( json ); // [Meu Editor]

			const project = json.project;

			// Create renderer based on project settings

			// [Meu Editor] Na troca de fase durante o jogo o renderizador continua o mesmo: os sombreadores já compilados são reaproveitados (um novo recompila tudo e a tela trava).
			const reaproveitar = trocando && renderer !== undefined && renderer.isWebGLRenderer && project.renderer !== 'WebGPURenderer';

			if ( renderer !== undefined && ! reaproveitar ) {

				renderer.dispose();
				dom.removeChild( renderer.domElement );
				this.canvas = null;

			}

			if ( reaproveitar ) {

				// segue com o mesmo

			} else if ( project.renderer === 'WebGPURenderer' ) {

				const { WebGPURenderer } = await import( 'three/webgpu' );
				renderer = new WebGPURenderer( { antialias: APP.antialias !== false, reversedDepthBuffer: true } ); // [Meu Editor]
				await renderer.init();

			} else {

				renderer = new THREE.WebGLRenderer( { antialias: APP.antialias !== false, reversedDepthBuffer: true } ); // [Meu Editor]

			}

			renderer.setPixelRatio( window.devicePixelRatio );

			if ( project.shadows !== undefined ) renderer.shadowMap.enabled = project.shadows;
			if ( project.shadowType !== undefined ) renderer.shadowMap.type = project.shadowType;
			if ( project.toneMapping !== undefined ) renderer.toneMapping = project.toneMapping;
			if ( project.toneMappingExposure !== undefined ) renderer.toneMappingExposure = project.toneMappingExposure;

			if ( renderer.domElement.parentNode !== dom ) dom.appendChild( renderer.domElement );
			this.canvas = renderer.domElement;

			this.setScene( loader.parse( json.scene ) );
			recursos = recursosDaCena( scene );
			this.setCamera( loader.parse( json.camera ) );

			const novos = APP.criarSistemas ? await APP.criarSistemas( scene, camera, renderer, trocando ) : undefined;
			if ( geracao !== sessao ) {

				novos?.parar();
				return;

			}
			sistemas = novos;

			events = {
				init: [],
				start: [],
				stop: [],
				keydown: [],
				keyup: [],
				pointerdown: [],
				pointerup: [],
				pointermove: [],
				update: []
			};

			let scriptWrapParams = 'player,renderer,scene,camera';
			const scriptWrapResultObj = {};

			for ( var eventKey in events ) {

				scriptWrapParams += ',' + eventKey;
				scriptWrapResultObj[ eventKey ] = eventKey;

			}

			const scriptWrapResult = JSON.stringify( scriptWrapResultObj ).replace( /\"/g, '' );

			for ( const uuid in json.scripts ) {

				const object = scene.getObjectByProperty( 'uuid', uuid, true );

				if ( object === undefined ) {

					console.warn( 'APP.Player: Script without object.', uuid );
					continue;

				}

				const scripts = json.scripts[ uuid ];

				for ( let i = 0; i < scripts.length; i ++ ) {

					const script = scripts[ i ];

					const functions = ( new Function( scriptWrapParams, script.source + '\nreturn ' + scriptWrapResult + ';' ).bind( object ) )( this, renderer, scene, camera );

					for ( const name in functions ) {

						if ( functions[ name ] === undefined ) continue;

						if ( events[ name ] === undefined ) {

							console.warn( 'APP.Player: Event type not supported (', name, ')' );
							continue;

						}

						events[ name ].push( functions[ name ].bind( object ) );

					}

				}

			}

			dispatch( events.init, arguments );

		};

		this.setCamera = function ( value ) {

			camera = value;
			setCameraAspect( camera, this.width / this.height );

		};

		this.setScene = function ( value ) {

			scene = value;

		};

		this.setPixelRatio = function ( pixelRatio ) {

			renderer.setPixelRatio( pixelRatio );

		};

		this.setClearColor = function ( color ) {

			renderer.setClearColor( color );

		};

		this.setSize = function ( width, height ) {

			this.width = width;
			this.height = height;

			if ( camera ) {

				setCameraAspect( camera, this.width / this.height );

			}

			if ( renderer ) {

				renderer.setSize( width, height );

			}

		};

		function setCameraAspect( camera, aspect ) {

			if ( camera.isPerspectiveCamera ) {

				camera.aspect = aspect;

			} else {

				const frustumHeight = camera.top - camera.bottom;

				camera.left = - frustumHeight * aspect / 2;
				camera.right = frustumHeight * aspect / 2;

			}

			camera.updateProjectionMatrix();

		}

		function dispatch( array, event ) {

			for ( let i = 0, l = array.length; i < l; i ++ ) {

				array[ i ]( event );

			}

		}

		let time, startTime, prevTime;

		function animate() {

			time = performance.now();

			avancar( time - startTime, time - prevTime ); // [Meu Editor]

			desenhar(); // [Meu Editor]

			prevTime = time;

		}

		// [Meu Editor] os efeitos visuais da fase assumem o desenho, quando houver
		function desenhar() {

			if ( sistemas && sistemas.desenhar ) sistemas.desenhar( scene, camera );
			else renderer.render( scene, camera );

		}

		// [Meu Editor] um quadro do jogo, sem desenhar; o teste automatico chama direto.
		function avancar( tempo, delta ) {

			try {

				if ( pausado() ) sistemas.atualizarPausado( delta / 1000 ); // [Meu Editor] menu de pausa: scripts e sistemas esperam
				else {

					dispatch( events.update, { time: tempo, delta: delta } );
					if ( sistemas ) sistemas.atualizar( delta / 1000 );

				}

				const pedido = ! trocando && APP.pedidoDeFase ? APP.pedidoDeFase() : null;
				if ( pedido ) eu.troca = trocarFase( pedido );

			} catch ( e ) {

				console.error( ( e.message || e ), ( e.stack || '' ) );

			}

		}

		this.passo = avancar;

		// [Meu Editor] interface do jogo: pausa e a camada por cima, com o retrato dela (fotos, vídeos e testes)
		function pausado() { return !! ( sistemas && sistemas.pausado && sistemas.pausado() ); }
		this.interface = function () { return sistemas && sistemas.interface ? sistemas.interface() : null; };

		this.play = function ( manual ) {

			manualAtual = manual === true;

			startTime = prevTime = performance.now();

			document.addEventListener( 'keydown', onKeyDown );
			document.addEventListener( 'keyup', onKeyUp );
			document.addEventListener( 'pointerdown', onPointerDown );
			document.addEventListener( 'pointerup', onPointerUp );
			document.addEventListener( 'pointermove', onPointerMove );

			dispatch( events.start, arguments );

			if ( manual !== true ) renderer.setAnimationLoop( animate ); // [Meu Editor]

		};

		this.stop = function () {

			document.removeEventListener( 'keydown', onKeyDown );
			document.removeEventListener( 'keyup', onKeyUp );
			document.removeEventListener( 'pointerdown', onPointerDown );
			document.removeEventListener( 'pointerup', onPointerUp );
			document.removeEventListener( 'pointermove', onPointerMove );

			dispatch( events.stop, arguments );
			if ( sistemas ) sistemas.parar(); // [Meu Editor]
			sistemas = undefined;

			renderer.setAnimationLoop( null );

		};

		this.render = function ( time ) {

			if ( ! pausado() ) dispatch( events.update, { time: time * 1000, delta: 0 /* TODO */ } ); // [Meu Editor]

			desenhar(); // [Meu Editor]

		};

		this.dispose = function () {

			sessao ++; // [Meu Editor] cancela uma troca de fase em andamento
			for ( const recurso of recursos ) recurso.dispose?.();
			recursos.clear();
			if ( sistemas ) sistemas.parar(); // [Meu Editor] quem descarta sem parar (um teste que falhou) não deixa ouvintes
			sistemas = undefined;

			if ( renderer ) {

				renderer.dispose();

			}

			camera = undefined;
			scene = undefined;

		};

		//

		function onKeyDown( event ) {

			if ( ! pausado() ) dispatch( events.keydown, event ); // [Meu Editor]

		}

		function onKeyUp( event ) {

			dispatch( events.keyup, event );

		}

		function onPointerDown( event ) {

			if ( ! pausado() ) dispatch( events.pointerdown, event ); // [Meu Editor]

		}

		function onPointerUp( event ) {

			dispatch( events.pointerup, event );

		}

		function onPointerMove( event ) {

			dispatch( events.pointermove, event );

		}

	}

};

export { APP };
