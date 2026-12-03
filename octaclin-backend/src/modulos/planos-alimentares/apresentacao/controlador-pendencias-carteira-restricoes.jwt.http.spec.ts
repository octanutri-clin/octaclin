import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { criarPipeValidacaoHttp } from '../../../infraestrutura/http/pipe-validacao-http';
import { middlewareErroRestricoesClinicas, middlewareRestricoesClinicas } from '../../../infraestrutura/http/middleware-restricoes-clinicas';
import { ServicoAuditoria } from '../../../infraestrutura/auditoria/servico-auditoria';
import { ServicoFeatureFlags } from '../../../infraestrutura/feature-flags/servico-feature-flags';
import { GuardaFeatureFlag } from '../../../infraestrutura/feature-flags/guarda-feature-flag';
import { GuardaJwt } from '../../auth/apresentacao/guarda-jwt';
import { GuardaPapeis } from '../../auth/apresentacao/guarda-papeis';
import { GuardaPermissoes } from '../../auth/apresentacao/guarda-permissoes';
import { ServicoSessoes } from '../../auth/aplicacao/servico-sessoes';
import { TIPO_TOKEN_ACESSO } from '../../auth/dominio/claims-token';
import { contextoAcessoPorPapel } from '../../auth/dominio/permissoes';
import type { PapelUsuario } from '../../auth/dominio/usuario-autenticado';
import { opcoesAssinatura } from '../../auth/infraestrutura/configuracao-jwt';
import { ServicoPendenciasCarteiraRestricoes } from '../aplicacao/servico-pendencias-carteira-restricoes';
import { ControladorPendenciasCarteiraRestricoes } from './controlador-pendencias-carteira-restricoes';

/** FOOD06 P3-9: pendências da carteira com as guardas REAIS. Serviço simulado; dados sintéticos. */
const tenant = '22222222-2222-4222-8222-222222222222';
const usuario = '11111111-1111-4111-8111-111111111111';
const paciente = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CHAVES = ['APP_AMBIENTE', 'JWT_SEGREDO', 'JWT_REFRESH_SEGREDO', 'JWT_EMISSOR', 'JWT_AUDIENCIA'] as const;
const item = { pacienteId: paciente, nome: 'Júlia Sintética', informacoes: 1, pedidos: 1, maisAntigaEm: '2026-11-12T10:00:00.000Z' };
const listar = jest.fn(async (): Promise<unknown> => ({ pacientes: [item], maisPacientes: false }));
const sessoes = { estaAtiva: jest.fn(async () => true) };
let flagLigada = true;
const flags = { habilitada: jest.fn(async (_t: string, chave: string) => chave === 'restricoes.clinicas' && flagLigada) };
const ROTA = 'profissional/restricoes/pendencias/listar';

describe('pendências da carteira com guardas reais (P3-9)', () => {
  let app: NestExpressApplication, url: string;
  const jwt = new JwtService({});
  const logs: unknown[][] = [];
  const snapshot = new Map(CHAVES.map(nome => [nome, process.env[nome]]));
  const token = (papel: PapelUsuario, extra: Record<string, unknown> = {}) => jwt.signAsync(
    { sub: usuario, tenantId: tenant, sid: randomUUID(), tipo: TIPO_TOKEN_ACESSO, papel, emailHash: 'hash-sintetico',
      permissoes: contextoAcessoPorPapel(papel).permissoes, mfa: true, ...extra },
    opcoesAssinatura(TIPO_TOKEN_ACESSO, randomUUID()));
  const post = async (papel: PapelUsuario | undefined, body: unknown = {}, extra: Record<string, unknown> = {}, bruto?: string) =>
    fetch(`${url}/${ROTA}`, { method: 'POST', headers: { 'content-type': 'application/json',
      ...(papel ? { authorization: `Bearer ${await token(papel, extra)}` } : {}) }, body: bruto ?? JSON.stringify(body) });

  beforeAll(async () => {
    process.env.APP_AMBIENTE = 'producao';
    process.env.JWT_SEGREDO = 'a'.repeat(48);
    process.env.JWT_REFRESH_SEGREDO = 'b'.repeat(48);
    delete process.env.JWT_EMISSOR; delete process.env.JWT_AUDIENCIA;
    const modulo = await Test.createTestingModule({ controllers: [ControladorPendenciasCarteiraRestricoes], providers: [
      GuardaJwt, GuardaPapeis, GuardaPermissoes, GuardaFeatureFlag,
      { provide: JwtService, useValue: jwt }, { provide: ServicoSessoes, useValue: sessoes },
      { provide: ServicoFeatureFlags, useValue: flags }, { provide: ServicoAuditoria, useValue: { registrar: jest.fn() } },
      { provide: ServicoPendenciasCarteiraRestricoes, useValue: { listar } }
    ] }).compile();
    const logger = { log: (...x: unknown[]) => logs.push(x), error: (...x: unknown[]) => logs.push(x), warn: (...x: unknown[]) => logs.push(x),
      debug: (...x: unknown[]) => logs.push(x), verbose: (...x: unknown[]) => logs.push(x) };
    app = modulo.createNestApplication<NestExpressApplication>({ rawBody: true, logger });
    app.use(middlewareRestricoesClinicas); app.useBodyParser('json', { limit: '100kb' }); app.use(middlewareErroRestricoesClinicas);
    app.useGlobalPipes(criarPipeValidacaoHttp());
    await app.listen(0, '127.0.0.1'); url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await app.close();
    for (const [nome, valor] of snapshot) { if (valor === undefined) delete process.env[nome]; else process.env[nome] = valor; }
  });
  beforeEach(() => { listar.mockClear(); flags.habilitada.mockClear(); logs.length = 0; flagLigada = true; });
  afterEach(() => { expect(inspect(logs, { depth: 10 })).not.toMatch(/CANARIO_|Júlia/); });

  it('Professional lista com a identidade do token; projeção só com id, nome, informações, pedidos e data; no-store', async () => {
    listar.mockResolvedValueOnce({ pacientes: [{ ...item, tenantId: 'CANARIO_TENANT', conteudo: 'CANARIO_CONTEUDO' }], maisPacientes: false, extra: 'CANARIO' });
    const r = await post('Professional');
    expect(r.status).toBe(200); expect(r.headers.get('cache-control')).toBe('private, no-store');
    const corpo = await r.json();
    expect(corpo).toEqual({ pacientes: [item], maisPacientes: false });
    expect(JSON.stringify(corpo)).not.toContain('CANARIO');
    expect(listar).toHaveBeenCalledWith(expect.objectContaining({ tenantId: tenant, usuarioId: usuario, papel: 'Professional' }));
  });

  it('outros papéis 403, sem token 401, sem pacientes.ler 403; o serviço não é chamado', async () => {
    for (const papel of ['Collaborator', 'Patient', 'Client', 'SuperAdmin'] as const) expect((await post(papel)).status).toBe(403);
    expect((await post(undefined)).status).toBe(401);
    expect((await post('Professional', {}, { permissoes: [] })).status).toBe(403);
    expect(listar).not.toHaveBeenCalled();
  });

  it('corpo diferente de {} e JSON inválido respondem 400 sem eco nem chamada', async () => {
    for (const body of [{ tenantId: tenant }, { profissionalId: 'CANARIO_X' }, [], null]) {
      const r = await post('Professional', body);
      expect(r.status).toBe(400); expect(await r.text()).not.toMatch(/CANARIO_/);
    }
    const bruto = await post('Professional', undefined, {}, '{"CANARIO_JSON":');
    expect(bruto.status).toBe(400); expect(await bruto.text()).not.toMatch(/CANARIO_/);
    expect(bruto.headers.get('cache-control')).toBe('private, no-store');
    expect(listar).not.toHaveBeenCalled();
  });

  it('flag desligada fecha a rota', async () => {
    flagLigada = false;
    expect((await post('Professional')).status).toBe(403);
    expect(listar).not.toHaveBeenCalled();
  });

  it('resposta malformada do serviço vira 500 genérico, sem eco', async () => {
    for (const ruim of [{ pacientes: [{ ...item, pacienteId: 'CANARIO_ID' }], maisPacientes: false },
      { pacientes: [{ ...item, informacoes: 0, pedidos: 0 }], maisPacientes: false },
      { pacientes: [{ ...item, pedidos: -1 }], maisPacientes: false }, { pacientes: [{ ...item, pedidos: 1.5 }], maisPacientes: false },
      { pacientes: [{ ...item, informacoes: undefined, quantidade: 2 }], maisPacientes: false }, { pacientes: [{ ...item, informacoes: '1' }], maisPacientes: false }, { pacientes: [{ ...item, nome: '' }], maisPacientes: false },
      { pacientes: [{ ...item, maisAntigaEm: 'CANARIO_DATA' }], maisPacientes: false }, { pacientes: [item], maisPacientes: 'CANARIO' },
      { pacientes: 'CANARIO' }, null, { pacientes: Array.from({ length: 51 }, () => item), maisPacientes: true }]) {
      listar.mockResolvedValueOnce(ruim);
      const r = await post('Professional');
      expect(r.status).toBe(500); expect(await r.text()).not.toMatch(/CANARIO_|Júlia/);
    }
  });

  it('erros do serviço saem com mensagem fixa (403 e 409)', async () => {
    const { ForbiddenException, ConflictException } = await import('@nestjs/common');
    listar.mockRejectedValueOnce(new ForbiddenException('CANARIO_DETALHE'));
    const negado = await post('Professional');
    expect(negado.status).toBe(403); expect(await negado.text()).not.toMatch(/CANARIO_/);
    listar.mockRejectedValueOnce(new ConflictException('CANARIO_DETALHE'));
    expect((await post('Professional')).status).toBe(409);
  });
});
