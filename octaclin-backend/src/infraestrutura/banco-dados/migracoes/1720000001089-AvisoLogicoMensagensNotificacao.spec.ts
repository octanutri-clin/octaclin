import { criarOpcoesTypeOrm } from '../opcoes-typeorm';
import { ControleAgendamentosQuestionario1720000001088 } from './1720000001088-ControleAgendamentosQuestionario';
import { AvisoLogicoMensagensNotificacao1720000001089 } from './1720000001089-AvisoLogicoMensagensNotificacao';

describe('1089 registro aditivo', () => {
  it('registra uma vez após 1088 sem exigir que seja a última migration', () => {
    const ms = criarOpcoesTypeOrm().migrations as unknown[];
    expect(ms.filter(m => m === AvisoLogicoMensagensNotificacao1720000001089)).toHaveLength(1);
    expect(ms.indexOf(AvisoLogicoMensagensNotificacao1720000001089)).toBe(ms.indexOf(ControleAgendamentosQuestionario1720000001088) + 1);
  });

  it('up é aditivo (colunas anuláveis/default e índice parcial) e down recusa apagar identidades gravadas', async () => {
    const consultas: string[] = [];
    const q = {
      isTransactionActive: true,
      query: jest.fn(async (sql: string) => {
        consultas.push(sql);
        if (sql.startsWith('show transaction_isolation')) return [{ transaction_isolation: 'read committed' }];
        if (sql.includes('select exists')) return [{ existe: true }];
        return [];
      })
    };
    const migracao = new AvisoLogicoMensagensNotificacao1720000001089();
    await migracao.up(q as never);
    const up = consultas.join('\n');
    expect(up).toMatch(/add column aviso_consulta_id uuid,/);
    expect(up).toMatch(/add column chave_aviso_logico varchar\(64\),/);
    expect(up).toMatch(/add column reenvio_explicito boolean not null default false/);
    expect(up).toMatch(/create index ix_mensagens_notificacao_aviso_consulta[\s\S]*\(tenant_id, aviso_consulta_id, canal_id, criado_em desc\)[\s\S]*where aviso_consulta_id is not null/);
    expect(up).not.toMatch(/add column (aviso_consulta_id|chave_aviso_logico) [^,]*not null/);

    consultas.length = 0;
    await expect(migracao.down(q as never)).rejects.toThrow(/Rollback recusado/);
    expect(consultas.join('\n')).not.toMatch(/drop column/);
  });
});
