// Servidor MCP. As ferramentas são geradas a partir de compartilhado/acoes.mjs: não declare nada aqui.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { ACOES } from '../compartilhado/acoes.mjs';
import { agir } from '../lib/cliente.mjs';

const mcp = new McpServer({ name: 'vibe-engine', version: '0.2.0' });

function conteudo(resultado) {
	const lista = Array.isArray(resultado);
	const { imagem, ...resto } = lista ? {} : (resultado ?? {});
	const partes = [{ type: 'text', text: JSON.stringify(lista ? resultado : resto) }];
	if (imagem) partes.push({ type: 'image', mimeType: 'image/jpeg', data: imagem.split(',')[1] });
	return { content: partes };
}

for (const acao of ACOES) {
	mcp.registerTool(acao.nome, { description: acao.descricao, inputSchema: acao.params?.(z) ?? {} }, async (args) => {
		try {
			return conteudo(await agir(acao.nome, args));
		} catch (e) {
			return { content: [{ type: 'text', text: e.message }], isError: true };
		}
	});
}

await mcp.connect(new StdioServerTransport());
