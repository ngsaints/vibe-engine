// Renomeia a pasta do editor para o nome dele (ex.: VibeEngine). É chamado pelo "Renomear pasta.bat", que
// roda uma cópia deste arquivo fora da pasta: ela não pode estar em uso na hora de mudar de nome.
import { readFile, writeFile, rename, cp, stat } from 'node:fs/promises';
import { join, resolve, dirname, basename } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { homedir } from 'node:os';

const origem = resolve(process.argv[2] ?? '.');
const existe = (caminho) => stat(caminho).then(() => true, () => false);
const dentro = (caminho) => `${resolve(caminho)}\\`.toLowerCase().startsWith(`${origem}\\`.toLowerCase());
const powershell = (comando) => execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', comando], { encoding: 'utf8', windowsHide: true }).trim();
const sair = (mensagem, codigo = 1) => { console.log('\n' + mensagem + '\n'); process.exit(codigo); };

/** Servidor do editor e ligações de IA que estejam rodando a partir desta pasta. */
async function processosDaPasta() {
	const achados = new Map();
	const lista = JSON.parse(powershell(`@(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Select-Object ProcessId, CommandLine) | ConvertTo-Json -Compress`) || '[]');
	for (const { ProcessId: pid, CommandLine: linha = '' } of [lista].flat()) {
		if (pid !== process.pid && linha?.toLowerCase().includes(origem.toLowerCase() + '\\') && /(servidor|mcp)\.mjs/.test(linha)) achados.set(pid, /mcp\.mjs/.test(linha) ? 'ligação da IA (MCP)' : 'servidor do editor');
	}
	// Aberto pelo "Abrir Editor.bat", o comando não mostra a pasta: pergunta ao próprio servidor.
	const porta = Number(process.env.MEU_EDITOR_PORTA ?? 5178);
	const estado = await fetch(`http://127.0.0.1:${porta}/api/status`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json(), () => null);
	if (estado?.projeto && dentro(estado.projeto)) {
		const pid = Number(powershell(`(Get-NetTCPConnection -LocalPort ${porta} -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess`));
		if (pid) achados.set(pid, 'servidor do editor');
	}
	// A janela preta do "Abrir Editor.bat" continua dentro da pasta mesmo depois que o servidor sai.
	for (const [pid, oQue] of [...achados]) {
		if (oQue !== 'servidor do editor') continue;
		const pai = Number(powershell(`$f = Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}"; $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($f.ParentProcessId)"; if ($p.Name -eq 'cmd.exe' -and $p.CommandLine -like '*Abrir Editor.bat*') { $p.ProcessId }`));
		if (pai) achados.set(pai, 'janela do editor');
	}
	// As janelas saem antes dos servidores que elas abriram.
	return new Map([...achados].sort((a, b) => (b[1] === 'janela do editor') - (a[1] === 'janela do editor')));
}

if (!(await existe(join(origem, 'compartilhado', 'marca.mjs')))) sair('Isto não parece a pasta do editor: ' + origem);
const { NOME_DO_EDITOR } = await import(pathToFileURL(join(origem, 'compartilhado', 'marca.mjs')).href);
const nome = NOME_DO_EDITOR.replace(/[^\p{L}\p{N}]+/gu, '');
const destino = join(dirname(origem), nome);
if (basename(origem).toLowerCase() === nome.toLowerCase()) sair(`A pasta já se chama ${nome}. Não há o que fazer.`, 0);
if (await existe(destino)) sair(`Já existe uma pasta ${destino}. Nada foi alterado.`);

console.log(`\nA pasta do editor vai mudar de nome:\n  de   ${origem}\n  para ${destino}\n`);
console.log('Antes: feche o Claude Code (ou qualquer programa) que esteja aberto nessa pasta.\n');
const abertos = await processosDaPasta();
const pergunta = abertos.size
	? `Ainda rodando: ${[...new Set(abertos.values())].join(' e ')}. Se acabou de mexer em algo, espere o aviso "Salvo".\nFechar e renomear? (S/N) `
	: 'Renomear agora? (S/N) ';
const leitor = createInterface({ input: process.stdin, output: process.stdout });
const resposta = await leitor.question(pergunta);
leitor.close();
if (!/^s/i.test(resposta.trim())) sair('Cancelado. Nada foi alterado.', 0);

for (const pid of abertos.keys()) {
	try { process.kill(pid); } catch { /* já tinha encerrado */ }
}

for (let tentativa = 1; ; tentativa++) {
	await new Promise((ok) => setTimeout(ok, 700));
	try {
		await rename(origem, destino);
		break;
	} catch (e) {
		if (tentativa < 4) continue;
		sair(`Não consegui renomear: a pasta está em uso (${e.code}).\nFeche o Claude, o editor, o Explorador de Arquivos e outros programas abertos nela e rode de novo.\nNada foi alterado.`);
	}
}

// O MCP aponta para a pasta pelo caminho inteiro.
const mcp = join(destino, '.mcp.json');
if (await existe(mcp)) {
	const antes = JSON.stringify(origem).slice(1, -1), depois = JSON.stringify(destino).slice(1, -1);
	await writeFile(mcp, (await readFile(mcp, 'utf8')).split(antes + '\\\\').join(depois + '\\\\'));
}

// As anotações do Claude sobre o projeto são guardadas pelo caminho da pasta: leva uma cópia para o caminho novo.
const anotacoes = (pasta) => join(homedir(), '.claude', 'projects', pasta.replace(/[^a-zA-Z0-9]/g, '-'), 'memory');
let levou = false;
if ((await existe(anotacoes(origem))) && !(await existe(anotacoes(destino)))) {
	await cp(anotacoes(origem), anotacoes(destino), { recursive: true });
	levou = true;
}

console.log(`\nPronto! A pasta agora é:\n  ${destino}\n`);
console.log('- Editor: abra pelo "Abrir Editor.bat" dentro dela.');
console.log(`- Claude Code: abra uma sessão nova nessa pasta e aceite o servidor de IA "vibe-engine".${levou ? ' As anotações do projeto foram junto.' : ''}`);
console.log('- As conversas antigas continuam ligadas ao caminho antigo.');
if (!process.argv.includes('--sem-abrir')) spawn('explorer', [destino], { detached: true, stdio: 'ignore' }).unref();
