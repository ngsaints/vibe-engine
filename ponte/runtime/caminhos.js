// Onde o jogo busca os arquivos: no editor, no servidor local; no jogo publicado, na própria pasta dele.
export const urlDoAsset = (nome) => (globalThis.MEU_JOGO?.assets ?? '/assets/') + encodeURIComponent(nome);
