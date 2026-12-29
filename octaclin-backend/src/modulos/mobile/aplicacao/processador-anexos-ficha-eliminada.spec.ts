import { ProcessadorAnexosFichaEliminada } from './processador-anexos-ficha-eliminada';

describe('R4-781-05: a exclusão de anexos fica desligada por padrão', () => {
  const antes = process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA;
  afterEach(() => {
    if (antes === undefined) delete process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA;
    else process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA = antes;
  });

  it.each([[undefined, 0], ['', 0], ['false', 0], ['TRUE', 0], ['1', 0], ['true ', 0], ['true', 1]])('com %p, a rodada agendada lê as clínicas %i vez(es)', async (valor, vezes) => {
    if (valor === undefined) delete process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA;
    else process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA = valor;
    const consulta = { select: () => consulta, orderBy: () => consulta, getRawMany: jest.fn(async () => []) };
    const conexao = { connect: async () => ({ end: async () => undefined }), release: async () => undefined, manager: { getRepository: () => ({ createQueryBuilder: () => consulta }) } };
    await new ProcessadorAnexosFichaEliminada({ createQueryRunner: () => conexao } as never, {} as never, {} as never).executarRodada();
    expect(consulta.getRawMany).toHaveBeenCalledTimes(vezes);
  });
});
