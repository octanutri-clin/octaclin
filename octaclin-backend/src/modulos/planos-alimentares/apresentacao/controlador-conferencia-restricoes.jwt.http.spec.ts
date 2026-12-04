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
import { ConferenciaRestricoesPublicacao } from '../aplicacao/conferencia-restricoes-publicacao';
import { ControladorConferenciaRestricoes } from './controlador-conferencia-restricoes';

/** FOOD06 P4-2a: rota de conferência com as guardas REAIS. Serviço simulado; dados sintéticos. */
const tenant = '22222222-2222-4222-8222-222222222222';
const usuario = '11111111-1111-4111-8111-111111111111';
const paciente = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const restricao = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const CHAVES = ['APP_AMBIENTE', 'JWT_SEGREDO', 'JWT_REFRESH_SEGREDO', 'JWT_EMISSOR', 'JWT_AUDIENCIA'] as const;
const resumo = {
  escopo: 'completo', exigeConferencia: true, registrosNaoVisiveis: false, paraConferir: 1, impressao: 'a'.repeat(64),
  clinicas: [{ id: restricao, estado: 'ativa', alvoDeclarado: 'Amendoim', subtipoClinico: 'alergia_alimentar', gravidade: 'grave', observacao: 'CANARIO_OBS' }],
  escolhas: [], autorUsuarioId: 'CANARIO_INTERNO'
};
const consultar = jest.fn(async (): Promise<unknown> => resumo);
const sessoes = { estaAtiva: jest.fn(async () => true) };
let flagLigada = true;
const flags = { habilitada: jest.fn(async (_t: string, chave: string) => chave === 'restricoes.clinicas' && flagLigada) };

describe('conferência das restrições para publicar (P4-2a) com guardas reais', () => {
  let app: NestExpressApplication, url: string;
  const jwt = new JwtService({});
  const logs: unknown[][] = [];
  const snapshot = new Map(CHAVES.map(nome => [nome, process.env[nome]]));
  const token = (papel: PapelUsuario, extra: Record<string, unknown> = {}) => jwt.signAsync(
    { sub: usuario, tenantId: tenant, sid: randomUUID(), tipo: TIPO_TOKEN_ACESSO, papel, emailHash: 'hash-sintetico',
      permissoes: contextoAcessoPorPapel(papel).permissoes, mfa: true, ...extra },
    opcoesAssinatura(TIPO_TOKEN_ACESSO, randomUUID()));
  const post = async (caminho: string, papel: PapelUsuario | undefined, body: unknown = {}, extra: Record<string, unknown> = {}) =>
    fetch(`${url}/${caminho}`, { method: 'POST', headers: { 'content-type': 'application/json',
      ...(papel ? { authorization: `Bearer ${await token(papel, extra)}` } : {}) }, body: JSON.stringify(body) });
  const rota = `pacientes/${paciente}/restricoes/conferencia-publicacao`;

  beforeAll(async () => {
    process.env.APP_AMBIENTE = 'producao';
    process.env.JWT_SEGREDO = 'a'.repeat(48);
    process.env.JWT_REFRESH_SEGREDO = 'b'.repeat(48);
    delete process.env.JWT_EMISSOR; delete process.env.JWT_AUDIENCIA;
    const modulo = await Test.createTestingModule({ controllers: [ControladorConferenciaRestricoes], providers: [
      GuardaJwt, GuardaPapeis, GuardaPermissoes, GuardaFeatureFlag,
      { provide: JwtService, useValue: jwt }, { provide: ServicoSessoes, useValue: sessoes },
      { provide: ServicoFeatureFlags, useValue: flags }, { provide: ServicoAuditoria, useValue: { registrar: jest.fn() } },
      { provide: ConferenciaRestricoesPublicacao, useValue: { consultar } }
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
  beforeEach(() => { consultar.mockClear(); flags.habilitada.mockClear(); logs.length = 0; flagLigada = true; });
  afterEach(() => { expect(inspect(logs, { depth: 10 })).not.toMatch(/CANARIO_|Amendoim/); });

  it('Professional recebe a projeção mínima, no-store, com a identidade do token', async () => {
    const r = await post(rota, 'Professional');
    expect(r.status).toBe(200); expect(r.headers.get('cache-control')).toBe('private, no-store');
    const corpo = await r.json();
    expect(corpo).toEqual({ escopo: 'completo', exigeConferencia: true, registrosNaoVisiveis: false, paraConferir: 1, impressao: 'a'.repeat(64),
      clinicas: [{ id: restricao, estado: 'ativa', alvoDeclarado: 'Amendoim', subtipoClinico: 'alergia_alimentar', gravidade: 'grave' }], escolhas: [] });
    expect(JSON.stringify(corpo)).not.toContain('CANARIO');
    expect(consultar).toHaveBeenCalledWith(expect.objectContaining({ tenantId: tenant, usuarioId: usuario, papel: 'Professional' }), paciente);
  });

  it('sem token 401; Collaborator, Patient, Client e SuperAdmin 403; sem chamar o serviço', async () => {
    expect((await post(rota, undefined)).status).toBe(401);
    for (const papel of ['Collaborator', 'Patient', 'Client', 'SuperAdmin'] as const) expect((await post(rota, papel)).status).toBe(403);
    expect(consultar).not.toHaveBeenCalled();
  });

  it('Professional sem planos_alimentares.gerenciar no token recebe 403', async () => {
    const permissoes = contextoAcessoPorPapel('Professional').permissoes.filter(p => p !== 'planos_alimentares.gerenciar');
    expect((await post(rota, 'Professional', {}, { permissoes })).status).toBe(403);
    expect(consultar).not.toHaveBeenCalled();
  });

  it('corpo diferente de {} e paciente inválido: 400 sem chamar o serviço e sem eco', async () => {
    for (const [caminho, body] of [[rota, { tenantId: tenant }], [rota, { impressao: 'x' }], ['pacientes/CANARIO_ID/restricoes/conferencia-publicacao', {}]] as const) {
      const r = await post(caminho, 'Professional', body);
      expect(r.status).toBe(400); expect(await r.text()).not.toMatch(/CANARIO_/);
    }
    expect(consultar).not.toHaveBeenCalled();
  });

  it('flag desligada fecha a rota', async () => {
    flagLigada = false;
    expect((await post(rota, 'Professional')).status).toBe(403);
    expect(consultar).not.toHaveBeenCalled();
  });

  it('resposta malformada do serviço vira 500 genérico; 409 do serviço vira mensagem fixa', async () => {
    for (const ruim of [{ ...resumo, impressao: 'CANARIO_RUIM' }, { ...resumo, clinicas: [{ id: 'CANARIO_ID', estado: 'ativa' }] },
      { ...resumo, clinicas: [{ id: restricao, estado: 'inativa' }] }, { ...resumo, escopo: 'CANARIO_RUIM' }]) {
      consultar.mockResolvedValueOnce(ruim);
      const r = await post(rota, 'Professional');
      expect(r.status).toBe(500); expect(await r.text()).not.toMatch(/CANARIO_/);
    }
    const { ConflictException } = await import('@nestjs/common');
    consultar.mockRejectedValueOnce(new ConflictException('CANARIO_CONFLITO'));
    const c = await post(rota, 'Professional');
    expect(c.status).toBe(409); expect(await c.text()).not.toMatch(/CANARIO_/);
  });
});
