const FIM = 0x06054b50;
const DIRETORIO = 0x02014b50;
const TAMANHO_FIM = 22;

/**
 * O ZIP termina com um registro que aponta o índice dos arquivos. Resposta cortada pode chegar como 200 e parecer inteira;
 * sem o registro no fim, ou com o índice fora do lugar, falta um pedaço. O sistema grava sem comentário e abaixo de 4 GB.
 */
export async function zipCompleto(arquivo: Blob): Promise<boolean> {
  const inicioFim = arquivo.size - TAMANHO_FIM;
  if (inicioFim <= 0) return false;
  const fim = new DataView(await arquivo.slice(inicioFim).arrayBuffer());
  const [arquivos, tamanho, inicio] = [fim.getUint16(10, true), fim.getUint32(12, true), fim.getUint32(16, true)];
  if (fim.getUint32(0, true) !== FIM || !arquivos || tamanho < 4 || inicio + tamanho !== inicioFim) return false;
  return new DataView(await arquivo.slice(inicio, inicio + 4).arrayBuffer()).getUint32(0, true) === DIRETORIO;
}
