// Nome do editor e extensões dos arquivos, num lugar só (o servidor e o navegador leem daqui).
// Ao mudar a extensão de projeto, ponha a antiga em EXTENSOES_ANTIGAS_DE_PROJETO: o servidor renomeia sozinho.
// Ao mudar a do pacote, ponha a antiga em EXTENSOES_ANTIGAS_DE_PACOTE: continua abrindo.
export const NOME_DO_EDITOR = 'Vibe Engine';
export const REPOSITORIO = 'https://github.com/ngsaints/vibe-engine'; // Help > Source Code

export const EXTENSAO_DE_PROJETO = '.vibeproj'; // o arquivo do projeto, dentro da pasta dele (como .uproject)
export const EXTENSOES_ANTIGAS_DE_PROJETO = ['.meu3dproj'];

export const EXTENSAO_DE_PACOTE = '.vibe'; // o projeto inteiro num arquivo só (como .unitypackage)
export const EXTENSOES_ANTIGAS_DE_PACOTE = ['.meu3d'];

// Marca gravada dentro dos arquivos. Não muda com o nome: é o que reconhece os arquivos já criados.
export const FORMATO = 'meu-editor-3d/projeto';
