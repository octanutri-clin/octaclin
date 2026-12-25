const FIM = 0x06054b50;
const DIRETORIO = 0x02014b50;
const LOCAL = 0x04034b50;
const [TAMANHO_FIM, TAMANHO_DIRETORIO, TAMANHO_LOCAL] = [22, 46, 30];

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

/**
 * Resposta cortada ou estragada no caminho pode chegar como 200 e parecer inteira. Confere o registro do fim, o índice e o
 * conteúdo de cada arquivo pelo CRC que o backend gravou. ZIP comum, sem comentário: o backend não passa do limite dele.
 */
export async function zipCompleto(arquivo: Blob, sinal?: AbortSignal): Promise<boolean> {
  try {
    const inicioFim = arquivo.size - TAMANHO_FIM;
    if (inicioFim <= 0) return false;
    const fim = visao(await lerBytes(arquivo.slice(inicioFim)));
    const [arquivos, tamanho, inicio] = [fim.getUint16(10, true), fim.getUint32(12, true), fim.getUint32(16, true)];
    if (fim.getUint32(0, true) !== FIM || !arquivos || inicio + tamanho !== inicioFim) return false;
    const indice = await lerBytes(arquivo.slice(inicio, inicioFim));
    const campos = visao(indice);
    let posicao = 0;
    for (let i = 0; i < arquivos; i += 1) {
      if (sinal?.aborted || campos.getUint32(posicao, true) !== DIRETORIO) return false;
      const metodo = campos.getUint16(posicao + 10, true);
      const [crc, guardado, original] = [16, 20, 24].map((n) => campos.getUint32(posicao + n, true));
      const [nome, extra, comentario] = [28, 30, 32].map((n) => campos.getUint16(posicao + n, true));
      const local = campos.getUint32(posicao + 42, true);
      const cabecalho = await lerBytes(arquivo.slice(local, local + TAMANHO_LOCAL + nome));
      const doArquivo = visao(cabecalho);
      const mesmoNome = cabecalho.subarray(TAMANHO_LOCAL).every((byte, n) => byte === indice[posicao + TAMANHO_DIRETORIO + n]);
      if (doArquivo.getUint32(0, true) !== LOCAL || doArquivo.getUint16(8, true) !== metodo || doArquivo.getUint16(26, true) !== nome || !mesmoNome) return false;
      const dados = local + TAMANHO_LOCAL + nome + doArquivo.getUint16(28, true);
      if (dados + guardado > inicio || !(await conteudoConfere(arquivo.slice(dados, dados + guardado), metodo, crc, original, sinal))) return false;
      posicao += TAMANHO_DIRETORIO + nome + extra + comentario;
    }
    return posicao === tamanho;
  } catch {
    // Campo fora do lugar ou compressão inválida: também é arquivo estragado.
    return false;
  }
}
