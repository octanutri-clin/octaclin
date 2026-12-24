import { inflateSync } from 'node:zlib';

/**
 * WOFF 1.0 é o TTF com cada tabela comprimida. O leitor de fontes do PDF descomprimiria a tabela de desenhos a cada
 * letra (11 ms por registro clínico); abrindo uma vez aqui, isso some e o arquivo oficial fica intacto no repositório.
 */
export function abrirWoff(woff: Buffer): Buffer {
  if (woff.toString('latin1', 0, 4) !== 'wOFF') throw new Error('Fonte WOFF invalida.');
  const total = woff.readUInt16BE(12);
  const cabecalho = Buffer.alloc(12 + total * 16);
  woff.copy(cabecalho, 0, 4, 8);
  const potencia = 2 ** Math.floor(Math.log2(total));
  cabecalho.writeUInt16BE(total, 4);
  cabecalho.writeUInt16BE(potencia * 16, 6);
  cabecalho.writeUInt16BE(Math.log2(potencia), 8);
  cabecalho.writeUInt16BE((total - potencia) * 16, 10);
  const partes: Buffer[] = [cabecalho];
  let posicao = cabecalho.length;
  for (let i = 0; i < total; i += 1) {
    const [inicio, comprimido, original] = [4, 8, 12].map((d) => woff.readUInt32BE(44 + i * 20 + d));
    const bruto = woff.subarray(inicio, inicio + comprimido);
    const tabela = comprimido < original ? inflateSync(bruto) : bruto;
    const entrada = 12 + i * 16;
    woff.copy(cabecalho, entrada, 44 + i * 20, 48 + i * 20);
    woff.copy(cabecalho, entrada + 4, 60 + i * 20, 64 + i * 20);
    cabecalho.writeUInt32BE(posicao, entrada + 8);
    cabecalho.writeUInt32BE(original, entrada + 12);
    partes.push(tabela, Buffer.alloc((4 - (original % 4)) % 4));
    posicao += original + ((4 - (original % 4)) % 4);
  }
  return Buffer.concat(partes);
}
