import { ProcessadorLimpezaAgenda } from './processador-limpeza-agenda';

describe('ProcessadorLimpezaAgenda: chave desligada por padrão', () => {
  const antes = process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA;
  afterEach(() => {
    if (antes === undefined) delete process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA;
    else process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA = antes;
  });

  function montar() {
    const find = jest.fn(async () => []);
    const fonteDados = { getRepository: jest.fn(() => ({ find })) };
    return { find, processador: new ProcessadorLimpezaAgenda(fonteDados as never, {} as never, {} as never) };
  }

  it.each([undefined, '', 'false', 'TRUE', '1', 'true '])('com %p a rodada agendada não lê nem apaga nada', async (valor) => {
    if (valor === undefined) delete process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA;
    else process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA = valor;
    const { find, processador } = montar();
    await processador.executarRodada();
    expect(find).not.toHaveBeenCalled();
  });

  it('só o texto exato "true" liga', async () => {
    process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA = 'true';
    const { find, processador } = montar();
    await processador.executarRodada();
    expect(find).toHaveBeenCalledTimes(1);
  });
});
