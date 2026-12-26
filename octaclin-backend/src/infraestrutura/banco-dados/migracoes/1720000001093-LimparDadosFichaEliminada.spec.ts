import { criarOpcoesTypeOrm } from '../opcoes-typeorm';
import { MotivoRevogacaoAcessoAlterado1720000001091 } from './1720000001091-MotivoRevogacaoAcessoAlterado';
import { LimparDadosFichaEliminada1720000001093 } from './1720000001093-LimparDadosFichaEliminada';

describe('1093 limpeza da ficha eliminada', () => {
  const executar = async (sentido: 'up' | 'down') => {
    const query = jest.fn(async (_sql: string) => undefined);
    await new LimparDadosFichaEliminada1720000001093()[sentido]({ query } as never);
    return query.mock.calls.map(([sql]) => sql).join('\n');
  };

  it('registra uma única vez, depois da 1091', () => {
    const migracoes = criarOpcoesTypeOrm().migrations as unknown[];
    expect(migracoes.filter((m) => m === LimparDadosFichaEliminada1720000001093)).toHaveLength(1);
    expect(migracoes.indexOf(LimparDadosFichaEliminada1720000001093))
      .toBeGreaterThan(migracoes.indexOf(MotivoRevogacaoAcessoAlterado1720000001091));
  });

  it('só troca as duas funções, sem tocar em dado, tabela, RLS ou permissão', async () => {
    for (const sentido of ['up', 'down'] as const) {
      const sql = await executar(sentido);
      expect(sql.match(/create or replace function \w+/g)).toEqual([
        'create or replace function rejeitar_mutacao_prioridades_acompanhamento_historico',
        'create or replace function proteger_snapshot_conquista317'
      ]);
      expect(sql).not.toMatch(/\b(alter|drop|grant|revoke|truncate|security definer)\b|delete\s+from|insert\s+into|\bupdate\s+\w+\s+set/i);
    }
  });

  it('a exceção exige DELETE e ficha DELETED do mesmo tenant; o rollback a remove', async () => {
    const up = await executar('up');
    expect(up.match(/p\.tenant_id = old\.tenant_id and p\.id = old\.paciente_id and p\.status_ciclo_vida = 'DELETED'/g)).toHaveLength(2);
    expect(up.match(/if tg_op = 'DELETE' then/g)).toHaveLength(2);
    expect(await executar('down')).not.toContain('status_ciclo_vida');
  });
});
