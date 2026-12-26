const [TAMANHO_FIM, TAMANHO_INDICE, TAMANHO_LOCAL, TAMANHO_DEPOIS] = [22, 46, 30, 16];
/** O que o backend grava sempre igual em cada entrada do índice: marca, versões e nenhuma opção (senha, partes, extras). */
const INDICE_FIXO = [0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 0];

const TABELA_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

const lerBytes = async (parte: Blob) => new Uint8Array(await parte.arrayBuffer());
const visao = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Lê em pedaços: um anexo de vídeo não é copiado inteiro para a memória outra vez. */
async function conteudoConfere(guardado: Blob, metodo: number, crcEsperado: number, tamanho: number, sinal?: AbortSignal) {
  if (metodo !== 0 && metodo !== 8) return false;
  const fluxo = metodo === 0 ? guardado.stream() : guardado.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const leitor = fluxo.getReader();
  let crc = 0xffffffff;
  let lidos = 0;
  for (let parte = await leitor.read(); !parte.done; parte = await leitor.read()) {
    lidos += parte.value.length;
    if (sinal?.aborted || lidos > tamanho) { void leitor.cancel().catch(() => undefined); return false; }
    for (const byte of parte.value) crc = TABELA_CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return lidos === tamanho && (crc ^ 0xffffffff) >>> 0 === crcEsperado;
}

const iguais = (a: Uint8Array, b: ArrayLike<number>) => a.length === b.length && a.every((byte, n) => byte === b[n]);

/** Antes de cada arquivo: os mesmos dados do índice, com o aviso de que tamanho e CRC vêm depois (opção 8). */
function antesDoArquivo(entrada: Uint8Array, nome: Uint8Array) {
  const esperado = new Uint8Array(TAMANHO_LOCAL + nome.length);
  esperado.set([0x50, 0x4b, 3, 4]);
  esperado.set(entrada.subarray(6, 16), 4);
  esperado[6] = 8;
  esperado.set(entrada.subarray(28, 30), 26);
  esperado.set(nome, TAMANHO_LOCAL);
  return esperado;
}

/**
 * Resposta cortada ou estragada no caminho pode chegar como 200 e parecer inteira. O backend grava a estrutura sempre do
 * mesmo jeito: cada byte dela é comparado com o que ele gravaria, e o conteúdo é conferido pelo CRC (R4-760-03 e 05).
 * ZIP comum, sem comentário e só com nomes sem acento: o backend não passa do limite dele.
 */
export async function zipCompleto(arquivo: Blob, sinal?: AbortSignal): Promise<boolean> {
  try {
    const inicioFim = arquivo.size - TAMANHO_FIM;
    if (inicioFim <= 0) return false;
    const registroFim = await lerBytes(arquivo.slice(inicioFim));
    const fim = visao(registroFim);
    const [arquivos, tamanho, inicio] = [fim.getUint16(10, true), fim.getUint32(12, true), fim.getUint32(16, true)];
    if (!iguais(registroFim.subarray(0, 8), [0x50, 0x4b, 5, 6, 0, 0, 0, 0]) || fim.getUint16(20, true)) return false;
    if (!arquivos || fim.getUint16(8, true) !== arquivos || inicio + tamanho !== inicioFim) return false;
    const indice = await lerBytes(arquivo.slice(inicio, inicioFim));
    let posicao = 0;
    let local = 0;
    for (let i = 0; i < arquivos; i += 1) {
      if (sinal?.aborted) return false;
      const entrada = indice.subarray(posicao, posicao + TAMANHO_INDICE);
      const campos = visao(entrada);
      const [crc, guardado, original] = [16, 20, 24].map((n) => campos.getUint32(n, true));
      const fimNome = posicao + TAMANHO_INDICE + campos.getUint16(28, true);
      const nome = indice.subarray(posicao + TAMANHO_INDICE, fimNome);
      if (!iguais(entrada.subarray(0, 10), INDICE_FIXO) || entrada.subarray(30, 42).some(Boolean) || campos.getUint32(42, true) !== local) return false;
      const dados = local + TAMANHO_LOCAL + nome.length;
      const depois = dados + guardado;
      if (!iguais(await lerBytes(arquivo.slice(local, dados)), antesDoArquivo(entrada, nome))) return false;
      if (!iguais(await lerBytes(arquivo.slice(depois, depois + TAMANHO_DEPOIS)), [0x50, 0x4b, 7, 8, ...entrada.subarray(16, 28)])) return false;
      if (!(await conteudoConfere(arquivo.slice(dados, depois), campos.getUint16(10, true), crc, original, sinal))) return false;
      local = depois + TAMANHO_DEPOIS;
      posicao = fimNome;
    }
    return posicao === tamanho && local === inicio;
  } catch {
    // Campo fora do lugar ou compressão inválida: também é arquivo estragado.
    return false;
  }
}
