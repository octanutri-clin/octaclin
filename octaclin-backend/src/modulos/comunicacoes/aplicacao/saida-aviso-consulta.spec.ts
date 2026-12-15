import { ultimaSaidaDeOutroAvisoConsulta } from './saida-aviso-consulta';

/** Repositório sintético que aplica o where (igualdade, Not, IsNull), a ordem e o limite, como o banco. */
type Linha = Record<string, unknown>;
const casa = (valor: unknown, esperado: unknown): boolean => {
  if (esperado && typeof esperado === 'object' && '_type' in (esperado as object)) {
    const operador = esperado as { _type: string; _value?: unknown };
    if (operador._type === 'isNull') return valor === null || valor === undefined;
    if (operador._type === 'not') return !casa(valor, operador._value);
    throw new Error(`operador não suportado: ${operador._type}`);
  }
  return valor === esperado;
};
const instante = (valor: unknown) => (valor instanceof Date ? valor.getTime() : null);
const bancoFalso = (linhas: Linha[]) => ({
  find: jest.fn(async (opcoes: { where: Linha | Linha[]; order: Record<string, unknown>; take?: number }) => {
    const condicoes = Array.isArray(opcoes.where) ? opcoes.where : [opcoes.where];
    const filtradas = linhas.filter((linha) => condicoes.some((c) => Object.entries(c).every(([k, v]) => casa(linha[k], v))));
    const campos = Object.entries(opcoes.order);
    filtradas.sort((a, b) => {
      for (const [campo, regra] of campos) {
        const direcao = typeof regra === 'string' ? regra : (regra as { direction: string }).direction;
        const nulls = typeof regra === 'string' ? undefined : (regra as { nulls?: string }).nulls;
        const va = instante(a[campo]) ?? a[campo];
        const vb = instante(b[campo]) ?? b[campo];
        if (va === vb) continue;
        // Postgres: DESC põe NULL primeiro, salvo NULLS LAST.
        if (va === null || va === undefined) return nulls === 'LAST' ? 1 : direcao === 'DESC' ? -1 : 1;
        if (vb === null || vb === undefined) return nulls === 'LAST' ? -1 : direcao === 'DESC' ? 1 : -1;
        const menor = (va as number | string) < (vb as number | string);
        return direcao === 'DESC' ? (menor ? 1 : -1) : (menor ? -1 : 1);
      }
      return 0;
    });
    return opcoes.take === undefined ? filtradas : filtradas.slice(0, opcoes.take);
  })
});

/**
 * R4-703-04: âncora da ocorrência do primeiro aviso. É a última saída (entrega ou tentativa externa), no canal, de
 * um aviso lógico diferente do atual. Dados sintéticos.
 */
describe('ultimaSaidaDeOutroAvisoConsulta (R4-703-04)', () => {
  const t = (minuto: number) => new Date(Date.UTC(2026, 6, 20, 12, minuto));
  const saida = (id: string, chave: string | null, minuto: number, extra: Record<string, unknown> = {}) => ({
    id, chaveAvisoLogico: chave, status: 'enviado', enviadoEm: t(minuto), tentativaExternaEm: null, criadoEm: t(minuto), ...extra
  });
  const repositorio = (linhas: Array<Record<string, unknown>>) =>
    bancoFalso(linhas.map((linha) => ({ tenantId: 'tenant-1', avisoConsultaId: 'consulta-1', canalId: 'canal-email', ...linha })));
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

  it('consulta só o canal, a consulta e o tenant, e já exclui o aviso atual no banco', async () => {
    const repo = repositorio([]);
    await ultimaSaidaDeOutroAvisoConsulta(repo as never, { ...filtro, chaveAvisoLogico: 'chave-a' });
    expect(repo.find).toHaveBeenCalled();
    for (const [opcoes] of repo.find.mock.calls as unknown as Array<[{ where: Array<Record<string, unknown>>; take: number }]>) {
      expect(opcoes.take).toBe(1);
      for (const condicao of opcoes.where) {
        expect(condicao).toEqual(expect.objectContaining({ tenantId: 'tenant-1', avisoConsultaId: 'consulta-1', canalId: 'canal-email' }));
        expect(condicao).toHaveProperty('chaveAvisoLogico');
      }
    }
  });
});

/**
 * R4-703-06: repositório sintético que aplica de verdade o where (igualdade, Not, IsNull), a ordem e o limite da
 * consulta, como o banco. Um lote cheio do aviso atual não pode esconder a saída de outro aviso.
 */
describe('ultimaSaidaDeOutroAvisoConsulta com limite aplicado (R4-703-06)', () => {
  const t = (minuto: number) => new Date(Date.UTC(2026, 6, 20, 12, 0) + minuto * 60_000);
  const base = { tenantId: 'tenant-1', avisoConsultaId: 'consulta-1', canalId: 'canal-email' };
  const linha = (id: string, chave: string | null, criado: number, extra: Linha = {}): Linha => ({
    ...base, id, chaveAvisoLogico: chave, status: 'enviado', enviadoEm: t(criado), tentativaExternaEm: null, criadoEm: t(criado), ...extra
  });
  const filtro = { tenantId: 'tenant-1', consultaId: 'consulta-1', canalId: 'canal-email', chaveAvisoLogico: 'chave-a' };

  for (const quantidade of [199, 200, 201, 450]) {
    it(`B criado antes de ${quantidade} saídas de A e com a saída efetiva mais recente continua sendo a âncora`, async () => {
      const linhas = [linha('b1', 'chave-b', 0, { enviadoEm: t(10_000) })];
      for (let i = 1; i <= quantidade; i += 1) linhas.push(linha(`a${String(i).padStart(4, '0')}`, 'chave-a', i));
      await expect(ultimaSaidaDeOutroAvisoConsulta(bancoFalso(linhas) as never, filtro)).resolves.toBe('b1');
    });
  }

  it('B entre muitas saídas de A: a âncora é a última saída de outro aviso pela data efetiva', async () => {
    const linhas = [
      linha('b1', 'chave-b', 1),
      linha('c1', 'chave-c', 2, { status: 'falhou', enviadoEm: null, tentativaExternaEm: t(3) }),
      ...Array.from({ length: 300 }, (_, i) => linha(`a${String(i).padStart(4, '0')}`, 'chave-a', 10 + i))
    ];
    await expect(ultimaSaidaDeOutroAvisoConsulta(bancoFalso(linhas) as never, filtro)).resolves.toBe('c1');
  });

  it('tentativa externa vale pela tentativa mesmo com entrega posterior registrada; a entrega sem tentativa compete pela data', async () => {
    const linhas = [
      linha('b1', 'chave-b', 1, { tentativaExternaEm: t(5), enviadoEm: t(50) }),
      linha('c1', 'chave-c', 2, { enviadoEm: t(6) })
    ];
    await expect(ultimaSaidaDeOutroAvisoConsulta(bancoFalso(linhas) as never, filtro)).resolves.toBe('c1');
  });

  it('desempate pela criação e depois pelo id, como na ordem do R4-691-50', async () => {
    const mesmaSaida = { enviadoEm: t(20) };
    const porCriacao = [linha('b1', 'chave-b', 1, mesmaSaida), linha('c1', 'chave-c', 2, mesmaSaida)];
    await expect(ultimaSaidaDeOutroAvisoConsulta(bancoFalso(porCriacao) as never, filtro)).resolves.toBe('c1');
    const porId = [linha('b1', 'chave-b', 1, mesmaSaida), linha('c1', 'chave-c', 1, mesmaSaida)];
    await expect(ultimaSaidaDeOutroAvisoConsulta(bancoFalso(porId) as never, filtro)).resolves.toBe('c1');
    // Tentativa e entrega na mesma data efetiva: a mais recentemente criada vence.
    const misto = [linha('b1', 'chave-b', 3, { tentativaExternaEm: t(20) }), linha('c1', 'chave-c', 2, mesmaSaida)];
    await expect(ultimaSaidaDeOutroAvisoConsulta(bancoFalso(misto) as never, filtro)).resolves.toBe('b1');
  });

  it('linha legada sem chave do aviso lógico conta como outro aviso', async () => {
    const linhas = [linha('legado', null, 5), linha('a1', 'chave-a', 6)];
    await expect(ultimaSaidaDeOutroAvisoConsulta(bancoFalso(linhas) as never, filtro)).resolves.toBe('legado');
  });

  it('saída de outro canal, consulta ou tenant nunca é âncora', async () => {
    const linhas = [
      linha('x1', 'chave-b', 9, { canalId: 'canal-whatsapp' }),
      linha('x2', 'chave-b', 9, { avisoConsultaId: 'consulta-2' }),
      linha('x3', 'chave-b', 9, { tenantId: 'tenant-2' }),
      linha('a1', 'chave-a', 1)
    ];
    await expect(ultimaSaidaDeOutroAvisoConsulta(bancoFalso(linhas) as never, filtro)).resolves.toBeUndefined();
  });
});
