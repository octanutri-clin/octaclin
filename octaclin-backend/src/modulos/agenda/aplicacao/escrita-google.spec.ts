import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import {
  alocarSeqEscritaGoogle,
  ERRO_EVENTO_GOOGLE_DESATUALIZADO,
  ERRO_EVENTO_GOOGLE_INCERTO,
  ERRO_EVENTO_GOOGLE_PENDENTE,
  envioGoogleIncerto,
  envioIncertoDesdeDaConsulta,
  JANELA_CONFERENCIA_ENVIO_INCERTO_MS,
  escritaGoogleVigente,
  eventoGoogleExcluido,
  iniciarCancelamentoGoogle,
  iniciarEscritaGoogle,
  prepararCancelamentoDoEventoVinculado,
  reconhecerVinculoAdotadoGoogle,
  registrarResultadoGoogle,
  resumoGoogleDaConsulta
} from './escrita-google';
import type { ResultadoGoogleCalendar } from './servico-google-calendar';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';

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
      // Campos explícitos em vez de Object.assign com os parâmetros do SQL (Semgrep insecure-object-assign).
      consulta.googleCalendarId = parametros[2] as typeof consulta.googleCalendarId;
      consulta.googleEventId = parametros[3] as typeof consulta.googleEventId;
      consulta.googleEventHtmlLink = (parametros[4] ?? undefined) as typeof consulta.googleEventHtmlLink;
    } else if (sql.includes('SET google_resumo')) {
      const resumo = JSON.parse(parametros[2] as string);
      const espelho = { googleCalendar: resumo };
      const semV5 = (json: unknown) => {
        const { googleCalendarSeq: _v5, ...resto } = (json ?? {}) as Record<string, unknown>;
        return resto;
      };
      consulta.googleResumo = resumo;
      consulta.googleResumoSeq = parametros[3] as typeof consulta.googleResumoSeq;
      consulta.notificacoes = { ...semV5(consulta.notificacoes), ...espelho };
      consulta.payload = { ...semV5(consulta.payload), ...espelho };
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
      // R4-798-26: a marca do conteúdo confirmado vai à parte, só para a coluna.
      expect(parametros).toEqual(['consulta-1', 'tenant-1', JSON.stringify(sucesso()), '1', expect.stringMatching(/^[0-9a-f]{64}$/)]);
      // A Central lista falhas por `atualizado_em`: as gravações explícitas também o atualizam.
      for (const [sql] of gerenciador.query.mock.calls) expect(sql).toMatch(/atualizado_em = now\(\)/);
    });
  });
  describe('R4-709-15..19 (v5)', () => {
    const divergente = (eventId = 'event-1') => ({ ...sucesso(eventId), conteudoDivergente: true }) as ResultadoGoogleCalendar;

    it('R4-709-15: 409 com evento de outro horário não vira sucesso; o vínculo é adotado e a falha é reprocessável', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const reprocessamento = iniciarEscritaGoogle(consulta, projetar, '3');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, divergente(), reprocessamento)).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleEventId: 'event-1', googleResumo: desatualizado, googleResumoSeq: '3' }));
      // Um resultado regular atrasado (mais antigo) não volta a dizer sincronizado.
      const antigo = iniciarEscritaGoogle(consulta, projetar, '2');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), antigo)).toBe(false);
      expect(consulta.googleResumo).toEqual(desatualizado);
      expect(JSON.stringify(consulta.googleResumo)).not.toContain('conteudoDivergente');
    });

    it('R4-709-16: vínculo adotado depois de "evento ausente" vira falha reprocessável, no mesmo número', async () => {
      const consulta = consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '2' } as Partial<AgendaConsultaOrm>);
      const gerenciador = gerenciadorSobre(consulta);
      vincular(consulta);
      expect(await reconhecerVinculoAdotadoGoogle(gerenciador, 'tenant-1', consulta)).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: desatualizado, googleResumoSeq: '2' }));
    });

    it('R4-709-16: adoção não mexe em sucesso, falha já reprocessável, resumo vazio nem consulta sem vínculo', async () => {
      for (const [resumo, seq] of [[sucesso(), '2'], [falha, '2'], [undefined, '0']] as const) {
        const consulta = vincular(consultaSintetica({ googleResumo: resumo as never, googleResumoSeq: seq } as Partial<AgendaConsultaOrm>));
        const gerenciador = gerenciadorSobre(consulta);
        expect(await reconhecerVinculoAdotadoGoogle(gerenciador, 'tenant-1', consulta)).toBe(false);
        expect(gerenciador.query).not.toHaveBeenCalled();
      }
      const semVinculo = consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '2' } as Partial<AgendaConsultaOrm>);
      expect(await reconhecerVinculoAdotadoGoogle(gerenciadorSobre(semVinculo), 'tenant-1', semVinculo)).toBe(false);
    });

    it('R4-709-17: resultado do mesmo evento preenche o link ausente; resultado sem link conserva o conhecido', async () => {
      const consulta = vincular(consultaSintetica());
      const gerenciador = gerenciadorSobre(consulta);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso('event-1', 'novo'), iniciarEscritaGoogle(consulta, projetar, '1'));
      expect(consulta.googleEventHtmlLink).toBe('https://calendar.google/novo');
      const { htmlLink: _sem, ...semLink } = sucesso() as { htmlLink?: string };
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, semLink as ResultadoGoogleCalendar, iniciarEscritaGoogle(consulta, projetar, '2'));
      expect(consulta.googleEventHtmlLink).toBe('https://calendar.google/novo');
      // Evento de outro id não troca o link.
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso('event-9', 'outro'), iniciarEscritaGoogle(consulta, projetar, '3'));
      expect(consulta.googleEventHtmlLink).toBe('https://calendar.google/novo');
    });

    it('R4-709-18: resultado antigo não vigente preserva a falha mais nova (diagnóstico e número dela)', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consulta, projetar, '1');
      vincular(consulta);
      remarcar(consulta, '18');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, falha, iniciarEscritaGoogle(consulta, projetar, '3'));
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), post)).toBe(false);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: falha, googleResumoSeq: '3' }));
    });

    it('R4-709-19/25: o resumo também é espelhado no JSON legado, sem número, numa só gravação', async () => {
      const consulta = consultaSintetica();
      const gerenciador = gerenciadorSobre(consulta);
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), iniciarEscritaGoogle(consulta, projetar, '1'));
      const sql = gerenciador.query.mock.calls.find(([texto]) => texto.includes('SET google_resumo'))![0] as string;
      expect(sql).toMatch(/notificacoes = \(COALESCE\(notificacoes, '\{\}'::jsonb\) - 'googleCalendarSeq'\) \|\| jsonb_build_object\('googleCalendar', \$3::jsonb\)/);
      expect(sql).toMatch(/payload = \(COALESCE\(payload, '\{\}'::jsonb\) - 'googleCalendarSeq'\) \|\| jsonb_build_object\('googleCalendar', \$3::jsonb\)/);
      expect(sql).not.toMatch(/'googleCalendarSeq',/);
      // O objeto em memória também espelha (um save posterior na mesma transação não volta o JSON anterior).
      const emMemoria = consultaSintetica({ notificacoes: { lembrete: true }, payload: { origem: 'sintetica' } } as Partial<AgendaConsultaOrm>);
      const semEfeito = { query: jest.fn(async () => [[], 0]) } as unknown as Parameters<typeof registrarResultadoGoogle>[0];
      await registrarResultadoGoogle(semEfeito, 'tenant-1', emMemoria, sucesso(), iniciarEscritaGoogle(emMemoria, projetar, '1'));
      expect(emMemoria.notificacoes).toEqual({ lembrete: true, googleCalendar: sucesso() });
      expect(emMemoria.payload).toEqual({ origem: 'sintetica', googleCalendar: sucesso() });
    });

    it('R4-709-21/22: com número gravado, o leitor usa só a coluna; qualquer JSON (save velho, código anterior) é ignorado', () => {
      for (const fonte of [{ googleCalendar: falha }, { googleCalendar: ausente }, { googleCalendar: falha, googleCalendarSeq: '3' }, {}]) {
        const consulta = consultaSintetica({ googleResumo: desatualizado, googleResumoSeq: '3', notificacoes: fonte, payload: fonte } as Partial<AgendaConsultaOrm>);
        expect(resumoGoogleDaConsulta(consulta)).toEqual(desatualizado);
      }
    });

    it('R4-709-23: resultado aceito mais antigo não troca o link gravado por um mais novo; link vazio é preenchido', async () => {
      const consulta = vincular(consultaSintetica());
      const gerenciador = gerenciadorSobre(consulta);
      const a = iniciarEscritaGoogle(consulta, projetar, '1');
      const b = iniciarEscritaGoogle(consulta, projetar, '2');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso('event-1', 'b'), b);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso('event-1', 'a'), a)).toBe(false);
      expect(consulta).toEqual(expect.objectContaining({ googleEventHtmlLink: 'https://calendar.google/b', googleResumoSeq: '2' }));
      // Sem link conhecido, o mesmo evento preenche mesmo sendo mais antigo (não troca valor mais novo).
      const vazio = vincular(consultaSintetica({ googleResumo: sucesso(), googleResumoSeq: '5' } as Partial<AgendaConsultaOrm>));
      vazio.googleEventHtmlLink = undefined;
      await registrarResultadoGoogle(gerenciadorSobre(vazio), 'tenant-1', vazio, sucesso('event-1', 'a'), iniciarEscritaGoogle(vazio, projetar, '4'));
      expect(vazio.googleEventHtmlLink).toBe('https://calendar.google/a');
    });
  });
  describe('R4-709-30/31 (v7)', () => {
    it('R4-709-30: gravar o resumo remove o número que a v5 deixou no JSON (SQL e objeto em memória)', async () => {
      const v5 = { googleCalendar: falha, googleCalendarSeq: '4', lembrete: true };
      const consulta = consultaSintetica({ notificacoes: { ...v5 }, payload: { ...v5 } } as Partial<AgendaConsultaOrm>);
      const semEfeito = { query: jest.fn(async () => [[], 0]) } as unknown as Parameters<typeof registrarResultadoGoogle>[0];
      await registrarResultadoGoogle(semEfeito, 'tenant-1', consulta, sucesso(), iniciarEscritaGoogle(consulta, projetar, '1'));
      for (const json of [consulta.notificacoes, consulta.payload]) {
        expect(json).toEqual({ lembrete: true, googleCalendar: sucesso() });
      }
    });

    it('R4-709-31: consulta legada (sem número) ganha número próprio sob o lock ao corrigir o "evento ausente"', async () => {
      const legado = { googleCalendar: ausente };
      const consulta = vincular(consultaSintetica({ notificacoes: { ...legado }, payload: { ...legado }, googleResumoSeq: '0', googleEscritaSeq: '2' } as Partial<AgendaConsultaOrm>));
      const gerenciador = gerenciadorSobre(consulta);
      expect(await reconhecerVinculoAdotadoGoogle(gerenciador, 'tenant-1', consulta)).toBe(true);
      // Número maior que qualquer escrita já alocada (2), gravado na coluna.
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: desatualizado, googleResumoSeq: '3', googleEscritaSeq: '3' }));
      expect(gerenciador.query.mock.calls[0][0]).toContain('google_escrita_seq = google_escrita_seq + 1');
      // Save com retrato anterior (lembrete) devolve "evento ausente" ao JSON: a leitura continua na correção.
      Object.assign(consulta, { notificacoes: { ...legado }, payload: { ...legado } });
      expect(resumoGoogleDaConsulta(consulta)).toEqual(desatualizado);
    });

    it('R4-709-31: consulta já numerada conserva o número na correção (nenhuma alocação nova)', async () => {
      const consulta = vincular(consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '2', googleEscritaSeq: '5' } as Partial<AgendaConsultaOrm>));
      const gerenciador = gerenciadorSobre(consulta);
      expect(await reconhecerVinculoAdotadoGoogle(gerenciador, 'tenant-1', consulta)).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: desatualizado, googleResumoSeq: '2', googleEscritaSeq: '5' }));
      expect(gerenciador.query.mock.calls.some(([sql]) => sql.includes('google_escrita_seq + 1'))).toBe(false);
    });
  });
  describe('R4-709-38/39 (v9): evidência de evento excluído sob lock', () => {
    const cancelado: ResultadoGoogleCalendar = { sincronizado: false, motivo: 'evento_google_cancelado' };
    const excluida = (sobrescrever: Partial<AgendaConsultaOrm> = {}) =>
      consultaSintetica({ googleResumo: { ...cancelado }, googleResumoSeq: '3', googleEscritaSeq: '3', ...sobrescrever } as Partial<AgendaConsultaOrm>);

    it('R4-709-38: POST sem vínculo deixa de ser vigente quando outra tentativa confirmou a exclusão', () => {
      const consulta = consultaSintetica();
      const post = iniciarEscritaGoogle(consulta, projetar, '2');
      expect(escritaGoogleVigente(consulta, post)).toBe(true);
      Object.assign(consulta, { googleResumo: { ...cancelado }, googleResumoSeq: '3' });
      expect(escritaGoogleVigente(consulta, post)).toBe(false);
    });

    it('R4-709-38: POST sem vínculo deixa de ser vigente quando a consulta ganhou vínculo ou mudou de horário', () => {
      const consulta = consultaSintetica();
      const post = iniciarEscritaGoogle(consulta, projetar, '2');
      expect(escritaGoogleVigente(vincular(consultaSintetica()), post)).toBe(false);
      expect(escritaGoogleVigente(remarcar(consultaSintetica(), '18'), post)).toBe(false);
    });

    it('R4-709-38: sucesso atrasado (número menor) não vincula sobre a exclusão mais nova', async () => {
      const consulta = excluida();
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '2');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, { ...sucesso(), criadoAgora: true } as ResultadoGoogleCalendar, post)).toBe(false);
      expect(consulta.googleEventId).toBeUndefined();
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: cancelado, googleResumoSeq: '3' }));
      expect(gerenciador.query).not.toHaveBeenCalled();
    });

    it('R4-709-43 (v10): recuperação 409 ativa com número maior não substitui a exclusão confirmada', async () => {
      const consulta = excluida();
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '4');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), post)).toBe(false);
      expect(consulta.googleEventId).toBeUndefined();
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: cancelado, googleResumoSeq: '3' }));
      expect(gerenciador.query).not.toHaveBeenCalled();
    });

    it('R4-709-39: exclusão confirmada por escrita mais antiga prevalece sobre "ausente" de remarcação local mais nova', async () => {
      const consulta = remarcar(consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>), '18');
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '2');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, cancelado, post)).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: cancelado, googleResumoSeq: '3' }));
      expect(eventoGoogleExcluido(consulta)).toBe(true);
    });

    it('R4-709-39: exclusão também substitui resumo vazio (consulta legada sem número)', async () => {
      const consulta = remarcar(consultaSintetica({ googleResumoSeq: '0', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>), '18');
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '2');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, cancelado, post)).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: cancelado, googleResumoSeq: '2' }));
    });

    it('R4-709-39: "ausente" de remarcação local (número maior) não apaga a exclusão já gravada', async () => {
      const consulta = remarcar(excluida(), '18');
      const gerenciador = gerenciadorSobre(consulta);
      const remarcacao = iniciarEscritaGoogle(consulta, projetar, '4');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, ausente, remarcacao)).toBe(false);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: cancelado, googleResumoSeq: '3' }));
    });

    it('R4-709-38: falha antes do envio (OAuth) de escrita mais nova não troca a exclusão por falha reprocessável', async () => {
      const consulta = excluida();
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '4');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, falha, post)).toBe(false);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: cancelado, googleResumoSeq: '3' }));
    });

    it('R4-709-39: troca de vínculo prevalece — com vínculo, a exclusão atrasada não é gravada', async () => {
      const consulta = vincular(remarcar(consultaSintetica({ googleResumo: sucesso(), googleResumoSeq: '3' } as Partial<AgendaConsultaOrm>), '18'));
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '2');
      await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, cancelado, post);
      expect(consulta).toEqual(expect.objectContaining({ googleEventId: 'event-1', googleResumo: sucesso() }));
    });

    it('R4-709-39: consulta cancelada no meio não recebe a exclusão (o cancelamento local prevalece)', async () => {
      const consulta = consultaSintetica({ status: 'cancelada', googleResumo: { ...ausente }, googleResumoSeq: '3' } as Partial<AgendaConsultaOrm>);
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '2');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, cancelado, post)).toBe(false);
      expect(consulta.googleResumo).toEqual(ausente);
    });
  });

  describe('R4-709-49 (v11): POST enviado com resposta perdida', () => {
    const incerta = { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO };
    const perdida = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'rede', envioIncerto: true } as ResultadoGoogleCalendar;
    const cancelada = (extra: Partial<AgendaConsultaOrm> = {}) =>
      consultaSintetica({ status: 'cancelada', googleResumo: { ...ausente }, googleResumoSeq: '3', googleEscritaSeq: '3', ...extra } as Partial<AgendaConsultaOrm>);

    it('consulta cancelada sem vínculo: grava a pendência no maior número, sem a marca interna', async () => {
      const consulta = cancelada();
      const gerenciador = gerenciadorSobre(consulta);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, perdida, iniciarEscritaGoogle(consultaSintetica(), projetar, '2'))).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: { ...incerta, envioIncertoEm: expect.any(String), envioIncertoDesde: expect.any(String) }, googleResumoSeq: '3' }));
      expect(Object.keys(JSON.parse(String((gerenciador.query.mock.calls[0] as unknown[][])[1][2])))).not.toContain('envioIncerto');
      expect(envioGoogleIncerto(consulta)).toBe(true);
    });

    it('consulta aberta remarcada no meio: a pendência vale (o id do evento é da consulta, não do horário)', async () => {
      const consulta = remarcar(consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>), '18');
      const gerenciador = gerenciadorSobre(consulta);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, perdida, iniciarEscritaGoogle(consultaSintetica(), projetar, '2'))).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: { ...incerta, envioIncertoEm: expect.any(String), envioIncertoDesde: expect.any(String) }, googleResumoSeq: '3' }));
    });

    it('"ausente" local (sem chamada ao Google) não apaga a pendência; "ausente" conferido no Google apaga', async () => {
      const consulta = cancelada({ googleResumo: { ...incerta } } as Partial<AgendaConsultaOrm>);
      const gerenciador = gerenciadorSobre(consulta);
      const cancelamento = iniciarCancelamentoGoogle(consulta, '4');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, { ...ausente } as ResultadoGoogleCalendar, cancelamento)).toBe(false);
      expect(consulta.googleResumo).toEqual(incerta);
      const conferido = { ...ausente, conferidoNoGoogle: true } as ResultadoGoogleCalendar;
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, conferido, iniciarCancelamentoGoogle(consulta, '5'))).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: ausente, googleResumoSeq: '5' }));
      expect(JSON.stringify(gerenciador.query.mock.calls)).not.toContain('conferidoNoGoogle');
    });

    it('DELETE do evento achado pela conferência vincula a consulta cancelada e grava o sucesso', async () => {
      const consulta = cancelada({ googleResumo: { ...incerta } } as Partial<AgendaConsultaOrm>);
      const gerenciador = gerenciadorSobre(consulta);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, sucesso(), iniciarCancelamentoGoogle(consulta, '4'))).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleEventId: 'event-1', googleResumoSeq: '4' }));
      expect(envioGoogleIncerto(consulta)).toBe(false);
    });

    it('controles — exclusão confirmada, vínculo novo e falha antes do envio não viram pendência', async () => {
      const excluida = cancelada({ googleResumo: { sincronizado: false, motivo: 'evento_google_cancelado' } } as Partial<AgendaConsultaOrm>);
      expect(await registrarResultadoGoogle(gerenciadorSobre(excluida), 'tenant-1', excluida, perdida, iniciarEscritaGoogle(consultaSintetica(), projetar, '2'))).toBe(false);
      const vinculada = vincular(cancelada());
      await registrarResultadoGoogle(gerenciadorSobre(vinculada), 'tenant-1', vinculada, perdida, iniciarEscritaGoogle(consultaSintetica(), projetar, '2'));
      expect(vinculada.googleResumo).not.toEqual(incerta);
      const antes = cancelada();
      const semEnvio = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'oauth' } as ResultadoGoogleCalendar;
      expect(await registrarResultadoGoogle(gerenciadorSobre(antes), 'tenant-1', antes, semEnvio, iniciarEscritaGoogle(consultaSintetica(), projetar, '2'))).toBe(false);
      expect(antes.googleResumo).toEqual(ausente);
      expect(envioGoogleIncerto(vincular(cancelada({ googleResumo: { ...incerta } } as Partial<AgendaConsultaOrm>)))).toBe(false);
    });
  });

  describe('R4-709-53/54 (v12): a pendência de envio incerto só termina com conferência válida', () => {
    const agora = Date.parse('2026-12-16T12:00:00.000Z');
    const minutos = (n: number) => new Date(agora - n * 60_000).toISOString();
    const incertaDesde = (iso: string, inicio: string | null = iso) => ({
      sincronizado: false,
      motivo: 'falha_google_calendar',
      erro: ERRO_EVENTO_GOOGLE_INCERTO,
      envioIncertoEm: iso,
      ...(inicio === null ? {} : { envioIncertoDesde: inicio })
    });
    const perdida = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'rede', envioIncerto: true } as ResultadoGoogleCalendar;
    const comPendencia = (extra: Partial<AgendaConsultaOrm> = {}, desde = minutos(30)) =>
      consultaSintetica({ googleResumo: incertaDesde(desde), googleResumoSeq: '3', googleEscritaSeq: '3', ...extra } as Partial<AgendaConsultaOrm>);
    beforeEach(() => jest.useFakeTimers({ now: agora, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
    afterEach(() => jest.useRealTimers());

    it('novo envio incerto registra o momento do envio (relógio do servidor), sem a marca interna', async () => {
      const consulta = consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>);
      const gerenciador = gerenciadorSobre(consulta);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, perdida, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'))).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: incertaDesde(minutos(0)), googleResumoSeq: '4' }));
      expect(envioGoogleIncerto(consulta)).toBe(true);
    });

    it('R4-709-53: falhas da tentativa atual (OAuth, configuração, superada, leitura inconclusiva) não apagam a pendência', async () => {
      const falhas: Array<[string, ResultadoGoogleCalendar, 'evento' | 'cancelamento']> = [
        ['oauth no POST seguinte', { sincronizado: false, motivo: 'falha_google_calendar', erro: 'HTTP 503 oauth' }, 'evento'],
        ['configuração ausente', { sincronizado: false, motivo: 'configuracao_ausente' }, 'evento'],
        ['POST superado', { sincronizado: false, motivo: 'remarcacao_superada' }, 'evento'],
        ['conferência inconclusiva', { sincronizado: false, motivo: 'falha_google_calendar', erro: 'Evento do Google Calendar nao pertence a consulta.' }, 'cancelamento'],
        ['google indisponível', { sincronizado: false, motivo: 'google_calendar_indisponivel' }, 'cancelamento']
      ];
      for (const [nome, resultado, tipo] of falhas) {
        const consulta = comPendencia(tipo === 'cancelamento' ? { status: 'cancelada' } : {});
        const gerenciador = gerenciadorSobre(consulta);
        const escrita = tipo === 'evento' ? iniciarEscritaGoogle(consultaSintetica(), projetar, '4') : iniciarCancelamentoGoogle(consulta, '4');
        await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, resultado, escrita);
        expect([nome, consulta.googleResumo]).toEqual([nome, incertaDesde(minutos(30))]);
        expect([nome, envioGoogleIncerto(consulta)]).toEqual([nome, true]);
      }
    });

    it('R4-709-54: 404 logo depois do envio incerto é inconclusivo; o mesmo 404 depois da janela encerra', async () => {
      const naoEncontrado = { sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true, eventoNaoEncontrado: true, naoEncontradoEm: minutos(0) } as ResultadoGoogleCalendar;
      const recente = comPendencia({ status: 'cancelada' }, minutos(2));
      expect(await registrarResultadoGoogle(gerenciadorSobre(recente), 'tenant-1', recente, naoEncontrado, iniciarCancelamentoGoogle(recente, '4'))).toBe(false);
      expect(envioGoogleIncerto(recente)).toBe(true);
      const limite = comPendencia({ status: 'cancelada' }, new Date(agora - JANELA_CONFERENCIA_ENVIO_INCERTO_MS + 1).toISOString());
      expect(await registrarResultadoGoogle(gerenciadorSobre(limite), 'tenant-1', limite, naoEncontrado, iniciarCancelamentoGoogle(limite, '4'))).toBe(false);
      const antiga = comPendencia({ status: 'cancelada' }, new Date(agora - JANELA_CONFERENCIA_ENVIO_INCERTO_MS).toISOString());
      const gerenciador = gerenciadorSobre(antiga);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', antiga, naoEncontrado, iniciarCancelamentoGoogle(antiga, '4'))).toBe(true);
      expect(antiga).toEqual(expect.objectContaining({ googleResumo: ausente, googleResumoSeq: '4' }));
      expect(JSON.stringify(gerenciador.query.mock.calls)).not.toContain('eventoNaoEncontrado');
      expect(JSON.stringify(gerenciador.query.mock.calls)).not.toContain('naoEncontradoEm');
    });

    it('R4-709-57: vale o instante em que o 404 foi recebido, não o da gravação', async () => {
      // Envio incerto há 10min01s; o 404 foi recebido aos 9min55s do envio e só é gravado agora.
      const desde = new Date(agora - JANELA_CONFERENCIA_ENVIO_INCERTO_MS - 1_000).toISOString();
      const cedo = { sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true, eventoNaoEncontrado: true,
        naoEncontradoEm: new Date(Date.parse(desde) + JANELA_CONFERENCIA_ENVIO_INCERTO_MS - 5_000).toISOString() } as ResultadoGoogleCalendar;
      const consulta = comPendencia({ status: 'cancelada' }, desde);
      expect(await registrarResultadoGoogle(gerenciadorSobre(consulta), 'tenant-1', consulta, cedo, iniciarCancelamentoGoogle(consulta, '4'))).toBe(false);
      expect(envioGoogleIncerto(consulta)).toBe(true);
      const semInstante = { sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true, eventoNaoEncontrado: true } as ResultadoGoogleCalendar;
      expect(await registrarResultadoGoogle(gerenciadorSobre(consulta), 'tenant-1', consulta, semInstante, iniciarCancelamentoGoogle(consulta, '5'))).toBe(false);
      expect(envioGoogleIncerto(consulta)).toBe(true);
    });

    it('R4-709-54: evento excluído no Google (existe, cancelado) encerra a pendência mesmo dentro da janela', async () => {
      const consulta = comPendencia({ status: 'cancelada' }, minutos(1));
      const conferido = { sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true } as ResultadoGoogleCalendar;
      expect(await registrarResultadoGoogle(gerenciadorSobre(consulta), 'tenant-1', consulta, conferido, iniciarCancelamentoGoogle(consulta, '4'))).toBe(true);
      expect(envioGoogleIncerto(consulta)).toBe(false);
    });

    it('R4-709-54: pendência sem momento registrado (escrita da v11) não fica presa pela janela', async () => {
      const consulta = comPendencia({ status: 'cancelada', googleResumo: { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO } } as Partial<AgendaConsultaOrm>);
      const naoEncontrado = { sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true, eventoNaoEncontrado: true, naoEncontradoEm: minutos(0) } as ResultadoGoogleCalendar;
      expect(await registrarResultadoGoogle(gerenciadorSobre(consulta), 'tenant-1', consulta, naoEncontrado, iniciarCancelamentoGoogle(consulta, '4'))).toBe(true);
      expect(envioGoogleIncerto(consulta)).toBe(false);
    });

    it('R4-709-53: exclusão confirmada pelo Google (POST com 409 de evento cancelado) encerra a pendência', async () => {
      const consulta = comPendencia({}, minutos(1));
      const excluido = { sincronizado: false, motivo: 'evento_google_cancelado' } as ResultadoGoogleCalendar;
      expect(await registrarResultadoGoogle(gerenciadorSobre(consulta), 'tenant-1', consulta, excluido, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'))).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: excluido, googleResumoSeq: '4' }));
      expect(envioGoogleIncerto(consulta)).toBe(false);
    });

    it('controles: sucesso vincula; novo envio incerto renova o momento', async () => {
      const vinculada = comPendencia({ status: 'cancelada' });
      expect(await registrarResultadoGoogle(gerenciadorSobre(vinculada), 'tenant-1', vinculada, sucesso(), iniciarCancelamentoGoogle(vinculada, '4'))).toBe(true);
      expect(vinculada.googleEventId).toBe('event-1');
      const renovada = comPendencia();
      expect(await registrarResultadoGoogle(gerenciadorSobre(renovada), 'tenant-1', renovada, perdida, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'))).toBe(true);
      expect(renovada.googleResumo).toEqual(incertaDesde(minutos(0), minutos(30)));
    });

    it('R4-709-62: novo envio incerto renova só o momento da espera; o início da cobertura fica no primeiro envio pendente', async () => {
      const antiga = comPendencia({}, minutos(120));
      expect(await registrarResultadoGoogle(gerenciadorSobre(antiga), 'tenant-1', antiga, perdida, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'))).toBe(true);
      expect(antiga.googleResumo).toEqual(incertaDesde(minutos(0), minutos(120)));
      for (const resumo of [
        { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO, envioIncertoEm: minutos(30) },
        { ...incertaDesde(minutos(30)), envioIncertoDesde: 'ontem' }
      ]) {
        const semInicio = consultaSintetica({ googleResumo: resumo, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>);
        expect(await registrarResultadoGoogle(gerenciadorSobre(semInicio), 'tenant-1', semInicio, perdida, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'))).toBe(true);
        expect(semInicio.googleResumo).toEqual(incertaDesde(minutos(0), null));
      }
    });

    it('R4-709-65: resultado incerto que chega depois conserva o menor início entre a pendência e o POST dele', async () => {
      // POST A saiu há 3 h e a gravação dele atrasou; o POST B (há 1 h) registrou a pendência primeiro.
      const atrasadoA = { ...perdida, envioIniciadoEm: minutos(180) } as ResultadoGoogleCalendar;
      const deB = comPendencia({}, minutos(60));
      const gerenciador = gerenciadorSobre(deB);
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', deB, atrasadoA, iniciarEscritaGoogle(consultaSintetica(), projetar, '2'))).toBe(true);
      expect(deB.googleResumo).toEqual(incertaDesde(minutos(0), minutos(180)));
      expect(envioIncertoDesdeDaConsulta(deB)).toBe(minutos(180));
      expect(JSON.stringify(gerenciador.query.mock.calls)).not.toContain('envioIniciadoEm');
      // Controle: POST mais novo que o início da pendência não o move.
      const novo = comPendencia({}, minutos(60));
      await registrarResultadoGoogle(gerenciadorSobre(novo), 'tenant-1', novo, { ...perdida, envioIniciadoEm: minutos(5) } as ResultadoGoogleCalendar, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'));
      expect(novo.googleResumo).toEqual(incertaDesde(minutos(0), minutos(60)));
    });

    it('R4-709-65: sem pendência, o início é o instante em que o POST saiu; instante inválido cai no registro', async () => {
      const semPendencia = () => consultaSintetica({ googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>);
      const atrasada = semPendencia();
      await registrarResultadoGoogle(gerenciadorSobre(atrasada), 'tenant-1', atrasada, { ...perdida, envioIniciadoEm: minutos(180) } as ResultadoGoogleCalendar, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'));
      expect(atrasada.googleResumo).toEqual(incertaDesde(minutos(0), minutos(180)));
      for (const invalido of ['ontem', 42, undefined]) {
        const consulta = semPendencia();
        await registrarResultadoGoogle(gerenciadorSobre(consulta), 'tenant-1', consulta, { ...perdida, envioIniciadoEm: invalido } as unknown as ResultadoGoogleCalendar, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'));
        expect([invalido, consulta.googleResumo]).toEqual([invalido, incertaDesde(minutos(0))]);
      }
      // Pendência legada sem início continua sem início: um POST anterior de instante desconhecido segue pendente.
      const legada = consultaSintetica({ googleResumo: { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO, envioIncertoEm: minutos(30) }, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>);
      await registrarResultadoGoogle(gerenciadorSobre(legada), 'tenant-1', legada, { ...perdida, envioIniciadoEm: minutos(180) } as ResultadoGoogleCalendar, iniciarEscritaGoogle(consultaSintetica(), projetar, '4'));
      expect(legada.googleResumo).toEqual(incertaDesde(minutos(0), null));
    });

    it('R4-709-64: conferência que falha depois que outra encerrou a pendência registra o início agora e tem saída', async () => {
      // Corrida: C1 provou a ausência e encerrou a pendência; C2 (número maior) falhou depois. Todo POST incerto
      // anterior já foi conferido, então a cobertura pode começar no registro (a margem de 1 h cobre POST em voo).
      const consulta = consultaSintetica({ status: 'cancelada', googleResumo: { ...ausente }, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>);
      expect(await registrarResultadoGoogle(gerenciadorSobre(consulta), 'tenant-1', consulta, perdida, iniciarCancelamentoGoogle(consulta, '4'))).toBe(true);
      expect(consulta.googleResumo).toEqual(incertaDesde(minutos(0)));
      expect(envioIncertoDesdeDaConsulta(consulta)).toBe(minutos(0));
      jest.setSystemTime(agora + 11 * 60_000);
      const naoEncontrado = {
        sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true, eventoNaoEncontrado: true,
        naoEncontradoEm: new Date(agora + 11 * 60_000).toISOString()
      } as ResultadoGoogleCalendar;
      expect(await registrarResultadoGoogle(gerenciadorSobre(consulta), 'tenant-1', consulta, naoEncontrado, iniciarCancelamentoGoogle(consulta, '5'))).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: ausente, googleResumoSeq: '5' }));
      expect(envioGoogleIncerto(consulta)).toBe(false);
    });
  });

  describe('R4-709-43/44/47 (v10)', () => {
    const cancelado: ResultadoGoogleCalendar = { sincronizado: false, motivo: 'evento_google_cancelado' };
    const superada: ResultadoGoogleCalendar = { sincronizado: false, motivo: 'remarcacao_superada' };
    const pendente = { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_PENDENTE };

    it('R4-709-43: sem vínculo e com exclusão confirmada, nenhum sucesso de escrita sem vínculo vincula (nem com número maior)', async () => {
      for (const seq of ['2', '4', '9']) {
        const consulta = consultaSintetica({ googleResumo: { ...cancelado }, googleResumoSeq: '3', googleEscritaSeq: '9' } as Partial<AgendaConsultaOrm>);
        const gerenciador = gerenciadorSobre(consulta);
        const post = iniciarEscritaGoogle(consultaSintetica(), projetar, seq);
        expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, { ...sucesso(), criadoAgora: true } as ResultadoGoogleCalendar, post)).toBe(false);
        expect(consulta).toEqual(expect.objectContaining({ googleResumo: cancelado, googleResumoSeq: '3' }));
        expect(consulta.googleEventId).toBeUndefined();
      }
    });

    it('R4-709-44: POST superado por remarcação local (sem vínculo) deixa pendência reprocessável no lugar de "ausente"', async () => {
      const consulta = remarcar(consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>), '18');
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '2');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, superada, post)).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: pendente, googleResumoSeq: '3' }));
      expect(consulta.googleEventId).toBeUndefined();
    });

    it('R4-709-44: pendência também substitui resumo vazio, no número do POST', async () => {
      const consulta = remarcar(consultaSintetica({ googleResumoSeq: '0', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>), '18');
      const gerenciador = gerenciadorSobre(consulta);
      const post = iniciarEscritaGoogle(consultaSintetica(), projetar, '2');
      expect(await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, superada, post)).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: pendente, googleResumoSeq: '2' }));
    });

    it('R4-709-44: controles — superada não grava com vínculo, cancelamento, exclusão, PATCH, falha vigente ou sucesso', async () => {
      const casos: Array<[string, AgendaConsultaOrm, boolean]> = [
        ['vinculada', vincular(remarcar(consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '3' } as Partial<AgendaConsultaOrm>), '18')), false],
        ['cancelada', consultaSintetica({ status: 'cancelada', googleResumo: { ...ausente }, googleResumoSeq: '3' } as Partial<AgendaConsultaOrm>), false],
        ['excluida', remarcar(consultaSintetica({ googleResumo: { ...cancelado }, googleResumoSeq: '3' } as Partial<AgendaConsultaOrm>), '18'), false],
        ['falha', remarcar(consultaSintetica({ googleResumo: { ...falha }, googleResumoSeq: '3' } as Partial<AgendaConsultaOrm>), '18'), false],
        ['patch', remarcar(consultaSintetica({ googleResumo: { ...ausente }, googleResumoSeq: '3' } as Partial<AgendaConsultaOrm>), '18'), true]
      ];
      for (const [nome, consulta, patch] of casos) {
        const antes = { ...consulta.googleResumo };
        const gerenciador = gerenciadorSobre(consulta);
        const escrita = patch
          ? iniciarEscritaGoogle(vincular(consultaSintetica()), projetar, '2')
          : iniciarEscritaGoogle(consultaSintetica(), projetar, '2');
        expect([nome, await registrarResultadoGoogle(gerenciador, 'tenant-1', consulta, superada, escrita)]).toEqual([nome, false]);
        expect([nome, consulta.googleResumo]).toEqual([nome, antes]);
      }
      const cancelamento = consultaSintetica({ status: 'cancelada', googleResumo: { ...ausente }, googleResumoSeq: '3' } as Partial<AgendaConsultaOrm>);
      expect(await registrarResultadoGoogle(gerenciadorSobre(cancelamento), 'tenant-1', cancelamento, superada, iniciarCancelamentoGoogle(consultaSintetica(), '2'))).toBe(false);
    });

    it('R4-709-47: importação que adota evento ativo sobre a exclusão troca o aviso por falha reprocessável', async () => {
      const consulta = vincular(consultaSintetica({ googleResumo: { ...cancelado }, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>));
      const gerenciador = gerenciadorSobre(consulta);
      expect(await reconhecerVinculoAdotadoGoogle(gerenciador, 'tenant-1', consulta, { eventoAtivo: true })).toBe(true);
      expect(consulta).toEqual(expect.objectContaining({ googleResumo: desatualizado, googleResumoSeq: '3' }));
    });

    describe('R4-709-42: preparo do cancelamento do evento que um POST vinculou a consulta cancelada', () => {
      function comLock(consulta: AgendaConsultaOrm, statusCicloVida = 'ACTIVE') {
        const gerenciador = gerenciadorSobre(consulta) as unknown as Record<string, unknown>;
        gerenciador.getRepository = (entidade: unknown) => ({
          findOne: async () => (entidade === PacienteOrm ? (statusCicloVida === 'DELETED' ? null : { id: 'paciente-1', statusCicloVida }) : consulta)
        });
        return gerenciador as unknown as Parameters<typeof prepararCancelamentoDoEventoVinculado>[0];
      }
      const cancelada = () => vincular(consultaSintetica({ status: 'cancelada', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>));
      const post = () => iniciarEscritaGoogle(consultaSintetica(), projetar, '2');

      it('consulta cancelada e vinculada ao evento do POST: escrita de cancelamento com número novo, alocado sob o lock', async () => {
        const consulta = cancelada();
        const escrita = await prepararCancelamentoDoEventoVinculado(comLock(consulta), 'tenant-1', 'consulta-1', sucesso(), post());
        expect(escrita).toEqual(expect.objectContaining({ tipo: 'cancelamento', seq: '4', vinculoInicial: { calendarId: 'primary', eventId: 'event-1' } }));
      });

      it.each([
        ['consulta não cancelada', () => vincular(consultaSintetica()), sucesso(), post()],
        ['vínculo de outro evento', cancelada, sucesso('event-2'), post()],
        ['resultado sem sincronização', cancelada, falha, post()],
        ['escrita que partiu com vínculo (PATCH: o cancelamento já propaga o DELETE)', cancelada, sucesso(), iniciarEscritaGoogle(vincular(consultaSintetica()), projetar, '2')],
        ['escrita de cancelamento', cancelada, sucesso(), iniciarCancelamentoGoogle(consultaSintetica(), '2')]
      ] as const)('%s: nenhum cancelamento', async (_caso, montar, resultado, escrita) => {
        const gerenciador = comLock(montar());
        expect(await prepararCancelamentoDoEventoVinculado(gerenciador, 'tenant-1', 'consulta-1', resultado, escrita)).toBeUndefined();
        // Sem número alocado: nenhuma escrita nova.
        expect((gerenciador as unknown as { query: jest.Mock }).query).not.toHaveBeenCalled();
      });

      it('ficha eliminada: nenhum cancelamento', async () => {
        expect(await prepararCancelamentoDoEventoVinculado(comLock(cancelada(), 'DELETED'), 'tenant-1', 'consulta-1', sucesso(), post())).toBeUndefined();
      });
    });

    it('R4-709-47: adoção de evento cancelado mantém a exclusão', async () => {
      const consulta = vincular(consultaSintetica({ googleResumo: { ...cancelado }, googleResumoSeq: '3', googleEscritaSeq: '3' } as Partial<AgendaConsultaOrm>));
      const gerenciador = gerenciadorSobre(consulta);
      expect(await reconhecerVinculoAdotadoGoogle(gerenciador, 'tenant-1', consulta)).toBe(false);
      expect(consulta.googleResumo).toEqual(cancelado);
    });
  });
});
