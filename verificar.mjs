// Confere se registro, implementações e mapa estão em dia.
//   node verificar.mjs                    só confere
//   node verificar.mjs --atualizar-mapa   regenera a tabela de ações do MAPA.md
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACOES, GUIA } from './compartilhado/acoes.mjs';
import { JOGO, JOGO_PROPRIEDADES, JOGO_INTERNO, gerarDts } from './compartilhado/tipos-script.mjs';
import { ferramentas } from './lib/esquema.mjs';
import { ACOES_DO_SERVIDOR } from './servidor/ia.mjs';
import { ACOES_DO_CLIENTE } from './lib/cliente.mjs';

const RAIZ = dirname(fileURLToPath(import.meta.url));
const ler = async (arquivo) => (await readFile(join(RAIZ, arquivo), 'utf8')).replace(/\r\n/g, '\n');
const problemas = [];

const nomes = ACOES.map((a) => a.nome);
for (const n of nomes) if (nomes.indexOf(n) !== nomes.lastIndexOf(n)) problemas.push(`Ação repetida no registro: ${n}`);

// Ações implementadas em cada arquivo do editor: métodos do "export default { ... }".
const noEditor = new Map();
const ponte = await ler('ponte/ponte.js');
for (const arquivo of await readdir(join(RAIZ, 'ponte', 'acoes'))) {
	const texto = await ler(`ponte/acoes/${arquivo}`);
	const bloco = texto.slice(texto.indexOf('export default {'));
	for (const m of bloco.matchAll(/^\t(?:async )?(\w+)\(/gm)) noEditor.set(m[1], arquivo.replace('.js', ''));
	if (!ponte.includes(`./acoes/${arquivo}'`)) problemas.push(`ponte/ponte.js não importa acoes/${arquivo}`);
}

for (const a of ACOES) {
	if (a.onde === 'editor' && noEditor.get(a.nome) !== a.grupo) problemas.push(`Falta implementar ${a.nome} em ponte/acoes/${a.grupo}.js`);
	if (a.onde === 'servidor' && !ACOES_DO_SERVIDOR[a.nome]) problemas.push(`Falta implementar ${a.nome} em servidor/ia.mjs`);
	if (a.onde === 'cliente' && !ACOES_DO_CLIENTE[a.nome]) problemas.push(`Falta implementar ${a.nome} em lib/cliente.mjs`);
}
for (const nome of [...noEditor.keys(), ...Object.keys(ACOES_DO_SERVIDOR), ...Object.keys(ACOES_DO_CLIENTE)]) {
	if (!nomes.includes(nome)) problemas.push(`${nome} está implementada mas não declarada em compartilhado/acoes.mjs`);
}

// Qualidade do que a IA recebe: campos explicados, descrições curtas e a lista dentro do orçamento de tokens.
const SE_EXPLICAM = new Set(['nome', 'objeto', 'cor', 'visivel', 'sombras', 'posicao']); // "objeto": o guia diz que vale nome ou id
const ORCAMENTO = 8000; // tokens estimados da lista de ferramentas inteira
function conferirCampos(esquema, acao) {
	for (const [campo, c] of Object.entries(esquema.properties ?? {})) {
		if (!c.description && !c.enum && c.type !== 'object' && c.type !== 'array' && !SE_EXPLICAM.has(campo)) problemas.push(`Campo sem explicação: ${acao}.${campo} (use .describe() ou DICAS em compartilhado/acoes.mjs)`);
		if (c.items?.properties) conferirCampos(c.items, acao);
	}
}
const lista = ferramentas();
for (const f of lista) {
	conferirCampos(f.inputSchema, f.name);
	if (f.description.length > 420) problemas.push(`Descrição longa demais em ${f.name} (${f.description.length} letras; máximo 420)`);
}
const tokens = Math.round(JSON.stringify(lista.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))).length / 3.6);
if (tokens > ORCAMENTO) problemas.push(`A lista de ferramentas passou do orçamento: cerca de ${tokens} tokens (máximo ${ORCAMENTO}).`);
if (GUIA.length > 1200) problemas.push('O GUIA da IA passou de 1200 letras.');

// Sintaxe de todos os arquivos nossos.
for (const pasta of ['compartilhado', 'servidor', 'lib', 'mcp', 'ponte', 'ponte/acoes', 'ponte/interface', 'ponte/runtime', 'plugins/exemplo-estatisticas']) {
	for (const arquivo of (await readdir(join(RAIZ, pasta))).filter((n) => /\.m?js$/.test(n))) {
		try { execFileSync(process.execPath, ['--check', join(RAIZ, pasta, arquivo)], { stdio: 'pipe' }); } catch (e) { problemas.push(`Erro de sintaxe em ${pasta}/${arquivo}: ${String(e.stderr).split('\n').slice(0, 5).join(' ')}`); }
	}
}

// Tabela de ações do mapa.
const ONDE = { editor: (a) => `ponte/acoes/${a.grupo}.js`, servidor: () => 'servidor/ia.mjs', cliente: () => 'lib/cliente.mjs' };
const tabela = ['| Ação (MCP e CLI) | O que faz | Implementada em |', '|---|---|---|', ...ACOES.map((a) => `| \`${a.nome}\` | ${a.descricao.split('. ')[0].replace(/\.$/, '')} | \`${ONDE[a.onde](a)}\` |`)].join('\n');
const INICIO = '<!-- acoes:inicio -->', FIM = '<!-- acoes:fim -->';
const mapa = await ler('MAPA.md');
const novo = mapa.slice(0, mapa.indexOf(INICIO) + INICIO.length) + '\n' + tabela + '\n' + mapa.slice(mapa.indexOf(FIM));
if (novo !== mapa) {
	if (process.argv.includes('--atualizar-mapa')) await writeFile(join(RAIZ, 'MAPA.md'), novo);
	else problemas.push('A tabela do MAPA.md está desatualizada: rode node verificar.mjs --atualizar-mapa');
}

// Tipos dos scripts: o objeto "jogo" do motor e a descrição em compartilhado/tipos-script.mjs têm de dizer o mesmo.
const bloco = (texto, inicio, fim) => texto.slice(texto.indexOf(inicio), texto.indexOf(fim, texto.indexOf(inicio)));
const reais = new Set([
	...[...bloco(await ler('ponte/runtime/jogo.js'), 'window.jogo = {', '\n\t\t};').matchAll(/^\t\t\t(?:get )?(\w+)/gm)].map((m) => m[1]),
	...[...bloco(await ler('ponte/runtime/hud.js'), 'Object.assign(jogo, {', '\n\t\t});').matchAll(/^\t\t\t(\w+)(?=\s*[(:,])/gm)].map((m) => m[1]),
	'pausado',
]);
const descritos = new Set([...JOGO.map((m) => m.nome), ...JOGO_PROPRIEDADES.map((p) => p.nome)]);
for (const nome of reais) if (!descritos.has(nome) && !JOGO_INTERNO.includes(nome)) problemas.push(`jogo.${nome} existe no motor mas não está em compartilhado/tipos-script.mjs (nem em JOGO_INTERNO)`);
for (const nome of descritos) if (!reais.has(nome)) problemas.push(`jogo.${nome} está em compartilhado/tipos-script.mjs mas não existe no motor`);
const dts = gerarDts();
const dtsAtual = await ler('tipos/vibe-engine.d.ts').catch(() => '');
if (dts !== dtsAtual) {
	if (process.argv.includes('--atualizar-mapa')) await writeFile(join(RAIZ, 'tipos', 'vibe-engine.d.ts'), dts);
	else problemas.push('tipos/vibe-engine.d.ts está desatualizado: rode node verificar.mjs --atualizar-mapa');
}

if (problemas.length) {
	console.error(problemas.map((p) => '✗ ' + p).join('\n'));
	process.exitCode = 1;
} else console.log(`✓ ${ACOES.length} ações conferidas, sintaxe e mapa em dia. Lista para a IA: cerca de ${tokens} tokens.`);
