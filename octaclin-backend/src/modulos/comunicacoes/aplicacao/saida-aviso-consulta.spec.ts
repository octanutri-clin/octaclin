import { ultimaSaidaDeOutroAvisoConsulta } from './saida-aviso-consulta';

/**
 * R4-703-04: âncora da ocorrência do primeiro aviso. É a última saída (entrega ou tentativa externa), no canal, de
 * um aviso lógico diferente do atual. Dados sintéticos.
 */
describe('ultimaSaidaDeOutroAvisoConsulta (R4-703-04)', () => {
  const t = (minuto: number) => new Date(Date.UTC(2026, 6, 20, 12, minuto));
  const saida = (id: string, chave: string | null, minuto: number, extra: Record<string, unknown> = {}) => ({
    id, chaveAvisoLogico: chave, status: 'enviado', enviadoEm: t(minuto), tentativaExternaEm: null, criadoEm: t(minuto), ...extra
  });
  const repositorio = (linhas: unknown[]) => ({ find: jest.fn(async () => linhas) });
  const filtro = { tenantId: 'tenant-1', consultaId: 'consulta-1', canalId: 'canal-email' };

  it('sem nenhuma saída não há âncora', async () => {
    const repo = repositorio([]);
    await expect(ultimaSaidaDeOutroAvisoConsulta(repo as never, { ...filtro, chaveAvisoLogico: 'chave-a' })).resolves.toBeUndefined();
  });

  it('A já entregue e nada depois: o mesmo A não tem âncora (a ocorrência é a mesma)', async () => {
    const repo = repositorio([saida('a1', 'chave-a', 1)]);
    await expect(ultimaSaidaDeOutroAvisoConsulta(repo as never, { ...filtro, chaveAvisoLogico: 'chave-a' })).resolves.toBeUndefined();
  });

  it('A → B → A: a volta a A ancora em B; e continua ancorada em B depois que o novo A sai', async () => {
    const antes = repositorio([saida('b1', 'chave-b', 2), saida('a1', 'chave-a', 1)]);
    await expect(ultimaSaidaDeOutroAvisoConsulta(antes as never, { ...filtro, chaveAvisoLogico: 'chave-a' })).resolves.toBe('b1');
    const depois = repositorio([saida('a2', 'chave-a', 3), saida('b1', 'chave-b', 2), saida('a1', 'chave-a', 1)]);
    await expect(ultimaSaidaDeOutroAvisoConsulta(depois as never, { ...filtro, chaveAvisoLogico: 'chave-a' })).resolves.toBe('b1');
    // Para B, a âncora é o A anterior a ele.
    await expect(ultimaSaidaDeOutroAvisoConsulta(antes as never, { ...filtro, chaveAvisoLogico: 'chave-b' })).resolves.toBe('a1');
  });

  it('a ordem é a da saída efetiva (tentativa externa e, sem ela, entrega), não a da criação', async () => {
    const repo = repositorio([
      // Criado depois, mas saiu antes.
      saida('b1', 'chave-b', 9, { enviadoEm: t(2) }),
      saida('c1', 'chave-c', 5, { status: 'falhou', enviadoEm: null, tentativaExternaEm: t(4) })
    ]);
    await expect(ultimaSaidaDeOutroAvisoConsulta(repo as never, { ...filtro, chaveAvisoLogico: 'chave-a' })).resolves.toBe('c1');
  });

  it('consulta as saídas e as tentativas externas do canal, nunca as de outro canal ou consulta', async () => {
    const repo = repositorio([]);
    await ultimaSaidaDeOutroAvisoConsulta(repo as never, { ...filtro, chaveAvisoLogico: 'chave-a' });
    const where = (repo.find.mock.calls[0] as unknown as [{ where: Array<Record<string, unknown>> }])[0].where;
    expect(where).toHaveLength(2);
    for (const condicao of where) {
      expect(condicao).toEqual(expect.objectContaining({ tenantId: 'tenant-1', avisoConsultaId: 'consulta-1', canalId: 'canal-email' }));
    }
  });
});
