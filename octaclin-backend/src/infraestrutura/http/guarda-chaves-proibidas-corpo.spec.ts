import 'reflect-metadata';
import { BadRequestException, type ExecutionContext } from '@nestjs/common';
import { GuardaChavesProibidasCorpo, midiaJson, temChaveProibida } from './guarda-chaves-proibidas-corpo';

/** R4-01 / R4-F06-02 (auditoria Codex 2026-12-08; decisão A do proprietário): recusar, não descartar. */
const contexto = (body: unknown) => ({ switchToHttp: () => ({ getRequest: () => ({ body }) }) }) as unknown as ExecutionContext;
const json = (texto: string) => JSON.parse(texto) as unknown;

describe('GuardaChavesProibidasCorpo', () => {
  const guarda = new GuardaChavesProibidasCorpo();
  it.each([
    ['__proto__ na raiz', '{"__proto__":{"canario":true},"a":1}'],
    ['constructor na raiz', '{"constructor":{"prototype":{}}}'],
    ['constructor primitivo', '{"constructor":"x"}'],
    ['prototype na raiz', '{"prototype":1}'],
    ['__proto__ aninhado', '{"alternativas":[{"operacoes":[{"__proto__":{"x":1}}]}]}'],
    ['constructor em item de lista', '{"operacoes":[{"tipo":"porcao"},{"constructor":{}}]}']
  ])('%s: 400 sem eco', (_caso, texto) => {
    expect(temChaveProibida(json(texto))).toBe(true);
    let erro: unknown;
    try { guarda.canActivate(contexto(json(texto))); } catch (e) { erro = e; }
    expect(erro).toBeInstanceOf(BadRequestException);
    expect(JSON.stringify((erro as BadRequestException).getResponse())).not.toMatch(/canario|__proto__|constructor|prototype/);
  });
  it.each([
    ['objeto comum', { a: 1, b: [{ c: 'constructor' }], d: { proto: 1 } }],
    ['corpo vazio', {}], ['sem corpo', undefined], ['nulo', null], ['texto', 'constructor'], ['lista', [1, { a: 2 }]]
  ])('%s: segue', (_caso, body) => {
    expect(guarda.canActivate(contexto(body))).toBe(true);
  });
  it('corpo profundo não estoura a pilha e é recusado (fora do contrato)', () => {
    let o: Record<string, unknown> = {};
    const raiz = o;
    for (let i = 0; i < 10_000; i++) { const n = {}; o.a = n; o = n; }
    expect(temChaveProibida(raiz)).toBe(true);
  });
  it('corpo raso e largo dentro do limite segue', () => {
    const corpo = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`k${i}`, { v: i }]));
    expect(temChaveProibida(corpo)).toBe(false);
  });
});

describe('GuardaChavesProibidasCorpo: mídia (revisão Codex, achado 2)', () => {
  const guarda = new GuardaChavesProibidasCorpo();
  const ctx = (headers: Record<string, string>, body: unknown = {}) =>
    ({ switchToHttp: () => ({ getRequest: () => ({ body, headers }) }) }) as unknown as ExecutionContext;
  it.each([
    ['urlencoded', { 'content-type': 'application/x-www-form-urlencoded', 'content-length': '5' }],
    ['texto', { 'content-type': 'text/plain', 'content-length': '2' }],
    ['sem tipo com corpo', { 'content-length': '2' }],
    ['json disfarçado', { 'content-type': 'application/jsonx', 'transfer-encoding': 'chunked' }]
  ])('%s: 400', (_c, headers) => { expect(() => guarda.canActivate(ctx(headers))).toThrow(BadRequestException); });
  it.each([
    ['json', { 'content-type': 'application/json', 'content-length': '2' }],
    ['json com charset', { 'content-type': 'Application/JSON; charset=utf-8', 'content-length': '2' }],
    ['sem corpo', { 'content-length': '0' }], ['sem cabeçalhos de corpo', {}]
  ])('%s: segue', (_c, headers) => { expect(guarda.canActivate(ctx(headers))).toBe(true); });
  it('midiaJson só aceita application/json', () => {
    expect([midiaJson('application/json'), midiaJson(undefined), midiaJson(['application/json']), midiaJson('application/ld+json')]).toEqual([true, false, false, false]);
  });
});
