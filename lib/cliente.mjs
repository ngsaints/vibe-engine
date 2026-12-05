// Usado pelo MCP e pela linha de comando para falar com o servidor local (e iniciá-lo se preciso).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ACOES } from '../compartilhado/acoes.mjs';
import { PORTA } from '../servidor/config.mjs';

const BASE = `http://127.0.0.1:${PORTA}`;
const SERVIDOR = fileURLToPath(new URL('../servidor/servidor.mjs', import.meta.url));

async function status() {
	const resposta = await fetch(BASE + '/api/status').catch(() => null);
	const dados = resposta?.ok ? await resposta.json() : null;
	if (dados && dados.app !== 'meu-editor-3d') throw new Error(`A porta ${PORTA} está em uso por outro programa.`);
	return dados;
}

async function garantirServidor() {
	if (await status()) return;
	// Sem janela própria: esse servidor se encerra sozinho quando fica sem uso.
	spawn(process.execPath, [SERVIDOR, '--encerrar-ocioso'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
	for (let i = 0; i < 50; i++) {
		await new Promise((ok) => setTimeout(ok, 100));
		if (await status()) return;
	}
	throw new Error('Não consegui iniciar o servidor do editor.');
}

// Ações de onde: 'cliente' no registro.
export const ACOES_DO_CLIENTE = {
	situacao: () => status(),
};

export async function agir(nome, args = {}) {
	if (!ACOES.some((a) => a.nome === nome)) throw new Error('Ação desconhecida: ' + nome);
	await garantirServidor();
	if (ACOES_DO_CLIENTE[nome]) return ACOES_DO_CLIENTE[nome](args);
	const resposta = await fetch(BASE + '/api/acao', {
		method: 'POST',
		headers: { 'content-type': 'application/json', 'x-meu-editor': '1' },
		body: JSON.stringify({ acao: nome, args }),
	});
	const dados = await resposta.json();
	if (!dados.ok) throw new Error(dados.erro);
	return dados.resultado;
}
