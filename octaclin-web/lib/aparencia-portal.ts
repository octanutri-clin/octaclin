/** Aparência do portal neste aparelho. Preferência de tela, sem dado clínico: pode ficar no armazenamento do navegador. */
export const LETRAS = { normal: '', grande: '112.5%', maior: '125%' } as const;
export type Letra = keyof typeof LETRAS;
export type Tema = 'claro' | 'escuro' | 'aparelho';
export interface Aparencia { letra: Letra; tema: Tema }

const CHAVE = 'octaclin:portal:aparencia';
const PADRAO: Aparencia = { letra: 'normal', tema: 'claro' };

export function interpretarAparencia(texto: string | null): Aparencia {
  try {
    const lida = JSON.parse(texto ?? '') as Partial<Aparencia> | null;
    return {
      letra: lida?.letra && Object.hasOwn(LETRAS, lida.letra) ? lida.letra : PADRAO.letra,
      tema: lida?.tema === 'escuro' || lida?.tema === 'aparelho' ? lida.tema : PADRAO.tema
    };
  } catch {
    return PADRAO;
  }
}

export function lerAparencia(): Aparencia {
  try {
    return interpretarAparencia(window.localStorage.getItem(CHAVE));
  } catch {
    return PADRAO;
  }
}

export function aplicarAparencia({ letra, tema }: Aparencia) {
  const raiz = document.documentElement;
  const escuro = tema === 'escuro' || (tema === 'aparelho' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  raiz.style.fontSize = LETRAS[letra];
  if (escuro) raiz.dataset.tema = 'escuro';
  else delete raiz.dataset.tema;
}

/** Aplica na hora e devolve se conseguiu guardar para a próxima visita. */
export function mudarAparencia(aparencia: Aparencia): boolean {
  aplicarAparencia(aparencia);
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(aparencia));
    return true;
  } catch {
    return false;
  }
}

/** Fora do portal a tela volta ao normal: o console não tem modo escuro. */
export function retirarAparencia() {
  document.documentElement.style.fontSize = '';
  delete document.documentElement.dataset.tema;
}
