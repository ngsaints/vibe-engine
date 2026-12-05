// Servidor MCP. As ferramentas são geradas a partir de compartilhado/acoes.mjs: não declare nada aqui.
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { GUIA } from '../compartilhado/acoes.mjs';
import { ferramentas, validar } from '../lib/esquema.mjs';
import { agir } from '../lib/cliente.mjs';

const mcp = new Server({ name: 'vibe-engine', version: '0.3.0' }, { capabilities: { tools: {} }, instructions: GUIA });

function conteudo(resultado) {
	const lista = Array.isArray(resultado);
	const { imagem, ...resto } = lista ? {} : (resultado ?? {});
	const partes = [{ type: 'text', text: JSON.stringify(lista ? resultado : resto) }];
	if (imagem) partes.push({ type: 'image', mimeType: 'image/jpeg', data: imagem.split(',')[1] });
	return { content: partes };
}

const lista = ferramentas();
mcp.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: lista }));
mcp.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
	try {
		return conteudo(await agir(params.name, validar(params.name, params.arguments)));
	} catch (e) {
		return { content: [{ type: 'text', text: e.message }], isError: true };
	}
});

await mcp.connect(new StdioServerTransport());
