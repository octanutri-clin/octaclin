import {
  avisoConsultaVigente,
  ConsultaDoAviso,
  lembreteAtual,
  lerAvisoConsulta,
  tipoAvisoConsultaLegado,
  linkTeleconsultaDoAviso,
  versaoAvisoConsulta
} from './aviso-consulta';

const PACIENTE_ID = '00000000-0000-4000-8000-0000000000a1';

function consulta(parcial: Partial<ConsultaDoAviso> = {}): ConsultaDoAviso {
  return {
    id: '00000000-0000-4000-8000-0000000000c1',
    pacienteId: PACIENTE_ID,
    status: 'agendada',
    inicioEm: new Date('2026-12-20T17:00:00.000Z'),
    fimEm: new Date('2026-12-20T17:50:00.000Z'),
    timezone: 'America/Sao_Paulo',
    modalidade: 'online',
    linkTeleconsulta: 'https://sala.exemplo.test/sala-a',
    local: undefined,
    titulo: 'Consulta sintetica',
    payload: { pacienteNome: 'Paciente Sintetico', profissionalNome: 'Profissional Sintetico' },
    ...parcial
  };
}

describe('aviso de consulta (R4-691-20/22)', () => {
  it('troca de link com horários iguais muda a versão do aviso de agendamento', () => {
    const antes = versaoAvisoConsulta(consulta(), 'agendamento');
    const depois = versaoAvisoConsulta(consulta({ linkTeleconsulta: 'https://sala.exemplo.test/sala-b' }), 'agendamento');
    expect(depois).not.toBe(antes);
  });

  it('remoção do link (consulta passa a presencial) muda a versão', () => {
    const antes = versaoAvisoConsulta(consulta(), 'agendamento');
    const depois = versaoAvisoConsulta(consulta({ modalidade: 'presencial', linkTeleconsulta: undefined }), 'agendamento');
    expect(depois).not.toBe(antes);
  });

  it('horário, fim e local mudam a versão; mudança de status entre agendada e reagendada não muda', () => {
    const base = versaoAvisoConsulta(consulta(), 'agendamento');
    expect(versaoAvisoConsulta(consulta({ inicioEm: new Date('2026-12-20T19:00:00.000Z') }), 'agendamento')).not.toBe(base);
    expect(versaoAvisoConsulta(consulta({ fimEm: new Date('2026-12-20T18:30:00.000Z') }), 'agendamento')).not.toBe(base);
    expect(versaoAvisoConsulta(consulta({ local: 'Sala 2' }), 'agendamento')).not.toBe(base);
    expect(versaoAvisoConsulta(consulta({ status: 'reagendada' }), 'agendamento')).toBe(base);
  });

  it('cancelamento não leva sala: trocar o link não invalida um aviso de cancelamento', () => {
    const cancelada = consulta({ status: 'cancelada' });
    const versao = versaoAvisoConsulta(cancelada, 'cancelamento');
    expect(linkTeleconsultaDoAviso(cancelada, 'cancelamento')).toBeUndefined();
    expect(versaoAvisoConsulta({ ...cancelada, linkTeleconsulta: 'https://sala.exemplo.test/sala-b' }, 'cancelamento')).toBe(versao);
    expect(avisoConsultaVigente(cancelada, PACIENTE_ID, 'cancelamento', versao)).toBe(true);
  });

  it('agendamento só vale para consulta aberta do mesmo paciente e na mesma versão', () => {
    const atual = consulta();
    const versao = versaoAvisoConsulta(atual, 'agendamento');
    expect(avisoConsultaVigente(atual, PACIENTE_ID, 'agendamento', versao)).toBe(true);
    expect(avisoConsultaVigente({ ...atual, status: 'cancelada' }, PACIENTE_ID, 'agendamento', versao)).toBe(false);
    expect(avisoConsultaVigente(atual, '00000000-0000-4000-8000-0000000000a2', 'agendamento', versao)).toBe(false);
    expect(avisoConsultaVigente(null, PACIENTE_ID, 'agendamento', versao)).toBe(false);
    expect(avisoConsultaVigente({ ...atual, inicioEm: new Date('2026-12-20T19:00:00.000Z') }, PACIENTE_ID, 'agendamento', versao)).toBe(false);
  });

  it('cancelamento só vale com a consulta cancelada', () => {
    const versao = versaoAvisoConsulta(consulta({ status: 'cancelada' }), 'cancelamento');
    expect(avisoConsultaVigente(consulta({ status: 'agendada' }), PACIENTE_ID, 'cancelamento', versao)).toBe(false);
  });

  it('lê a marca do aviso do payload e ignora payload sem marca válida', () => {
    expect(lerAvisoConsulta({ consultaId: 'c1', avisoConsulta: 'agendamento', versaoAviso: 'a'.repeat(64) }))
      .toEqual({ consultaId: 'c1', tipo: 'agendamento', versao: 'a'.repeat(64) });
    expect(lerAvisoConsulta({ consultaId: 'c1', avisoConsulta: 'outro', versaoAviso: 'x' })).toBeUndefined();
    expect(lerAvisoConsulta({ consultaId: 'c1' })).toBeUndefined();
  });

  it('R4-788-29: o lembrete vale enquanto o horário, a modalidade e a sala forem os que ele informa', () => {
    const { inicioEm, fimEm, modalidade, linkTeleconsulta } = consulta();
    const etapa = { consultaInicioEm: inicioEm.toISOString(), modalidade, linkTeleconsulta };
    const lembrete = { ...etapa, consultaFimEm: fimEm.toISOString() };
    for (const mudou of [
      { inicioEm: new Date('2026-12-20T17:10:00.000Z') }, { linkTeleconsulta: 'https://sala.exemplo.test/sala-b' }, { linkTeleconsulta: undefined },
      { modalidade: 'presencial', linkTeleconsulta: undefined }
    ]) {
      expect(lembreteAtual(consulta(mudou), lembrete)).toBe(false);
      expect(lembreteAtual(consulta(mudou), etapa)).toBe(false);
    }
    // Online sem sala e presencial não têm link; só a modalidade os diferencia.
    expect(lembreteAtual(consulta({ linkTeleconsulta: undefined }), { ...etapa, modalidade: 'presencial', linkTeleconsulta: undefined })).toBe(false);
    // A etapa do calendário não informa o fim.
    const outroFim = consulta({ fimEm: new Date('2026-12-20T18:30:00.000Z') });
    expect([lembreteAtual(outroFim, lembrete), lembreteAtual(outroFim, etapa)]).toEqual([false, true]);
    // Local e nomes não aparecem no lembrete.
    const igual = consulta({ local: 'Sala 2', titulo: 'Outro titulo' });
    expect([lembreteAtual(igual, lembrete), lembreteAtual(igual, etapa)]).toEqual([true, true]);
  });

  it('R4-691-23: mensagem legada (sem marca) só é identificada pelo assunto; a vigência não é presumida', () => {
    const payload = { consultaId: 'c1', assunto: 'Consulta agendada - OctaClin' };
    expect(tipoAvisoConsultaLegado(payload)).toBe('agendamento');
    expect(tipoAvisoConsultaLegado({ ...payload, assunto: 'Consulta cancelada - OctaClin' })).toBe('cancelamento');
    expect(tipoAvisoConsultaLegado({ ...payload, assunto: 'Outro assunto' })).toBeUndefined();
    expect(tipoAvisoConsultaLegado({ assunto: 'Consulta agendada - OctaClin' })).toBeUndefined();
  });
});
