import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { get } from 'node:http';
import { ExecutionContext, INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { unzipSync } from 'fflate';
import type { UsuarioAutenticado } from '../../../auth/dominio/usuario-autenticado';
import { CHAVE_PERMISSOES, CHAVE_REAUTENTICACAO } from '../../../auth/apresentacao/decorators';
import { GuardaJwt } from '../../../auth/apresentacao/guarda-jwt';
import { GuardaPapeis } from '../../../auth/apresentacao/guarda-papeis';
import { GuardaPermissoes } from '../../../auth/apresentacao/guarda-permissoes';
import { GuardaReautenticacao } from '../../../auth/apresentacao/guarda-reautenticacao';
import { ControladorExportacaoFicha } from '../../apresentacao/controlador-exportacao-ficha';
import * as leitura from './coletar-ficha';
import { abrirWoff } from './abrir-woff';
import { formatar, montarPdf, rotular } from './montar-pdf';
import { LIMITE_ANEXOS_BYTES, ServicoExportacaoFicha } from './servico-exportacao-ficha';

const pacienteId = '11111111-1111-4111-8111-111111111111';
const usuario = { usuarioId: 'u', tenantId: 't', papel: 'SuperAdmin', emailHash: 'h', permissoes: [] } as UsuarioAutenticado;
const anexo = (conteudo: Buffer, extra: Partial<leitura.Anexo> = {}): leitura.Anexo => ({
  id: 'a', bucket: 'b', chave: 'k', mimeType: 'image/jpeg', tamanho: conteudo.length, hash: createHash('sha256').update(conteudo).digest('hex'),
  categoria: 'foto', criadoEm: new Date('2026-03-01T12:00:00Z'), nomeOriginal: '../../fuga.exe', ...extra
});

function montar(anexos: leitura.Anexo[] = [], lerObjeto: jest.Mock = jest.fn()) {
  jest.spyOn(leitura, 'coletarFicha').mockImplementation(async () => ({
    clinica: 'Clínica sintética', anexos: [...anexos], pendencias: [],
    secoes: { cadastro: [{ id: pacienteId, nome: 'Paciente Sintético' }], evolucoes: [{ criado_em: new Date(), conteudo: 'IMC ≥ 30 → β-caroteno 😀' }] }
  }));
  const gravadas: Array<Record<string, unknown>> = [];
  const findOne = jest.fn(async (_opcoes: { where: Record<string, unknown> }) => ({ id: pacienteId }));
  const gerenciador = {
    query: jest.fn(async () => []),
    getRepository: () => ({ findOne, create: (d: unknown) => d, save: async (d: Record<string, unknown>) => { gravadas.push(d); return d; } })
  };
  const auditoria = { registrar: jest.fn(async () => undefined) };
  const servico = new ServicoExportacaoFicha({ executar: async (_t: string, op: (g: unknown) => unknown) => op(gerenciador) } as never, {} as never, { lerObjeto } as never, auditoria as never, {} as never);
  return { servico, auditoria, gravadas, findOne };
}
async function juntar(zip: AsyncIterable<Uint8Array>) { const partes: Uint8Array[] = []; for await (const p of zip) partes.push(p); return unzipSync(Buffer.concat(partes)); }
const texto = (b: Uint8Array) => Buffer.from(b).toString('utf8');

describe('exportação da ficha', () => {
  afterEach(() => jest.restoreAllMocks());

  it('entrega PDF, dados e anexos, com nome de arquivo que não vem de quem enviou', async () => {
    const conteudo = Buffer.from('foto-sintetica');
    const { servico, auditoria, gravadas } = montar([anexo(conteudo)], jest.fn(async () => conteudo));
    const arquivos = await juntar(await servico.exportar(usuario, pacienteId, {}));
    expect(Object.keys(arquivos).sort()).toEqual(['LEIA-ME.txt', 'anexos/001-2026-03-01-foto.jpg', 'dados.json', 'ficha.pdf']);
    expect(texto(arquivos['ficha.pdf'].subarray(0, 5))).toBe('%PDF-');
    expect(texto(arquivos['anexos/001-2026-03-01-foto.jpg'])).toBe('foto-sintetica');
    const dados = JSON.parse(texto(arquivos['dados.json']));
    expect(dados.anexos[0]).toMatchObject({ arquivo: 'anexos/001-2026-03-01-foto.jpg', nomeOriginal: '../../fuga.exe' });
    expect(texto(arquivos['LEIA-ME.txt'])).toContain('Nada ficou de fora');
    expect(gravadas).toEqual([expect.objectContaining({ acao: 'pacientes.exportacao_ficha.iniciar' })]);
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ metadados: expect.objectContaining({ completo: true, totalAnexos: 1, totalAnexosFaltantes: 0 }) }));
  });

  it.each([
    ['some do armazenamento', jest.fn(async () => { throw new Error('chave secreta do objeto'); })],
    ['não confere com o enviado', jest.fn(async () => Buffer.from('outro conteudo'))]
  ])('anexo que %s vira aviso, e o resto sai', async (_nome, lerObjeto) => {
    const { servico, auditoria } = montar([anexo(Buffer.from('foto'))], lerObjeto);
    const arquivos = await juntar(await servico.exportar(usuario, pacienteId, {}));
    expect(Object.keys(arquivos).filter((n) => n.startsWith('anexos/'))).toEqual([]);
    expect(texto(arquivos['LEIA-ME.txt'])).toContain('O anexo 1 (foto, 2026-03-01) não pôde ser lido');
    expect(texto(arquivos['LEIA-ME.txt'])).not.toContain('chave secreta');
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ metadados: expect.objectContaining({ totalAnexosFaltantes: 1 }) }));
  });

  it('procura a ficha só na clínica de quem pediu, mesmo sem contar com o RLS', async () => {
    const { servico, findOne } = montar();
    await juntar(await servico.exportar(usuario, pacienteId, {}));
    expect(findOne.mock.calls[0][0].where).toMatchObject({ id: pacienteId, tenantId: usuario.tenantId });
  });

  it.each(['Collaborator', 'Client', 'Patient'] as const)('recusa o papel %s', async (papel) => {
    await expect(montar().servico.exportar({ ...usuario, papel }, pacienteId, {})).rejects.toMatchObject({ status: 403 });
  });

  it('recusa ficha com anexos acima do limite e libera a vaga', async () => {
    const { servico } = montar([anexo(Buffer.from('x'), { tamanho: LIMITE_ANEXOS_BYTES + 1 })]);
    for (let i = 0; i < 3; i += 1) await expect(servico.exportar(usuario, pacienteId, {})).rejects.toMatchObject({ status: 413 });
  });

  it('erro do banco não leva o detalhe para fora', async () => {
    const { servico } = montar();
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(leitura, 'coletarFicha').mockRejectedValue(Object.assign(new Error('select segredo'), { code: '42703' }));
    await expect(servico.exportar(usuario, pacienteId, {})).rejects.toMatchObject({ status: 503, message: expect.not.stringContaining('segredo') });
    expect(log.mock.calls).toEqual([['Exportacao da ficha falhou: Error 42703']]);
  });

  it('atende uma por vez e devolve a vaga de quem desiste antes do primeiro byte', async () => {
    const { servico, auditoria } = montar();
    const primeira = await servico.exportar(usuario, pacienteId, {});
    await expect(servico.exportar(usuario, pacienteId, {})).rejects.toMatchObject({ status: 503 });
    await primeira.return(undefined);
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ metadados: expect.objectContaining({ completo: false }) }));
    await juntar(await servico.exportar(usuario, pacienteId, {}));
  });
});

describe('rota de exportação', () => {
  let app: INestApplication;
  afterEach(async () => { jest.restoreAllMocks(); await app?.close(); });

  it('exige senha confirmada e permissão de gerenciar', () => {
    const rota = ControladorExportacaoFicha.prototype.exportar;
    expect(Reflect.getMetadata(CHAVE_REAUTENTICACAO, rota)).toBe(true);
    expect(Reflect.getMetadata(CHAVE_PERMISSOES, rota)).toEqual(['pacientes.gerenciar']);
    expect(Reflect.getMetadata('__guards__', ControladorExportacaoFicha)).toEqual([GuardaJwt, GuardaPapeis, GuardaPermissoes, GuardaReautenticacao]);
  });

  it('entrega sem cache; quem fecha no meio devolve a vaga', async () => {
    const grande = Buffer.alloc(8 * 1024 * 1024, 1);
    const { servico, auditoria } = montar(Array.from({ length: 4 }, () => anexo(grande)), jest.fn(async () => grande));
    const passa = { canActivate: (c: ExecutionContext) => { c.switchToHttp().getRequest().usuarioAutenticado = usuario; return true; } };
    const modulo = Test.createTestingModule({ controllers: [ControladorExportacaoFicha], providers: [{ provide: ServicoExportacaoFicha, useValue: servico }] });
    for (const guarda of [GuardaJwt, GuardaPapeis, GuardaPermissoes, GuardaReautenticacao]) modulo.overrideGuard(guarda).useValue(passa);
    app = (await modulo.compile()).createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    const url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/pacientes/${pacienteId}/exportacao`;

    for (let i = 1; i <= 3; i += 1) {
      await new Promise<void>((resolve, reject) => {
        const pedido = get(url, { method: 'POST' }, (r) => r.once('data', () => { pedido.destroy(); resolve(); }));
        pedido.on('error', (e: NodeJS.ErrnoException) => (e.code === 'ECONNRESET' ? undefined : reject(e)));
      });
      for (let t = 0; t < 100 && auditoria.registrar.mock.calls.length < i; t += 1) await new Promise((r) => setTimeout(r, 20));
      expect(auditoria.registrar).toHaveBeenLastCalledWith(expect.objectContaining({ metadados: expect.objectContaining({ completo: false }) }));
    }
    // Quem fecha enquanto a ficha ainda está sendo lida, antes de qualquer resposta.
    const pronta = jest.mocked(leitura.coletarFicha).getMockImplementation()!;
    let liberar: () => void = () => undefined;
    jest.mocked(leitura.coletarFicha).mockImplementation(async (...a) => { await new Promise<void>((r) => { liberar = r; }); return pronta(...a); });
    const cedo = get(url, { method: 'POST' });
    cedo.on('error', () => undefined);
    for (let t = 0; t < 100 && jest.mocked(leitura.coletarFicha).mock.calls.length < 4; t += 1) await new Promise((r) => setTimeout(r, 20));
    cedo.destroy();
    await new Promise((r) => setTimeout(r, 100));
    liberar();
    for (let t = 0; t < 100 && auditoria.registrar.mock.calls.length < 4; t += 1) await new Promise((r) => setTimeout(r, 20));
    expect(auditoria.registrar).toHaveBeenCalledTimes(4);
    jest.mocked(leitura.coletarFicha).mockImplementation(pronta);

    const resposta = await fetch(url, { method: 'POST' });
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get('cache-control')).toBe('private, no-store');
    expect(resposta.headers.get('content-disposition')).toBe('attachment; filename="ficha-paciente.zip"');
    expect(Object.keys(unzipSync(new Uint8Array(await resposta.arrayBuffer())))).toHaveLength(7);
  });
});

describe('PDF', () => {
  const montarComRegistros = (n: number) => montarPdf(
    { clinica: 'c', anexos: [], pendencias: [], secoes: { cadastro: [{ nome: 'x' }], evolucoes: Array.from({ length: n }, (_, i) => ({ titulo: `T${i}`, conteudo: 'palavra comum repetida. '.repeat(30) })) } },
    { geradoEm: new Date(), timezone: 'America/Sao_Paulo', nomePaciente: 'x' });

  it('ficha longa não para o servidor: outras tarefas rodam entre os registros', async () => {
    let voltas = 0;
    let ativo = true;
    const girar = () => { voltas += 1; if (ativo) setImmediate(girar); };
    setImmediate(girar);
    await montarComRegistros(60);
    ativo = false;
    expect(voltas).toBeGreaterThan(55);
  });

  it('abre a fonte sem mudar o conteúdo e recusa o que não é WOFF', () => {
    const ttf = abrirWoff(readFileSync(join(__dirname, 'fontes', 'IBMPlexSans-Regular.woff')));
    expect(ttf.readUInt32BE(0)).toBe(0x00010000);
    for (let i = 0; i < ttf.readUInt16BE(4); i += 1) {
      const [soma, inicio, tamanho] = [4, 8, 12].map((d) => ttf.readUInt32BE(12 + i * 16 + d));
      if (ttf.toString('latin1', 12 + i * 16, 16 + i * 16) === 'head') continue; // a soma de `head` ignora um campo próprio
      const tabela = Buffer.concat([ttf.subarray(inicio, inicio + tamanho), Buffer.alloc((4 - (tamanho % 4)) % 4)]);
      let calculada = 0;
      for (let p = 0; p < tabela.length; p += 4) calculada = (calculada + tabela.readUInt32BE(p)) >>> 0;
      expect(calculada).toBe(soma);
    }
    expect(() => abrirWoff(Buffer.from('qualquer coisa'))).toThrow('Fonte WOFF invalida.');
  });
});

describe('texto do PDF', () => {
  it.each([
    ['valor_centavos', 18050, 'R$\u00a0180,50'], ['quantidade', '100.000', '100'], ['quantidade', '1.500', '1,5'], ['x', '2026-03-01', '01/03/2026'],
    ['x', new Date('2026-03-01T01:30:00Z'), '28/02/2026, 22:30'], ['x', '2026-03-01T01:30:00.000Z', '28/02/2026, 22:30'], ['x', 1.75, '1,75'], ['x', true, 'Sim'],
    ['forma', 'cartao_credito', 'Cartão crédito'], ['x', '12.345', '12.345'], ['x', 'clinica', 'clínica'], ['x', 'constructor', 'constructor']
  ])('formata %s %s', (chave, valor, esperado) => expect(formatar(chave, valor, 'America/Sao_Paulo')).toBe(esperado));

  it.each([['circunferenciaCintura', 'Circunferência cintura'], ['valor_total_centavos', 'Valor total'], ['criado_em', 'Criado em'], ['pesoKg', 'Peso (kg)'], ['constructor', 'Constructor']])('rotula %s', (chave, esperado) =>
    expect(rotular(chave)).toBe(esperado));
});
