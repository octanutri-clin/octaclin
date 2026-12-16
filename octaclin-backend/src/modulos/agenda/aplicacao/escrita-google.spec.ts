import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import {
  alocarSeqEscritaGoogle,
  ERRO_EVENTO_GOOGLE_DESATUALIZADO,
  escritaGoogleVigente,
  iniciarCancelamentoGoogle,
  iniciarEscritaGoogle,
  registrarResultadoGoogle,
  resumoGoogleDaConsulta
} from './escrita-google';
import type { ResultadoGoogleCalendar } from './servico-google-calendar';

// Dados sintéticos. O "banco" é a própria entidade: o fake aplica o SQL explícito nela, como o registro faria.
function consultaSintetica(sobrescrever: Partial<AgendaConsultaOrm> = {}): AgendaConsultaOrm {
  return {
    id: 'consulta-1',
    tenantId: 'tenant-1',
    pacienteId: 'paciente-1',
    status: 'agendada',
    titulo: 'Consulta sintetica',
    inicioEm: new Date('2026-07-23T16:00:00.000Z'),
    fimEm: new Date('2026-07-23T17:00:00.000Z'),
    notificacoes: {},
    payload: {},
    ...sobrescrever
  } as AgendaConsultaOrm;
}

function gerenciadorSobre(consulta: AgendaConsultaOrm) {
  let seq = Number(consulta.googleEscritaSeq ?? '0');
  const query = jest.fn(async (sql: string, parametros: unknown[] = []) => {
    if (sql.includes('google_escrita_seq = google_escrita_seq + 1')) {
      seq += 1;
      consulta.googleEscritaSeq = String(seq);
      return [{ seq: String(seq) }];
    }
    if (sql.includes('SET google_calendar_id')) {
      Object.assign(consulta, { googleCalendarId: parametros[2], googleEventId: parametros[3], googleEventHtmlLink: parametros[4] ?? undefined });
    } else if (sql.includes('SET google_resumo')) {
      Object.assign(consulta, { googleResumo: JSON.parse(parametros[2] as string), googleResumoSeq: parametros[3] });
    }
    return [];
  });
  return { query } as unknown as Parameters<typeof registrarResultadoGoogle>[0] & { query: typeof query };
}

const projetar = (consulta: AgendaConsultaOrm) => ({ inicioEm: consulta.inicioEm, fimEm: consulta.fimEm, titulo: consulta.titulo });
const sucesso = (eventId = 'event-1', link = 'a'): ResultadoGoogleCalendar => ({
  sincronizado: true, calendarId: 'primary', eventId, htmlLink: `https://calendar.google/${link}`
});
const falha: ResultadoGoogleCalendar = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'HTTP 503 sintetico' };
const ausente: ResultadoGoogleCalendar = { sincronizado: false, motivo: 'evento_google_ausente' };
const desatualizado = { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO };
const remarcar = (consulta: AgendaConsultaOrm, hora: string) =>
  Object.assign(consulta, { inicioEm: new Date(`2026-07-23T${hora}:00:00.000Z`), fimEm: new Date(`2026-07-23T${hora}:59:00.000Z`) });
const vincular = (consulta: AgendaConsultaOrm, eventId = 'event-1') =>
  Object.assign(consulta, { googleCalendarId: 'primary', googleEventId: eventId });

describe('escrita-google (R4-709 v4)', () => {
  describe('R4-709-13: sequência por consulta alocada sob lock', () => {
    it('aloca números estritamente crescentes com o SQL de UPDATE ... RETURNING da própria consulta', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const numeros = [
        await alocarSeqEscritaGoogle(gerenciador, 'tenant-1', 'consulta-1'),
        await alocarSeqEscritaGoogle(gerenciador, 'tenant-1', 'consulta-1'),
        await alocarSeqEscritaGoogle(gerenciador, 'tenant-1', 'consulta-1')
      ];
      expect(numeros).toEqual(['1', '2', '3']);
      expect(gerenciador.query).toHaveBeenCalledWith(expect.stringMatching(/UPDATE agenda_consultas SET google_escrita_seq = google_escrita_seq \+ 1[\s\S]*WHERE id = \$1 AND tenant_id = \$2[\s\S]*RETURNING/), ['consulta-1', 'tenant-1']);
    });

    it('sem linha (outro tenant, consulta inexistente) ou valor inválido: falha fechada, sem número inventado', async () => {
      for (const linhas of [[], [{ seq: '0' }], [{ seq: 'abc' }], [{ seq: 7 }], undefined]) {
        const gerenciador = { query: jest.fn(async () => linhas) } as never;
        await expect(alocarSeqEscritaGoogle(gerenciador, 'tenant-1', 'consulta-1')).rejects.toThrow('Sequencia da escrita Google indisponivel.');
      }
    });

    it('mesmo número do resumo não substitui (comparação estrita: empate não inverte)', async () => {
      const consulta = vincular(consultaSintetica());
      const gerenciador = gerenciadorSobre(consulta);
      const escrita = iniciarEscritaGoogle(consulta, projetar, '1');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), escrita);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, falha, escrita)).toBe(false);
      expect(consulta.googleResumo).toEqual(sucesso());
      expect(consulta.googleResumoSeq).toBe('1');
    });

    it('escrita mais nova e vigente substitui; mais antiga não (em qualquer ordem de chegada)', async () => {
      const consulta = vincular(consultaSintetica());
      const gerenciador = gerenciadorSobre(consulta);
      const antiga = iniciarEscritaGoogle(consulta, projetar, '1');
      const nova = iniciarEscritaGoogle(consulta, projetar, '2');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso('event-1', 'nova'), nova);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, falha, antiga)).toBe(false);
      expect(consulta.googleResumo).toEqual(sucesso('event-1', 'nova'));

      const outra = vincular(consultaSintetica());
      const gerenciadorOutra = gerenciadorSobre(outra);
      await registrarResultadoGoogle(gerenciadorOutra, 'tenant-1', outra, falha, iniciarEscritaGoogle(outra, projetar, '1'));
      await registrarResultadoGoogle(gerenciadorOutra, 'tenant-1', outra, sucesso(), iniciarEscritaGoogle(outra, projetar, '2'));
      expect(outra.googleResumo).toEqual(sucesso());
      expect(outra.googleResumoSeq).toBe('2');
    });
  });

  describe('R4-709-11: escrita que partiu sem vínculo', () => {
    it('POST vigente: adota o vínculo e grava o sucesso', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consulta, projetar, '1');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), post)).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleCalendarId: 'primary', googleEventId: 'event-1', googleResumo: sucesso(), googleResumoSeq: '1' }));
    });

    it('POST em voo, remarcação B registra "evento ausente" antes; o POST adota o evento e o marca desatualizado', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consulta, projetar, '1');
      remarcar(consulta, '18');
      const remarcacao = iniciarEscritaGoogle(consulta, projetar, '2');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, ausente, remarcacao);
      expect(consulta.googleResumo).toEqual(ausente);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), post);
      expect(consulta).toEqual(expect.objectContaining({ googleEventId: 'event-1', googleResumo: desatualizado, googleResumoSeq: '2' }));
    });

    it('ordem inversa: o POST registra primeiro; a remarcação sem vínculo relê o vínculo e mantém o desatualizado', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consulta, projetar, '1');
      remarcar(consulta, '18');
      const remarcacao = iniciarEscritaGoogle(consulta, projetar, '2');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), post);
      expect(consulta.googleResumo).toEqual(desatualizado);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, ausente, remarcacao);
      expect(consulta).toEqual(expect.objectContaining({ googleEventId: 'event-1', googleResumo: desatualizado, googleResumoSeq: '2' }));
    });

    it('vínculo adotado por fora (importação) antes do registro: a remarcação sem vínculo vira desatualizado', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const remarcacao = iniciarEscritaGoogle(consulta, projetar, '1');
      vincular(consulta);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, ausente, remarcacao);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: desatualizado, googleResumoSeq: '1' }));
    });

    it('falha antiga sem vínculo não apaga o sucesso mais novo de outra escrita no evento vinculado', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const postAntigo = iniciarEscritaGoogle(consulta, projetar, '1');
      const postNovo = iniciarEscritaGoogle(consulta, projetar, '2');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), postNovo);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, falha, postAntigo)).toBe(false);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: sucesso(), googleResumoSeq: '2' }));
    });

    it('falha do POST sem vínculo, sem mudança na consulta: grava a falha (reprocessável) sem vínculo', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, falha, iniciarEscritaGoogle(consulta, projetar, '1'));
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: falha, googleResumoSeq: '1' }));
      expect(consulta.googleEventId).toBeUndefined();
    });

    it('cancelada durante o POST: o evento criado é adotado (para poder ser cancelado) e fica reprocessável', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consulta, projetar, '1');
      consulta.status = 'cancelada';
      const cancelamento = iniciarCancelamentoGoogle(consulta, '2');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, ausente, cancelamento);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), post);
      expect(consulta).toEqual(expect.objectContaining({ googleEventId: 'event-1', googleResumo: desatualizado, googleResumoSeq: '2' }));
    });

    it('sucesso sincronizado mais novo no vínculo: o POST superado e atrasado não o rebaixa a desatualizado', async () => {
      const consulta = vincular(consultaSintetica());
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '1');
      remarcar(consulta, '18');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso('event-1', 'novo'), iniciarEscritaGoogle(consulta, projetar, '2'));
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), post)).toBe(false);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: sucesso('event-1', 'novo'), googleResumoSeq: '2' }));
    });
  });

  describe('R4-709-02/12: vigência do PATCH', () => {
    it('consulta encerrada estável (concluída, falta) continua vigente; cancelada não', () => {
      for (const status of ['concluida', 'falta'] as const) {
        const consulta = vincular(consultaSintetica({ status }));
        expect(escritaGoogleVigente(consulta, iniciarEscritaGoogle(consulta, projetar, '1'))).toBe(true);
      }
      const consulta = vincular(consultaSintetica());
      const escrita = iniciarEscritaGoogle(consulta, projetar, '1');
      consulta.status = 'cancelada';
      expect(escritaGoogleVigente(consulta, escrita)).toBe(false);
    });

    it('mudança concorrente de conteúdo ou de vínculo supera a escrita', () => {
      const consulta = vincular(consultaSintetica());
      const escrita = iniciarEscritaGoogle(consulta, projetar, '1');
      expect(escritaGoogleVigente(consulta, escrita)).toBe(true);
      remarcar(consulta, '18');
      expect(escritaGoogleVigente(consulta, escrita)).toBe(false);
      const outra = vincular(consultaSintetica());
      const escritaOutra = iniciarEscritaGoogle(outra, projetar, '1');
      vincular(outra, 'event-2');
      expect(escritaGoogleVigente(outra, escritaOutra)).toBe(false);
    });

    it('PATCH vigente no evento antigo, consulta já vinculada a outro evento: nada é gravado', async () => {
      const consulta = vincular(consultaSintetica());
      const gerenciador = gerenciadorSobre(consulta);
      const escrita = iniciarEscritaGoogle(consulta, projetar, '1');
      vincular(consulta, 'event-2');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso('event-1'), escrita)).toBe(false);
      expect(gerenciador.query).not.toHaveBeenCalled();
      expect(consulta.googleResumo).toBeUndefined();
    });

    it('"remarcacao_superada" nunca vira resumo, nem quando o conteúdo voltou ao da escrita', async () => {
      const consulta = vincular(consultaSintetica());
      const gerenciador = gerenciadorSobre(consulta);
      const escrita = iniciarEscritaGoogle(consulta, projetar, '1');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, { sincronizado: false, motivo: 'remarcacao_superada' }, escrita)).toBe(false);
      expect(gerenciador.query).not.toHaveBeenCalled();
    });

    it('PATCH de conteúdo superado não grava nada (quem mudou o conteúdo escreve)', async () => {
      const consulta = vincular(consultaSintetica());
      const gerenciador = gerenciadorSobre(consulta);
      const escrita = iniciarEscritaGoogle(consulta, projetar, '1');
      remarcar(consulta, '18');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), escrita)).toBe(false);
      expect(gerenciador.query).not.toHaveBeenCalled();
    });

    it('cancelamento vigente grava; cancelamento de consulta reaberta não', async () => {
      const consulta = vincular(consultaSintetica({ status: 'cancelada' }));
      const gerenciador = gerenciadorSobre(consulta);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), iniciarCancelamentoGoogle(consulta, '1'));
      expect(consulta.googleResumoSeq).toBe('1');
      const reaberta = vincular(consultaSintetica({ status: 'cancelada' }));
      const cancelamento = iniciarCancelamentoGoogle(reaberta, '1');
      reaberta.status = 'agendada';
      expect(await registrarResultadoGoogle(gerenciadorSobre(reaberta), 'tenant-1', reaberta, sucesso(), cancelamento)).toBe(false);
    });
  });

  describe('R4-709-10: resumo lido da coluna própria', () => {
    it('com sequência gravada, a coluna vence o JSON legado (que outro escritor pode ter regravado)', () => {
      const consulta = consultaSintetica({
        googleResumo: { ...falha },
        googleResumoSeq: '3',
        notificacoes: { googleCalendar: sucesso() },
        payload: { googleCalendar: sucesso() }
      } as Partial<AgendaConsultaOrm>);
      expect(resumoGoogleDaConsulta(consulta)).toEqual(falha);
    });

    it('sem sequência (antes da primeira escrita): cai no legado, sem metadados internos', () => {
      const legado = consultaSintetica({
        googleResumoSeq: '0',
        notificacoes: { googleCalendar: { ...sucesso(), ordemEscrita: '123', criadoAgora: true } }
      } as Partial<AgendaConsultaOrm>);
      expect(resumoGoogleDaConsulta(legado)).toEqual(sucesso());
      expect(resumoGoogleDaConsulta(consultaSintetica({ payload: { googleCalendar: falha } }))).toEqual(falha);
      expect(resumoGoogleDaConsulta(consultaSintetica())).toBeUndefined();
    });

    it('o resumo gravado não leva a marca interna `criadoAgora`', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, { ...sucesso(), criadoAgora: true } as ResultadoGoogleCalendar, iniciarEscritaGoogle(consulta, projetar, '1'));
      expect(consulta.googleResumo).toEqual(sucesso());
      const parametros = gerenciador.query.mock.calls.find(([sql]) => sql.includes('SET google_resumo'))![1] as unknown[];
      expect(parametros).toEqual(['consulta-1', 'tenant-1', JSON.stringify(sucesso()), '1']);
      // A Central lista falhas por `atualizado_em`: as gravações explícitas também o atualizam.
      for (const [sql] of gerenciador.query.mock.calls) expect(sql).toMatch(/atualizado_em = now\(\)/);
    });
  });
});
