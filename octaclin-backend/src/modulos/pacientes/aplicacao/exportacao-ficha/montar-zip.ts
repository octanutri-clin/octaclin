import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';

export interface EntradaZip { nome: string; conteudo: Uint8Array; comprimir?: boolean }

/**
 * ZIP em fluxo: só um arquivo na memória por vez, no ritmo de quem baixa.
 * ponytail: `fflate` não grava ZIP64; quem chama limita o total bem abaixo de 4 GB.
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
