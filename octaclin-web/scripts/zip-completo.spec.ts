import assert from 'node:assert/strict';
import test from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { zipCompleto } from '../lib/zip-completo';

/** Mesma forma do que o backend grava: tamanho e CRC depois de cada arquivo, e de novo no índice. */
function montar(entradas: Array<[nome: string, conteudo: Buffer, comprimir?: boolean]>) {
  const partes: Buffer[] = [], indice: Buffer[] = [], dados: number[] = [];
  let posicao = 0;
  const juntar = (b: Buffer) => { partes.push(b); posicao += b.length; };
  for (const [nome, conteudo, comprimir] of entradas) {
    const n = Buffer.from(nome), metodo = comprimir ? 8 : 0, corpo = comprimir ? deflateRawSync(conteudo) : conteudo, inicio = posicao;
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 6); local.writeUInt16LE(metodo, 8); local.writeUInt16LE(n.length, 26);
    juntar(Buffer.concat([local, n]));
    dados.push(posicao);
    juntar(corpo);
    const depois = Buffer.alloc(16); depois.writeUInt32LE(0x08074b50, 0); depois.writeUInt32LE(crc32(conteudo), 4); depois.writeUInt32LE(corpo.length, 8); depois.writeUInt32LE(conteudo.length, 12);
    juntar(depois);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(metodo, 10); c.writeUInt32LE(crc32(conteudo), 16);
    c.writeUInt32LE(corpo.length, 20); c.writeUInt32LE(conteudo.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(inicio, 42);
    indice.push(c, n);
  }
  const central = Buffer.concat(indice), fim = Buffer.alloc(22), inicioIndice = posicao;
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(entradas.length, 8); fim.writeUInt16LE(entradas.length, 10); fim.writeUInt32LE(central.length, 12); fim.writeUInt32LE(inicioIndice, 16);
  return { bytes: Buffer.concat([...partes, central, fim]), dados, inicioIndice };
}
const conferir = (bytes: Buffer) => zipCompleto(new Blob([new Uint8Array(bytes)]));
const trocar = (bytes: Buffer, posicao: number) => { const copia = Buffer.from(bytes); copia[posicao] ^= 0xff; return copia; };

const foto = Buffer.alloc(300_000, 'foto-sintetica');
const ficha = montar([['anexos/001.jpg', foto], ['ficha.pdf', Buffer.from('%PDF-sintetico')], ['dados.json', Buffer.from('{"sintetico":true}'.repeat(500)), true], ['LEIA-ME.txt', Buffer.alloc(0)]]);

test('ZIP inteiro é aceito, com arquivo guardado, comprimido e vazio', async () => assert.equal(await conferir(ficha.bytes), true));

// R4-760-03: o fim e o índice intactos não provam que o miolo chegou certo.
for (const [onde, posicao] of [
  ['no começo de um anexo', ficha.dados[0]], ['no meio de um anexo', ficha.dados[0] + 200_000], ['no PDF', ficha.dados[1] + 3], ['nos dados comprimidos', ficha.dados[2] + 5],
  ['no nome de um arquivo', ficha.dados[1] - 2], ['na marca de início de um arquivo', 0], ['no índice', ficha.inicioIndice + 17]
] as const) test(`byte trocado ${onde} é recusado`, async () => assert.equal(await conferir(trocar(ficha.bytes, posicao)), false));

/** Saída real do `montarZip` do backend: guardado, comprimido e vazio. A suíte da exportação confere que ele ainda grava assim. */
const DO_BACKEND = Buffer.from([
  '504b030414000800000029569a5d00000000000000000000000005000000612e6a7067666f746f504b0708e53bdcea0400000004000000',
  '504b030414000800080029569a5d00000000000000000000000006000000642e6a736f6eab564a54b232ac0500504b0708afac1b560900000007000000',
  '504b030414000800000029569a5d0000000000000000000000000100000076504b0708000000000000000000000000',
  '504b0102140014000000000029569a5de53bdcea0400000004000000050000000000000000000000000000000000612e6a7067',
  '504b0102140014000000080029569a5dafac1b560900000007000000060000000000000000000000000037000000642e6a736f6e',
  '504b0102140014000000000029569a5d00000000000000000000000001000000000000000000000000007400000076',
  '504b0506000000000300030096000000a30000000000'
].join(''), 'hex');

// R4-760-05: nenhum campo fica sem conferência, nem o que só alguns programas de abrir ZIP olham.
test('qualquer bit trocado no ZIP do backend é recusado', async () => {
  assert.equal(await conferir(DO_BACKEND), true);
  const aceitos: string[] = [];
  for (let posicao = 0; posicao < DO_BACKEND.length; posicao += 1) {
    for (let bit = 0; bit < 8; bit += 1) {
      const copia = Buffer.from(DO_BACKEND);
      copia[posicao] ^= 1 << bit;
      if (await conferir(copia)) aceitos.push(`${posicao}:${bit}`);
    }
  }
  // Sobra do último byte comprimido: o formato manda ignorar, e o conteúdo que sai é o mesmo.
  const enchimento = DO_BACKEND.indexOf(Buffer.from('504b0708afac', 'hex')) - 1;
  assert.deepEqual(aceitos, [2, 3, 4, 5, 6, 7].map((bit) => `${enchimento}:${bit}`));
});

test('ZIP marcado como protegido por senha nos dois lugares é recusado', async () => {
  const copia = Buffer.from(DO_BACKEND);
  copia[6] ^= 1;
  copia[DO_BACKEND.indexOf(Buffer.from('504b0102', 'hex')) + 8] ^= 1;
  assert.equal(await conferir(copia), false);
});

test('contagem do fim que não bate com o índice é recusada', async () => {
  const menos = Buffer.from(ficha.bytes); menos.writeUInt16LE(3, menos.length - 12);
  assert.equal(await conferir(menos), false);
});

// R4-760-04: o backend para em 65.534 arquivos; até ali o ZIP é comum e tem de ser aceito.
test('ficha no limite de arquivos é aceita', async () => {
  const vazio = Buffer.alloc(0);
  assert.equal(await conferir(montar(Array.from({ length: 65_534 }, (_, i) => [String(i), vazio])).bytes), true);
});

test('quem cancela não espera a conferência terminar', async () => {
  const pedido = new AbortController();
  pedido.abort();
  assert.equal(await zipCompleto(new Blob([new Uint8Array(ficha.bytes)]), pedido.signal), false);
});
