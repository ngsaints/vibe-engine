// Linha de comando: node cli.mjs <acao> [argumentos em JSON ou @arquivo.json]
// A lista de ações vem de compartilhado/acoes.mjs: não declare nada aqui.
import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { ACOES } from './compartilhado/acoes.mjs';
import { validar } from './lib/esquema.mjs';
import { agir } from './lib/cliente.mjs';

const [nome, bruto] = process.argv.slice(2);

function ajuda() {
	console.log('Uso: node cli.mjs <acao> [json | @arquivo.json]');
	for (const grupo of new Set(ACOES.map((a) => a.grupo))) {
		console.log(`\n${grupo}`);
		for (const a of ACOES.filter((x) => x.grupo === grupo)) {
			const campos = Object.keys(a.params?.(z) ?? {});
			console.log(`  ${a.nome}${campos.length ? ` { ${campos.join(', ')} }` : ''}`);
		}
	}
}

try {
	const acao = ACOES.find((a) => a.nome === nome);
	if (!nome || nome === 'ajuda') ajuda();
	else if (!acao) throw new Error(`Ação desconhecida: ${nome}. Veja: node cli.mjs ajuda`);
	else {
		const texto = bruto?.startsWith('@') ? await readFile(bruto.slice(1), 'utf8') : bruto;
		// Mesma conferência de campos que o MCP faz.
		const args = validar(nome, texto ? JSON.parse(texto) : {});
		const resultado = await agir(nome, args);
		if (resultado?.imagem) {
			await writeFile('tela.jpg', Buffer.from(resultado.imagem.split(',')[1], 'base64'));
			resultado.imagem = 'salva em tela.jpg';
		}
		console.log(JSON.stringify(resultado, null, 2));
	}
} catch (e) {
	console.error(e.message);
	process.exitCode = 1;
}
