import {
  avisoConsultaLegadoVigente,
  avisoConsultaVigente,
  ConsultaDoAviso,
  lerAvisoConsulta,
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

  it('mensagem legada (sem marca) confere tipo pelo assunto e o horário gravado', () => {
    const atual = consulta();
    const payload = {
      consultaId: atual.id,
      assunto: 'Consulta agendada - OctaClin',
      consultaInicioEm: atual.inicioEm.toISOString(),
      consultaFimEm: atual.fimEm.toISOString()
    };
    expect(avisoConsultaLegadoVigente(payload, atual, PACIENTE_ID)).toBe(true);
    expect(avisoConsultaLegadoVigente(payload, { ...atual, inicioEm: new Date('2026-12-20T19:00:00.000Z') }, PACIENTE_ID)).toBe(false);
    expect(avisoConsultaLegadoVigente({ ...payload, assunto: 'Consulta cancelada - OctaClin' }, atual, PACIENTE_ID)).toBe(false);
  });
});
