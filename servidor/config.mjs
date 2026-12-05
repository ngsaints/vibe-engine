// Caminhos e endereço, em um só lugar.
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export { EXTENSAO_DE_PROJETO } from '../compartilhado/marca.mjs';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const THREE_DIR = join(RAIZ, 'vendor', 'three');

// Onde ficam os jogos do usuário. MEU_EDITOR_DADOS aponta para outro lugar (usado nos testes).
export const CASA = resolve(process.env.MEU_EDITOR_DADOS ?? RAIZ);
export const PROJETOS = join(CASA, 'projetos'); // uma pasta por projeto
export const EDITOR = join(CASA, 'editor.json'); // o que vale para o editor todo: projeto aberto e chave da IA

// Caminhos do projeto aberto. Mudam ao trocar de projeto (importações ES enxergam o valor novo).
export let PROJETO, JOGO, FASES, ASSETS, BACKUPS, HISTORICO;

export function usarPasta(pasta, arquivoDoProjeto) {
	PROJETO = pasta;
	JOGO = join(pasta, arquivoDoProjeto);
	FASES = join(pasta, 'fases'); // fases/<id>/cena.json e fases/<id>/scripts/
	ASSETS = join(pasta, 'assets');
	BACKUPS = join(pasta, 'backups');
	HISTORICO = join(pasta, 'historico-ia.jsonl');
}

export const PORTA = Number(process.env.MEU_EDITOR_PORTA ?? 5178);
export const URL_EDITOR = `http://127.0.0.1:${PORTA}/editor/`;
