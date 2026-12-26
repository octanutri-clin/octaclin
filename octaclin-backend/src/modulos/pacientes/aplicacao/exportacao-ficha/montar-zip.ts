import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';

/** Acima disto (ou de 4 GB) o arquivo vira ZIP64, que nem todo programa abre e que a tela não confere (R4-760-04). */
export const MAXIMO_ENTRADAS_ZIP = 65_534;

export interface EntradaZip { nome: string; conteudo: Uint8Array; comprimir?: boolean }

/**
 * ZIP em fluxo: só um arquivo na memória por vez, no ritmo de quem baixa.
 * Quem chama fica abaixo de `MAXIMO_ENTRADAS_ZIP` arquivos e de 4 GB.
 */
export async function* montarZip(entradas: AsyncIterable<EntradaZip>): AsyncGenerator<Uint8Array> {
  const prontos: Uint8Array[] = [];
  let falha: Error | null = null;
  const zip = new Zip((erro, parte) => { if (erro) falha = erro; else if (parte.length) prontos.push(parte); });
  function* esvaziar() {
    if (falha) throw falha;
    yield* prontos.splice(0);
  }
  for await (const { nome, conteudo, comprimir } of entradas) {
    const arquivo = comprimir ? new ZipDeflate(nome, { level: 6 }) : new ZipPassThrough(nome);
    zip.add(arquivo);
    arquivo.push(conteudo, true);
    yield* esvaziar();
  }
  zip.end();
  yield* esvaziar();
}
