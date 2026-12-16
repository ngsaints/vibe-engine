import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { iconeDoEditor } from '../servidor/icone.mjs';

if (process.platform !== 'win32') throw new Error('O launcher atual exige Windows.');
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
await mkdir('desktop/icons', { recursive: true });
await writeFile('desktop/icons/icon.ico', iconeDoEditor());
execFileSync('cargo', ['build', '--manifest-path', 'desktop/Cargo.toml', '--locked', '--release', '--target-dir', 'desktop/target'], { stdio: 'inherit' });
await copyFile('desktop/target/release/WebView2Loader.dll', 'WebView2Loader.dll').catch((erro) => {
	if (erro.code !== 'ENOENT') throw erro; // MSVC pode vincular o loader estaticamente.
});
await copyFile('desktop/target/release/vibe-engine.exe', 'VibeEngine.exe');
console.log('VibeEngine.exe pronto para usar e incluir no instalador.');
