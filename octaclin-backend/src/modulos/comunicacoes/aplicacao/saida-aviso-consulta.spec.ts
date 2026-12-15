import { SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO, ultimaSaidaDeOutroAvisoConsulta } from './saida-aviso-consulta';

/**
 * R4-703-09: a âncora é escolhida numa única consulta do PostgreSQL, com a data efetiva (tentativa externa ou, sem
 * ela, entrega) na precisão do banco, sem comparar topos em memória. A semântica (lote longo do aviso atual,
 * microssegundos, empates, legado, RLS e índice) é provada em PostgreSQL real em
 * `1720000001089-AvisoLogicoMensagensNotificacao.integracao.spec.ts`.
 */
describe('SQL da âncora (R4-703-06/09)', () => {
  const filtro = { tenantId: 'tenant-1', consultaId: 'consulta-1', canalId: 'canal-email', chaveAvisoLogico: 'chave-a' };
  const normalizar = (sql: string) => sql.replace(/\s+/g, ' ').trim().toLowerCase();

  it('ordena pela data efetiva no banco, exclui o aviso atual antes do limite e devolve só o topo', () => {
    const sql = normalizar(SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO);
    expect(sql).toContain('tenant_id = $1 and aviso_consulta_id = $2 and canal_id = $3');
    expect(sql).toContain('chave_aviso_logico is distinct from $4');
    expect(sql).toContain("(status = 'enviado' or tentativa_externa_em is not null)");
    expect(sql).toContain('order by coalesce(tentativa_externa_em, enviado_em) desc nulls last, criado_em desc, id desc');
    expect(sql).toMatch(/limit 1$/);
  });

  it('roda uma consulta com os parâmetros na ordem do SQL e devolve o id do topo', async () => {
    const repo = { query: jest.fn(async () => [{ id: 'b1' }]) };
    await expect(ultimaSaidaDeOutroAvisoConsulta(repo as never, filtro)).resolves.toBe('b1');
    expect(repo.query).toHaveBeenCalledTimes(1);
    expect(repo.query).toHaveBeenCalledWith(SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO, ['tenant-1', 'consulta-1', 'canal-email', 'chave-a']);
  });

  it('sem saída de outro aviso não há âncora', async () => {
    const repo = { query: jest.fn(async () => []) };
    await expect(ultimaSaidaDeOutroAvisoConsulta(repo as never, filtro)).resolves.toBeUndefined();
  });
});
