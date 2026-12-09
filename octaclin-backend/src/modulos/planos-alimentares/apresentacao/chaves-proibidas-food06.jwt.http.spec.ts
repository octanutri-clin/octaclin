import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { request as requisicaoHttp } from 'node:http';
import { inspect } from 'node:util';
import { criarPipeValidacaoHttp } from '../../../infraestrutura/http/pipe-validacao-http';
import { GuardaChavesProibidasCorpo } from '../../../infraestrutura/http/guarda-chaves-proibidas-corpo';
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
import { ServicoPlanosAlimentares } from '../aplicacao/servico-planos-alimentares';
import { ServicoPortalRestricoes } from '../aplicacao/servico-portal-restricoes';
import { ServicoRegistroPendenciaRestricao } from '../aplicacao/servico-registro-pendencia-restricao';
import { ControladorPlanosAlimentares } from './controlador-planos-alimentares';
import { ControladorPortalRestricoesPaciente } from './controlador-portal-restricoes-paciente';
import { ControladorRestricoesClinicas } from './controlador-restricoes-clinicas';
import { ControladorRestricoesColaborador } from './controlador-restricoes-colaborador';
import { ControladorPortalRestricoes } from './controlador-portal-restricoes';
import { ControladorConferenciaRestricoes } from './controlador-conferencia-restricoes';
import { ControladorPendenciasCarteiraRestricoes } from './controlador-pendencias-carteira-restricoes';
import { ControladorDelegacoesCarteira } from '../../profissionais/apresentacao/controlador-delegacoes-carteira';
import { ControladorRepresentantesPaciente } from '../../pacientes/apresentacao/controlador-representantes-paciente';

/**
 * FOOD06 R4-01 / R4-F06-02 (auditoria Codex de 2026-12-08; decisão A do proprietário): `__proto__`, `constructor` e
 * `prototype` no corpo ORIGINAL dão 400 nas rotas FOOD06, sem chamar o serviço; autenticação e autorização continuam antes.
 * Guardas reais, pipe global real e body-parser real; serviços simulados; só dados sintéticos.
 */
const tenant = '22222222-2222-4222-8222-222222222222';
const usuario = '11111111-1111-4111-8111-111111111111';
const paciente = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const plano = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const uuid = '10000000-0000-4000-8000-000000000001';
const CHAVES = ['APP_AMBIENTE', 'JWT_SEGREDO', 'JWT_REFRESH_SEGREDO', 'JWT_EMISSOR', 'JWT_AUDIENCIA'] as const;
const operacao = { tipo: 'definir_porcao_manual', refeicaoChave: 'refeicao', itemChave: 'item', quantidade: 1.5, unidade: 'porção', porcaoGramas: 150 };
const aplicar = { rascunhoIdEsperado: uuid, rascunhoRevisaoEsperada: 1, ativacaoRevisaoEsperada: 0, operacoes: [operacao], fingerprintEsperado: 'a'.repeat(64) };
const comparar = { rascunhoIdEsperado: uuid, rascunhoRevisaoEsperada: 1, ativacaoRevisaoEsperada: 0, alternativas: [{ operacoes: [operacao] }] };
const conteudo = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Item sintético' };
const planos = {
  aplicarCenarioRascunho: jest.fn(async (): Promise<unknown> => ({ ok: true })),
  compararCenariosRascunho: jest.fn(async (): Promise<unknown> => ({ ok: true })),
  publicar: jest.fn(async (): Promise<unknown> => ({ ok: true }))
};
const registro = { registrar: jest.fn(async (): Promise<unknown> => ({ id: uuid, revisao: 1, estado: 'ativa', confirmacao: 'pendente' })) };
const flags = { habilitada: jest.fn(async () => true) };

/** Insere a chave como propriedade PRÓPRIA (como o JSON.parse do body-parser faz), com um canário no valor. */
const comChave = (texto: string, chave: string, onde: 'raiz' | 'operacao' | 'conteudo') => {
  const base = JSON.parse(texto) as Record<string, unknown>;
  const alvo = onde === 'raiz' ? base : onde === 'operacao' ? (base.operacoes as Array<Record<string, unknown>>)[0] : base.conteudo as Record<string, unknown>;
  Object.defineProperty(alvo, chave, { value: { canario: 'CANARIO_CHAVE' }, enumerable: true, configurable: true, writable: true });
  return JSON.stringify(base);
};

describe('FOOD06: chaves especiais no corpo original dão 400 (R4-01, decisão A)', () => {
  let app: NestExpressApplication, url: string;
  const jwt = new JwtService({});
  const logs: unknown[][] = [];
  const snapshot = new Map(CHAVES.map(nome => [nome, process.env[nome]]));
  const token = (papel: PapelUsuario) => jwt.signAsync(
    { sub: usuario, tenantId: tenant, sid: randomUUID(), tipo: TIPO_TOKEN_ACESSO, papel, emailHash: 'hash-sintetico',
      permissoes: contextoAcessoPorPapel(papel).permissoes, mfa: true }, opcoesAssinatura(TIPO_TOKEN_ACESSO, randomUUID()));
  const post = async (caminho: string, papel: PapelUsuario | undefined, corpo: string) => fetch(`${url}/${caminho}`, { method: 'POST',
    headers: { 'content-type': 'application/json', ...(papel ? { authorization: `Bearer ${await token(papel)}` } : {}) }, body: corpo });
  const rotaPlano = (sufixo: string) => `pacientes/${paciente}/planos-alimentares/${plano}/${sufixo}`;

  beforeAll(async () => {
    process.env.APP_AMBIENTE = 'producao'; process.env.JWT_SEGREDO = 'a'.repeat(48); process.env.JWT_REFRESH_SEGREDO = 'b'.repeat(48);
    delete process.env.JWT_EMISSOR; delete process.env.JWT_AUDIENCIA;
    const modulo = await Test.createTestingModule({ controllers: [ControladorPlanosAlimentares, ControladorPortalRestricoesPaciente], providers: [
      GuardaJwt, GuardaPapeis, GuardaPermissoes, GuardaFeatureFlag, GuardaChavesProibidasCorpo,
      { provide: JwtService, useValue: jwt }, { provide: ServicoSessoes, useValue: { estaAtiva: jest.fn(async () => true) } },
      { provide: ServicoFeatureFlags, useValue: flags }, { provide: ServicoAuditoria, useValue: { registrar: jest.fn() } },
      { provide: ServicoPlanosAlimentares, useValue: planos },
      { provide: ServicoPortalRestricoes, useValue: {} }, { provide: ServicoRegistroPendenciaRestricao, useValue: registro }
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
  beforeEach(() => { for (const f of [...Object.values(planos), registro.registrar]) f.mockClear(); logs.length = 0; });
  afterEach(() => { expect(inspect(logs, { depth: 10 })).not.toMatch(/CANARIO_/); });

  it('controle: o corpo válido passa e chega ao serviço', async () => {
    expect((await post(rotaPlano('rascunho/cenarios/aplicar'), 'Professional', JSON.stringify(aplicar))).status).toBe(201);
    expect((await post(rotaPlano('rascunho/cenarios'), 'Professional', JSON.stringify(comparar))).status).toBe(201);
    expect((await post(rotaPlano('publicacao'), 'Professional', '{}')).status).toBe(201);
    expect((await post(`portal/pacientes/${paciente}/restricoes/declarar`, 'Patient', JSON.stringify({ chaveCriacao: randomUUID(), conteudo }))).status).toBe(200);
    expect(planos.aplicarCenarioRascunho).toHaveBeenCalledTimes(1);
    expect(planos.compararCenariosRascunho).toHaveBeenCalledTimes(1);
    expect(planos.publicar).toHaveBeenCalledTimes(1);
    expect(registro.registrar).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['aplicar, __proto__ na raiz', 'rascunho/cenarios/aplicar', comChave(JSON.stringify(aplicar), '__proto__', 'raiz')],
    ['aplicar, __proto__ na operação', 'rascunho/cenarios/aplicar', comChave(JSON.stringify(aplicar), '__proto__', 'operacao')],
    ['aplicar, constructor na raiz', 'rascunho/cenarios/aplicar', comChave(JSON.stringify(aplicar), 'constructor', 'raiz')],
    ['aplicar, constructor na operação', 'rascunho/cenarios/aplicar', comChave(JSON.stringify(aplicar), 'constructor', 'operacao')],
    ['comparar, __proto__ na raiz', 'rascunho/cenarios', comChave(JSON.stringify(comparar), '__proto__', 'raiz')],
    ['comparar, prototype na raiz', 'rascunho/cenarios', comChave(JSON.stringify(comparar), 'prototype', 'raiz')],
    ['publicação, __proto__', 'publicacao', comChave('{}', '__proto__', 'raiz')]
  ])('%s: 400 fixo, sem chamar o serviço', async (_caso, sufixo, corpo) => {
    const r = await post(rotaPlano(sufixo), 'Professional', corpo);
    expect(r.status).toBe(400);
    expect(JSON.stringify(await r.json())).not.toMatch(/CANARIO_|__proto__|constructor|prototype/);
    for (const f of Object.values(planos)) expect(f).not.toHaveBeenCalled();
  });

  it('portal: __proto__ ou constructor dentro do conteúdo declarado dão 400 sem registrar', async () => {
    for (const chave of ['__proto__', 'constructor']) {
      const r = await post(`portal/pacientes/${paciente}/restricoes/declarar`, 'Patient',
        comChave(JSON.stringify({ chaveCriacao: randomUUID(), conteudo }), chave, 'conteudo'));
      expect(r.status).toBe(400);
      expect(JSON.stringify(await r.json())).not.toMatch(/CANARIO_/);
    }
    expect(registro.registrar).not.toHaveBeenCalled();
  });

  it('mídia fora do contrato JSON com corpo dá 400 antes do parser descartar chave (revisão Codex, achado 2)', async () => {
    const enviar = async (caminho: string, papel: PapelUsuario, tipo: string | undefined, corpo: string) => fetch(`${url}/${caminho}`, {
      method: 'POST', body: corpo,
      headers: { ...(tipo ? { 'content-type': tipo } : {}), authorization: `Bearer ${await token(papel)}` } });
    const casos: Array<[string, PapelUsuario, string | undefined, string]> = [
      // O parser urlencoded (qs) apaga __proto__ ao montar o objeto: sem esta regra, a guarda receberia o corpo já limpo.
      [rotaPlano('publicacao'), 'Professional', 'application/x-www-form-urlencoded', '__proto__[canario]=CANARIO_CHAVE'],
      [rotaPlano('publicacao'), 'Professional', 'application/x-www-form-urlencoded', 'rascunhoRevisaoEsperada=1'],
      [rotaPlano('rascunho/cenarios/aplicar'), 'Professional', 'text/plain', JSON.stringify(aplicar)],
      [rotaPlano('rascunho/cenarios'), 'Professional', 'multipart/form-data; boundary=x', '--x--'],
      [`portal/pacientes/${paciente}/restricoes/declarar`, 'Patient', 'application/x-www-form-urlencoded', 'constructor[prototype]=1']
    ];
    for (const [caminho, papel, tipo, corpo] of casos) {
      const r = await enviar(caminho, papel, tipo, corpo);
      expect([caminho, tipo, r.status]).toEqual([caminho, tipo, 400]);
      expect(await r.text()).not.toMatch(/CANARIO_CHAVE|__proto__|constructor|prototype/);
    }
    for (const f of [...Object.values(planos), registro.registrar]) expect(f).not.toHaveBeenCalled();
    // JSON com parâmetro de charset continua passando.
    expect((await enviar(rotaPlano('publicacao'), 'Professional', 'application/json; charset=utf-8', '{}')).status).toBe(201);
  });

  // Re-revisão Codex, achado 2: `fetch` preenche `text/plain` quando o corpo é string. Aqui o cliente é `node:http`, que
  // envia exatamente os cabeçalhos dados, e o servidor ecoa o que recebeu. Achado 1: a regra é uma política sobre o
  // enquadramento HTTP/1.1 entregue ao backend (Content-Length > 0 ou Transfer-Encoding), não uma cópia de `type-is`.
  const cru = (caminho: string, autorizacao: string, cabecalhos: Record<string, string>, corpo?: string) =>
    new Promise<{ status: number; texto: string }>((resolver, rejeitar) => {
      const r = requisicaoHttp(`${url}/${caminho}`, { method: 'POST', headers: { authorization: autorizacao, ...cabecalhos } }, res => {
        let texto = ''; res.setEncoding('utf8'); res.on('data', c => { texto += c; }); res.on('end', () => resolver({ status: res.statusCode ?? 0, texto }));
      });
      r.on('error', rejeitar);
      if (corpo !== undefined) r.write(corpo);
      r.end();
    });

  it('sem Content-Type de fato: corpo enquadrado dá 400; Content-Length 0 passa; chunked vazio dá 400 (política documentada)', async () => {
    const vistos: Array<string | undefined> = [];
    const servidor = app.getHttpServer() as import('node:http').Server;
    const espiar = (req: import('node:http').IncomingMessage) => { vistos.push(req.headers['content-type']); };
    servidor.prependListener('request', espiar);
    try {
      const bearer = `Bearer ${await token('Professional')}`;
      const comCorpo = await cru(rotaPlano('publicacao'), bearer, { 'content-length': '2' }, '{}');
      expect(comCorpo.status).toBe(400);
      expect(comCorpo.texto).not.toMatch(/CANARIO_|__proto__|constructor|prototype/);
      const protoSemTipo = '{"__proto__":{"canario":"CANARIO_CHAVE"}}';
      expect((await cru(rotaPlano('rascunho/cenarios/aplicar'), bearer, { 'content-length': String(Buffer.byteLength(protoSemTipo)) }, protoSemTipo)).status).toBe(400);
      expect((await cru(rotaPlano('publicacao'), bearer, { 'transfer-encoding': 'chunked' }, '')).status).toBe(400);
      for (const f of Object.values(planos)) expect(f).not.toHaveBeenCalled();
      // Vazio com Content-Length: 0 e sem mídia não declara corpo: a guarda deixa o DTO da rota decidir.
      expect((await cru(rotaPlano('publicacao'), bearer, { 'content-length': '0' })).status).toBe(201);
      expect(vistos).toEqual([undefined, undefined, undefined, undefined]);
    } finally {
      servidor.removeListener('request', espiar);
    }
  });

  it('mídia inválida não antecipa a negativa: papel e flag continuam dando 403 antes da guarda de corpo', async () => {
    const formulario = { 'content-type': 'application/x-www-form-urlencoded', 'content-length': '1' };
    expect((await cru(rotaPlano('publicacao'), `Bearer ${await token('Patient')}`, formulario, 'a')).status).toBe(403);
    expect((await cru(`portal/pacientes/${paciente}/restricoes/declarar`, `Bearer ${await token('Professional')}`, formulario, 'a')).status).toBe(403);
    flags.habilitada.mockImplementation(async () => false);
    try {
      expect((await cru(`portal/pacientes/${paciente}/restricoes/declarar`, `Bearer ${await token('Patient')}`, formulario, 'a')).status).toBe(403);
    } finally {
      flags.habilitada.mockImplementation(async () => true);
    }
    expect((await cru(rotaPlano('publicacao'), '', formulario, 'a')).status).toBe(401);
    for (const f of [...Object.values(planos), registro.registrar]) expect(f).not.toHaveBeenCalled();
  });

  it('autenticação e autorização continuam antes: sem token 401; papel errado 403', async () => {
    const corpo = comChave(JSON.stringify(aplicar), '__proto__', 'raiz');
    expect((await post(rotaPlano('rascunho/cenarios/aplicar'), undefined, corpo)).status).toBe(401);
    expect((await post(rotaPlano('rascunho/cenarios/aplicar'), 'Patient', corpo)).status).toBe(403);
    expect((await post(`portal/pacientes/${paciente}/restricoes/declarar`, 'Professional',
      comChave(JSON.stringify({ chaveCriacao: randomUUID(), conteudo }), '__proto__', 'conteudo'))).status).toBe(403);
    for (const f of [...Object.values(planos), registro.registrar]) expect(f).not.toHaveBeenCalled();
  });

  it('todas as superfícies FOOD06 com corpo têm a guarda como a última da lista', () => {
    const ultima = (alvo: object) => {
      const guardas = (Reflect.getMetadata(GUARDS_METADATA, alvo) ?? []) as unknown[];
      return guardas[guardas.length - 1];
    };
    for (const controlador of [ControladorRestricoesClinicas, ControladorRestricoesColaborador, ControladorPortalRestricoesPaciente,
      ControladorPortalRestricoes, ControladorConferenciaRestricoes, ControladorPendenciasCarteiraRestricoes,
      ControladorDelegacoesCarteira, ControladorRepresentantesPaciente]) {
      expect([controlador.name, ultima(controlador)]).toEqual([controlador.name, GuardaChavesProibidasCorpo]);
    }
    const proto = ControladorPlanosAlimentares.prototype as unknown as Record<string, object>;
    for (const metodo of ['compararCenariosRascunho', 'aplicarCenarioRascunho', 'publicar']) {
      expect([metodo, ultima(proto[metodo])]).toEqual([metodo, GuardaChavesProibidasCorpo]);
    }
  });
});
