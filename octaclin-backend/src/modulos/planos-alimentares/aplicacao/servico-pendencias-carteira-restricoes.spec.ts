import { BadRequestException, ForbiddenException, InternalServerErrorException } from '@nestjs/common';
import { inspect } from 'node:util';
import { IsNull } from 'typeorm';
import { ServicoPendenciasCarteiraRestricoes } from './servico-pendencias-carteira-restricoes';
import { registrarAuditoriaNaTransacao } from '../../../infraestrutura/auditoria/servico-auditoria';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';

// FOOD06 P3-9 (NUX-26 / NUX-C1): pendências da carteira do profissional. Dados sintéticos.
jest.mock('./integridade-avaliacao-restricoes', () => ({ exigirReadCommitted: jest.fn(async () => undefined) }));
jest.mock('../../../infraestrutura/auditoria/servico-auditoria', () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => undefined) }));

const profissional = { tenantId: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA', usuarioId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', papel: 'Professional' } as const;
const tenant = profissional.tenantId.toLowerCase();
const profissionalId = '99999999-9999-4999-8999-999999999999';
const paciente = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`;
const linhaSql = (n: number, extra: Record<string, unknown> = {}) => ({ id: paciente(n), nome_criptografado: Buffer.from(`Paciente ${n}`),
  informacoes: 1, pedidos: 1, mais_antiga_em: new Date(`2026-11-${String(10 + n).padStart(2, '0')}T10:00:00Z`), ...extra });

function preparar(linhas: unknown[] = [linhaSql(1)], opcoes: { transacao?: boolean; profissional?: unknown } = {}) {
  const profissionais = { findOne: jest.fn(async () => opcoes.profissional === undefined ? { id: profissionalId } : opcoes.profissional) };
  const g = {
    queryRunner: { isTransactionActive: opcoes.transacao ?? true },
    query: jest.fn(async () => linhas),
    getRepository: jest.fn((e: unknown) => { if (e === ProfissionalOrm) return profissionais; throw new Error('Repositório inesperado'); })
  };
  const executor = { executar: jest.fn(async (_t: string, fn: (g: unknown) => unknown) => fn(g)) };
  const concessoes = { exigir: jest.fn(async () => undefined) };
  const cripto = { descriptografar: jest.fn((b: Buffer) => b.toString()) };
  const servico = new ServicoPendenciasCarteiraRestricoes(executor as never, cripto as never, concessoes as never);
  return { g, executor, concessoes, cripto, profissionais, servico };
}
beforeEach(() => jest.clearAllMocks());

describe('pendências da carteira (P3-9)', () => {
  it('lista nome, informações, pedidos e data da mais antiga, na ordem do banco, com uma auditoria sem conteúdo', async () => {
    const c = preparar([linhaSql(1), linhaSql(2, { informacoes: 0, pedidos: 1 })]);
    const r = await c.servico.listar(profissional as never);
    expect(r).toEqual({ pacientes: [
      { pacienteId: paciente(1), nome: 'Paciente 1', informacoes: 1, pedidos: 1, maisAntigaEm: '2026-11-11T10:00:00.000Z' },
      { pacienteId: paciente(2), nome: 'Paciente 2', informacoes: 0, pedidos: 1, maisAntigaEm: '2026-11-12T10:00:00.000Z' }
    ], maisPacientes: false });
    expect(c.executor.executar).toHaveBeenCalledWith(tenant, expect.any(Function));
    expect(c.concessoes.exigir).toHaveBeenCalledWith(tenant, profissional.usuarioId, 'restricoes.confirmar', c.g);
    expect(c.profissionais.findOne).toHaveBeenCalledWith({ where: { usuarioId: profissional.usuarioId, tenantId: tenant, arquivadoEm: IsNull() },
      lock: { mode: 'pessimistic_read' } });
    expect(registrarAuditoriaNaTransacao).toHaveBeenCalledTimes(1);
    expect(registrarAuditoriaNaTransacao).toHaveBeenCalledWith(c.g, { tenantId: tenant, usuarioId: profissional.usuarioId,
      acao: 'restricoes.pendencias_carteira_listar', recursoTipo: 'profissional', recursoId: profissionalId, metadados: {} });
    expect(inspect(r)).not.toMatch(/nome_criptografado|tenant/);
  });

  it('a consulta filtra tenant, carteira, não arquivados, só declarações do portal pendentes e pedidos abertos; parâmetros, nunca interpolação', async () => {
    const c = preparar([]);
    expect(await c.servico.listar(profissional as never)).toEqual({ pacientes: [], maisPacientes: false });
    const [sql, parametros] = (c.g.query.mock.calls as unknown as Array<[string, unknown[]]>)[0];
    expect(parametros).toEqual([tenant, profissionalId, 51]);
    const normalizado = sql.replace(/\s+/g, ' ');
    expect(normalizado).toContain("origem = 'declaracao_paciente' and confirmacao = 'pendente' and estado <> 'inativa'");
    expect(normalizado).toContain("estado in ('criada', 'em_analise')");
    // NUX-A3 (P3-10): informações e pedidos contados à parte, no mesmo SQL.
    expect(normalizado).toContain("count(*) filter (where x.tipo = 'informacao')::int as informacoes");
    expect(normalizado).toContain("count(*) filter (where x.tipo = 'pedido')::int as pedidos");
    expect(normalizado).toContain("p.tenant_id = $1 and p.profissional_responsavel_id = $2 and p.arquivado_em is null and p.status_ciclo_vida <> 'DELETED'");
    expect(normalizado).toMatch(/order by mais_antiga_em asc, p\.id asc limit \$3/);
    expect(sql).not.toContain(tenant); expect(sql).not.toContain(profissionalId);
  });

  it('corta em 50 pacientes e avisa que há mais', async () => {
    const c = preparar(Array.from({ length: 51 }, (_, i) => linhaSql(i + 1, { mais_antiga_em: new Date('2026-11-01T00:00:00Z') })));
    const r = await c.servico.listar(profissional as never);
    expect(r.pacientes).toHaveLength(50); expect(r.maisPacientes).toBe(true);
    expect(r.pacientes[49].pacienteId).toBe(paciente(50));
  });

  it('só Professional; entrada inválida é 400 sem abrir transação', async () => {
    for (const papel of ['Collaborator', 'Patient', 'Client', 'SuperAdmin']) {
      const c = preparar();
      await expect(c.servico.listar({ ...profissional, papel } as never)).rejects.toBeInstanceOf(ForbiddenException);
      expect(c.executor.executar).not.toHaveBeenCalled();
    }
    for (const usuario of [null, { ...profissional, tenantId: 'x' }, { ...profissional, usuarioId: 'CANARIO' }]) {
      const c = preparar();
      await expect(c.servico.listar(usuario as never)).rejects.toBeInstanceOf(BadRequestException);
      expect(c.executor.executar).not.toHaveBeenCalled();
    }
  });

  it('sem a concessão, sem transação ativa ou sem cadastro de profissional ativo: 403 sem consultar pendências', async () => {
    const semConcessao = preparar();
    semConcessao.concessoes.exigir.mockRejectedValueOnce(new ForbiddenException('detalhe'));
    await expect(semConcessao.servico.listar(profissional as never)).rejects.toThrow(new ForbiddenException('Operação não autorizada.'));
    expect(semConcessao.g.query).not.toHaveBeenCalled();
    const semTransacao = preparar([linhaSql(1)], { transacao: false });
    await expect(semTransacao.servico.listar(profissional as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(semTransacao.concessoes.exigir).not.toHaveBeenCalled(); expect(semTransacao.g.query).not.toHaveBeenCalled();
    const semCadastro = preparar([linhaSql(1)], { profissional: null });
    await expect(semCadastro.servico.listar(profissional as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(semCadastro.g.query).not.toHaveBeenCalled();
    expect(registrarAuditoriaNaTransacao).not.toHaveBeenCalled();
  });

  it('linha malformada ou nome ilegível falham fechado (500 genérico), sem lista parcial nem auditoria', async () => {
    for (const ruim of [linhaSql(1, { id: 'CANARIO_ID' }), linhaSql(1, { informacoes: 0, pedidos: 0 }), linhaSql(1, { informacoes: '1' }), linhaSql(1, { pedidos: -1 }),
      linhaSql(1, { pedidos: 1.5 }),
      linhaSql(1, { mais_antiga_em: 'ontem' }), linhaSql(1, { nome_criptografado: null })]) {
      const c = preparar([linhaSql(2), ruim]);
      const erro = await c.servico.listar(profissional as never).catch(e => e);
      expect(erro).toBeInstanceOf(InternalServerErrorException); expect(inspect(erro)).not.toMatch(/CANARIO|Paciente/);
    }
    const c = preparar([linhaSql(1)]);
    c.cripto.descriptografar.mockImplementationOnce(() => { throw new Error('CANARIO_CHAVE'); });
    const erro = await c.servico.listar(profissional as never).catch(e => e);
    expect(erro).toBeInstanceOf(InternalServerErrorException); expect(inspect(erro)).not.toMatch(/CANARIO/);
    expect(registrarAuditoriaNaTransacao).not.toHaveBeenCalled();
  });

  it('erro do banco não vaza: vira 500 genérico; lock ocupado vira 409', async () => {
    const c = preparar();
    c.g.query.mockRejectedValueOnce(Object.assign(new Error('CANARIO_SQL select'), { code: '42P01', parameters: ['CANARIO_PARAM'] }));
    const erro = await c.servico.listar(profissional as never).catch(e => e);
    expect(erro).toBeInstanceOf(InternalServerErrorException); expect(inspect(erro)).not.toMatch(/CANARIO/);
    const lock = preparar();
    lock.profissionais.findOne.mockRejectedValueOnce(Object.assign(new Error('lock'), { code: '55P03' }));
    expect((await lock.servico.listar(profissional as never).catch(e => e)).getStatus()).toBe(409);
  });
});
