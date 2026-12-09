import { ConflictException, ForbiddenException } from '@nestjs/common';
import { inspect } from 'node:util';
import {
  ConferenciaRestricoesPublicacao, exigirConferenciaNaPublicacao, resumirConferencia, type ConferenciaRestricoes
} from './conferencia-restricoes-publicacao';
import { lerRestricoesVerificadas, type RestricaoVerificada } from './servico-leitura-restricao';
import { autorizarPendenciaRestricao } from './autorizacao-pendencia-restricao';
import { exigirReadCommitted } from './integridade-avaliacao-restricoes';
import { registrarAuditoriaNaTransacao } from '../../../infraestrutura/auditoria/servico-auditoria';

// FOOD06 P4-2a: conferência das restrições ao publicar o plano. Dados sintéticos.
jest.mock('./servico-leitura-restricao', () => ({ lerRestricoesVerificadas: jest.fn() }));
jest.mock('./autorizacao-pendencia-restricao', () => ({ autorizarPendenciaRestricao: jest.fn(async () => 'profissional') }));
jest.mock('./integridade-avaliacao-restricoes', () => ({ exigirReadCommitted: jest.fn(async () => undefined) }));
jest.mock('../../../infraestrutura/auditoria/servico-auditoria', () => ({ registrarAuditoriaNaTransacao: jest.fn(async () => undefined) }));

const eu = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const outra = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const tenant = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const paciente = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const profissional = { tenantId: tenant, usuarioId: eu, papel: 'Professional' } as const;
let n = 0;
function r(extra: Partial<RestricaoVerificada> & { conteudo?: Record<string, unknown> } = {}): RestricaoVerificada {
  n += 1;
  return {
    id: `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, '0')}`, revisao: 1, origem: 'profissional', estado: 'ativa', confirmacao: 'confirmada',
    criadoEm: new Date('2026-11-18T10:00:00Z'), autorUsuarioId: eu,
    conteudo: { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Amendoim',
      gravidade: 'grave', observacao: 'OBSERVACAO_CANARIO' },
    ...extra
  } as RestricaoVerificada;
}

describe('resumirConferencia', () => {
  it('exige conferência quando há restrição clínica confirmada, ativa ou em reavaliação; projeção mínima sem observação', () => {
    const c = resumirConferencia([r(), r({ estado: 'em_reavaliacao', conteudo: { schemaVersao: 1, natureza: 'clinica',
      subtipoClinico: 'intolerancia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Lactose', gravidade: 'leve' } as never })], eu, true);
    expect(c.exigeConferencia).toBe(true);
    expect(c.registrosNaoVisiveis).toBe(false);
    expect(c.clinicas).toHaveLength(2);
    expect(Object.keys(c.clinicas[0]).sort()).toEqual(['alvoDeclarado', 'estado', 'gravidade', 'id', 'subtipoClinico']);
    expect(inspect(c)).not.toMatch(/OBSERVACAO_CANARIO|autorUsuarioId|bbbbbbbb/);
    expect(c.impressao).toMatch(/^[0-9a-f]{64}$/);
  });

  it('pendentes, rejeitadas, inativas e preferências não exigem conferência; pendentes só contam', () => {
    const c = resumirConferencia([r({ confirmacao: 'pendente' }), r({ confirmacao: 'rejeitada' }), r({ estado: 'inativa' }),
      r({ conteudo: { schemaVersao: 1, natureza: 'preferencia', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Coentro' } as never })], eu, true);
    expect(c.exigeConferencia).toBe(false);
    expect(c.clinicas).toEqual([]);
    expect(c.paraConferir).toBe(1);
  });

  it('escolhas confirmadas aparecem como informação, sem exigir conferência, e entram na impressão', () => {
    const escolha = r({ conteudo: { schemaVersao: 1, natureza: 'escolha', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Carne vermelha' } as never });
    const c = resumirConferencia([escolha], eu, true);
    expect(c.exigeConferencia).toBe(false);
    expect(c.escolhas).toEqual([{ id: escolha.id, estado: 'ativa', alvoDeclarado: 'Carne vermelha' }]);
    expect(c.impressao).not.toBe(resumirConferencia([], eu, true).impressao);
  });

  it('"não sabe" do paciente não mostra gravidade nem subtipo', () => {
    const c = resumirConferencia([r({ conteudo: { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'outra_restricao_clinica',
      alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Camarão', classificacaoPeloPaciente: 'nao_sabe', gravidade: 'nao_informada' } as never })], eu, true);
    expect(c.clinicas[0]).toEqual({ id: expect.any(String), estado: 'ativa', alvoDeclarado: 'Camarão', classificacaoPeloPaciente: 'nao_sabe' });
  });

  it('sem a concessão, restrição clínica de outro autor marca registros não visíveis e não aparece na lista (Q6, NUX-A1)', () => {
    const minha = r({ autorUsuarioId: eu });
    const alheia = r({ autorUsuarioId: outra, conteudo: { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar',
      alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'ALVO_ALHEIO_CANARIO', gravidade: 'grave' } as never });
    const pendenteAlheia = r({ autorUsuarioId: outra, confirmacao: 'pendente' });
    const c = resumirConferencia([minha, alheia, pendenteAlheia], eu, false);
    expect(c.registrosNaoVisiveis).toBe(true);
    expect(c.clinicas.map(i => i.id)).toEqual([minha.id]);
    expect(c.paraConferir).toBe(0);
    expect(inspect(c)).not.toMatch(/ALVO_ALHEIO_CANARIO/);
  });

  it('sem a concessão, só pendência ou escolha de outro autor não bloqueia', () => {
    const c = resumirConferencia([r({ autorUsuarioId: outra, confirmacao: 'pendente' }),
      r({ autorUsuarioId: outra, conteudo: { schemaVersao: 1, natureza: 'escolha', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Porco' } as never })], eu, false);
    expect(c.registrosNaoVisiveis).toBe(false);
    expect(c.escolhas).toEqual([]);
  });

  it('impressão muda com revisão, estado ou restrição nova, e não muda com a ordem, a observação ou uma pendência nova', () => {
    const a = r(); const b = r({ autorUsuarioId: outra });
    const base = resumirConferencia([a, b], eu, true).impressao;
    expect(resumirConferencia([b, a], eu, true).impressao).toBe(base);
    expect(resumirConferencia([{ ...a, conteudo: { ...a.conteudo, observacao: 'outra' } }, b], eu, true).impressao).toBe(base);
    expect(resumirConferencia([a, b, r({ confirmacao: 'pendente' })], eu, true).impressao).toBe(base);
    expect(resumirConferencia([{ ...a, revisao: 2 }, b], eu, true).impressao).not.toBe(base);
    expect(resumirConferencia([{ ...a, estado: 'em_reavaliacao' }, b], eu, true).impressao).not.toBe(base);
    expect(resumirConferencia([a, b, r()], eu, true).impressao).not.toBe(base);
    expect(resumirConferencia([a], eu, true).impressao).not.toBe(base);
  });

  it('com a concessão, a impressão cobre todas; sem a concessão, só o que o usuário vê (R4 MÉDIA 1: não revela escolha alheia)', () => {
    const a = r(); const alheia = r({ autorUsuarioId: outra });
    expect(resumirConferencia([a, alheia], eu, true).impressao).not.toBe(resumirConferencia([a], eu, true).impressao);
    const escolhaAlheia = r({ autorUsuarioId: outra, conteudo: { schemaVersao: 1, natureza: 'escolha', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Carne' } as never });
    expect(resumirConferencia([a, escolhaAlheia], eu, false).impressao).toBe(resumirConferencia([a], eu, false).impressao);
    const alterada = { ...escolhaAlheia, revisao: 2 };
    expect(resumirConferencia([a, alterada], eu, false).impressao).toBe(resumirConferencia([a], eu, false).impressao);
    // clínica alheia continua bloqueando por registrosNaoVisiveis, sem entrar na impressão
    expect(resumirConferencia([a, alheia], eu, false).registrosNaoVisiveis).toBe(true);
    expect(resumirConferencia([a, alheia], eu, false).impressao).toBe(resumirConferencia([a], eu, false).impressao);
  });

  it('graves primeiro, depois a ordem de registro', () => {
    const leve = r({ conteudo: { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'intolerancia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Leite', gravidade: 'leve' } as never });
    const grave = r();
    expect(resumirConferencia([leve, grave], eu, true).clinicas.map(i => i.id)).toEqual([grave.id, leve.id]);
  });
});

describe('exigirConferenciaNaPublicacao', () => {
  const com = (extra: Partial<ConferenciaRestricoes> = {}): ConferenciaRestricoes =>
    ({ escopo: 'completo', exigeConferencia: true, registrosNaoVisiveis: false, clinicas: [], escolhas: [], paraConferir: 0, impressao: 'a'.repeat(64), ...extra });

  it('aceita a impressão igual à atual', () => {
    expect(exigirConferenciaNaPublicacao(com(), 'a'.repeat(64))).toBe('conferida');
  });
  it('recusa sem a marcação ou com impressão antiga', () => {
    expect(() => exigirConferenciaNaPublicacao(com(), undefined)).toThrow(ConflictException);
    expect(() => exigirConferenciaNaPublicacao(com(), 'b'.repeat(64))).toThrow(ConflictException);
  });
  it('sem restrição clínica, publica sem marcação; com marcação antiga (alguma foi inativada), recusa', () => {
    expect(exigirConferenciaNaPublicacao(com({ exigeConferencia: false }), undefined)).toBe('sem_restricoes_clinicas');
    expect(() => exigirConferenciaNaPublicacao(com({ exigeConferencia: false }), 'b'.repeat(64))).toThrow(ConflictException);
  });
  it('registros não visíveis bloqueiam mesmo com a impressão certa', () => {
    expect(() => exigirConferenciaNaPublicacao(com({ registrosNaoVisiveis: true, escopo: 'autoria' }), 'a'.repeat(64))).toThrow(ConflictException);
  });
});

describe('ConferenciaRestricoesPublicacao', () => {
  const g = { queryRunner: { isTransactionActive: true } };
  function preparar(habilitada = true) {
    const flags = { habilitada: jest.fn(async () => habilitada) };
    const concessoes = { exigir: jest.fn(async () => undefined) };
    const executor = { executar: jest.fn(async (_t: string, fn: (x: unknown) => unknown) => fn(g)) };
    const servico = new ConferenciaRestricoesPublicacao(flags as never, concessoes as never, {} as never, executor as never);
    return { flags, concessoes, servico, executor };
  }
  beforeEach(() => { jest.clearAllMocks(); (lerRestricoesVerificadas as jest.Mock).mockReset().mockResolvedValue([r()]); });

  it('lê a flag do tenant', async () => {
    const c = preparar(false);
    await expect(c.servico.ligada(tenant)).resolves.toBe(false);
    expect(c.flags.habilitada).toHaveBeenCalledWith(tenant, 'restricoes.clinicas');
  });

  it('com a concessão, lê todas as restrições na transação recebida', async () => {
    const c = preparar();
    const conf = await c.servico.ler(g as never, profissional as never, paciente);
    expect(c.concessoes.exigir).toHaveBeenCalledWith(tenant, eu, 'restricoes.confirmar', g);
    expect(lerRestricoesVerificadas).toHaveBeenCalledWith(g, {}, tenant, paciente);
    expect(conf.escopo).toBe('completo');
  });

  it('sem a concessão, escopo autoria; erro de banco na concessão não vira autoria', async () => {
    const c = preparar();
    c.concessoes.exigir.mockRejectedValueOnce(new ForbiddenException());
    expect((await c.servico.ler(g as never, profissional as never, paciente)).escopo).toBe('autoria');
    c.concessoes.exigir.mockRejectedValueOnce(new Error('lock timeout sintético'));
    await expect(c.servico.ler(g as never, profissional as never, paciente)).rejects.toThrow('lock timeout sintético');
  });

  it('só Professional', async () => {
    const c = preparar();
    await expect(c.servico.ler(g as never, { ...profissional, papel: 'Collaborator' } as never, paciente)).rejects.toBeInstanceOf(ForbiddenException);
    expect(lerRestricoesVerificadas).not.toHaveBeenCalled();
  });

  it('exigir recusa sem a impressão e aceita a atual', async () => {
    const c = preparar();
    const escopo = await c.servico.resolverEscopo(g as never, tenant, profissional as never);
    await expect(c.servico.exigir(g as never, escopo, paciente, undefined)).rejects.toBeInstanceOf(ConflictException);
    const { impressao } = await c.servico.ler(g as never, profissional as never, paciente);
    await expect(c.servico.exigir(g as never, escopo, paciente, impressao)).resolves.toBe('conferida');
  });

  it('resolverEscopo: exige read committed, normaliza caixa e recusa tenant divergente do usuário (R4 BAIXA 3 e 4)', async () => {
    const c = preparar();
    const escopo = await c.servico.resolverEscopo(g as never, tenant.toUpperCase(), { ...profissional, tenantId: tenant.toUpperCase(), usuarioId: eu.toUpperCase() } as never);
    expect(exigirReadCommitted).toHaveBeenCalledWith(g);
    expect(escopo).toEqual({ tenantId: tenant, usuarioId: eu, completo: true });
    expect(c.concessoes.exigir).toHaveBeenCalledWith(tenant, eu, 'restricoes.confirmar', g);
    (lerRestricoesVerificadas as jest.Mock).mockResolvedValueOnce([r({ autorUsuarioId: eu })]);
    c.concessoes.exigir.mockRejectedValueOnce(new ForbiddenException());
    const autoria = await c.servico.resolverEscopo(g as never, tenant, { ...profissional, usuarioId: eu.toUpperCase() } as never);
    expect((await c.servico.lerResumo(g as never, autoria, paciente.toUpperCase())).registrosNaoVisiveis).toBe(false);
    expect(lerRestricoesVerificadas).toHaveBeenLastCalledWith(g, {}, tenant, paciente);
    c.concessoes.exigir.mockClear();
    await expect(c.servico.resolverEscopo(g as never, outra, profissional as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(c.concessoes.exigir).not.toHaveBeenCalled();
  });

  it('exigir: falha de integridade ou limite em linha que o usuário pode não ver vira mensagem genérica (R4 BAIXA 6)', async () => {
    const c = preparar();
    const escopo = { tenantId: tenant, usuarioId: eu, completo: false };
    (lerRestricoesVerificadas as jest.Mock).mockRejectedValueOnce(new ConflictException('Limite de registros atingido.'));
    await expect(c.servico.exigir(g as never, escopo, paciente, undefined)).rejects.toThrow('Operação indisponível ou concorrente.');
    (lerRestricoesVerificadas as jest.Mock).mockRejectedValueOnce(new Error('falha de banco sintética'));
    await expect(c.servico.exigir(g as never, escopo, paciente, undefined)).rejects.toThrow('falha de banco sintética');
  });

  it('consultar: valida entrada, prova carteira de profissional na transação, audita sem conteúdo e devolve o resumo', async () => {
    const c = preparar();
    const conf = await c.servico.consultar({ ...profissional, tenantId: tenant.toUpperCase() } as never, paciente.toUpperCase());
    expect(c.executor.executar).toHaveBeenCalledWith(tenant, expect.any(Function));
    expect(exigirReadCommitted).toHaveBeenCalledWith(g);
    expect(autorizarPendenciaRestricao).toHaveBeenCalledWith(g, expect.objectContaining({ tenantId: tenant }), paciente, 'leitura');
    expect(lerRestricoesVerificadas).toHaveBeenCalledWith(g, {}, tenant, paciente);
    expect(registrarAuditoriaNaTransacao).toHaveBeenCalledWith(g, expect.objectContaining({ acao: 'restricoes.conferencia_consultar',
      recursoTipo: 'paciente', recursoId: paciente, metadados: {} }));
    expect(conf.exigeConferencia).toBe(true);
  });

  it('consultar: entrada inválida 400 antes de abrir transação; colaborador ou paciente 403 antes de ler', async () => {
    const c = preparar();
    await expect(c.servico.consultar(profissional as never, 'x')).rejects.toMatchObject({ status: 400 });
    expect(c.executor.executar).not.toHaveBeenCalled();
    (autorizarPendenciaRestricao as jest.Mock).mockResolvedValueOnce('colaborador');
    await expect(c.servico.consultar(profissional as never, paciente)).rejects.toMatchObject({ status: 403 });
    expect(lerRestricoesVerificadas).not.toHaveBeenCalled();
    expect(registrarAuditoriaNaTransacao).not.toHaveBeenCalled();
  });

  it('consultar: paciente de outra carteira ou de outro tenant (autorização nega) responde 403 genérico, sem ler nem auditar', async () => {
    const c = preparar();
    (autorizarPendenciaRestricao as jest.Mock).mockRejectedValueOnce(new ForbiddenException('Operação não autorizada.'));
    await expect(c.servico.consultar(profissional as never, paciente)).rejects.toMatchObject({ status: 403 });
    expect(c.concessoes.exigir).not.toHaveBeenCalled();
    expect(lerRestricoesVerificadas).not.toHaveBeenCalled();
    expect(registrarAuditoriaNaTransacao).not.toHaveBeenCalled();
  });
});

