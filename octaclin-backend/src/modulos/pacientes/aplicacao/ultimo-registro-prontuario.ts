import type { EntityManager } from 'typeorm';

/**
 * Prazo de guarda do prontuario (Fase 261, decisao de produto LGPD): 20 anos
 * a partir do ultimo registro assistencial. Aproximado em milissegundos por
 * ano de 365.25 dias -- suficiente para uma decisao de reter/eliminar, nao
 * para calculo de calendario civil.
 */
export const PRAZO_RETENCAO_PRONTUARIO_MS = 20 * 365.25 * 24 * 60 * 60 * 1000;

/**
 * Consulta concluída sem data válida do desfecho é anterior a este instante: a `main` já datava todo desfecho em
 * 2026-12-03. É um limite fixo e conservador (R4-744-04): `atualizado_em` avançaria a cada pagamento registrado.
 */
export const LIMITE_CONCLUSAO_SEM_DATA = new Date('2026-12-24T00:00:00.000Z');

const DESFECHO_UTC = '^[12]\\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])T([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(\\.\\d{1,6})?Z$';

/**
 * Data do último registro integrante do prontuário, base do prazo de 20 anos (CV-03 D1). `null` quando a ficha não
 * tem nenhum: aí o prazo não se aplica. Família nova de registro clínico precisa entrar aqui; esquecer uma permite
 * eliminar a ficha antes da hora.
 *
 * Evento com data própria (exame, avaliação, foto, documento, consulta) conta pela mais nova entre o evento e o
 * lançamento: digitar hoje um exame antigo é um registro de hoje (decisão do proprietário de 2026-12-22).
 *
 * Conta o conteúdo clínico, não a mudança administrativa (política de retenção v1; R4-744-04):
 * - conduta e plano entram pelas versões: a publicada, por `publicada_em`; o rascunho, pela última edição. Rascunho
 *   só clonado (`atualizado_em` igual a `criado_em`) não conta, e arquivar o plano preserva a data da edição.
 * - revisar o rascunho do plano é ato clínico: a nutricionista atesta aquele conteúdo, e vale `revisada_em`. As únicas
 *   gravações que avançam `atualizado_em` de um rascunho são a edição e essa revisão.
 * - gestação entra pelo registro e pelas referências; compartilhar, encerrar e reabrir não têm data própria e não contam.
 * - pedido de restrição entra pela criação e pela decisão; colocar em análise e cancelar não contam.
 * - restrição e avaliação só mudam por ato clínico, com revisão gravada: ali vale `atualizado_em`.
 *
 * Consulta conta também pela data em que o desfecho foi lançado (R4-744-03). Data ausente ou impossível no calendário é
 * ignorada antes da conversão (R4-744-05) e, sem nenhuma válida, vale `LIMITE_CONCLUSAO_SEM_DATA`.
 */
export async function obterDataUltimoRegistroProntuario(
  gerenciador: EntityManager,
  tenantId: string,
  pacienteId: string
): Promise<Date | null> {
  const linhas = await gerenciador.query<Array<{ ultimo: string | null }>>(
    `
      select max(data) as ultimo from (
        select max(criado_em) as data from evolucoes_clinicas where tenant_id = $1 and paciente_id = $2
        union all select max(greatest(avaliada_em::timestamptz, criado_em)) from avaliacoes_antropometricas where tenant_id = $1 and paciente_id = $2
        union all select max(greatest(emitido_em, criado_em)) from documentos_emitidos where tenant_id = $1 and paciente_id = $2
        union all select max(greatest(consulta.inicio_em, consulta.criado_em, coalesce(desfecho.data, $3))) from agenda_consultas consulta
          left join lateral (
            select max(case
              when evento->>'registradoEm' !~ '${DESFECHO_UTC}' then null
              when substr(evento->>'registradoEm', 9, 2)::int > extract(day from
                make_date(substr(evento->>'registradoEm', 1, 4)::int, substr(evento->>'registradoEm', 6, 2)::int, 1) + interval '1 month - 1 day') then null
              else (evento->>'registradoEm')::timestamptz end) as data
            from jsonb_array_elements(case when jsonb_typeof(consulta.payload->'historico') = 'array' then consulta.payload->'historico' else '[]'::jsonb end) evento
            where evento->>'acao' = 'desfecho_registrado' and evento->>'status' = 'concluida'
          ) desfecho on true
          where consulta.tenant_id = $1 and consulta.paciente_id = $2 and consulta.status = 'concluida'
        union all select max(greatest(coletada_em::timestamptz, criado_em)) from coletas_exames_laboratoriais where tenant_id = $1 and paciente_id = $2
        union all select max(greatest(capturada_em::timestamptz, criado_em)) from evolucoes_fotograficas where tenant_id = $1 and paciente_id = $2
        union all select max(mensagem.criado_em) from mensagens_portal_paciente mensagem
          inner join conversas_portal_paciente conversa
            on conversa.tenant_id = mensagem.tenant_id and conversa.id = mensagem.conversa_id
          where conversa.tenant_id = $1 and conversa.paciente_id = $2

        union all select max(criado_em) from condutas_terapeuticas where tenant_id = $1 and paciente_id = $2
        union all select max(coalesce(versao.publicada_em, case when versao.atualizado_em > versao.criado_em then versao.atualizado_em end)) from condutas_terapeuticas_versoes versao
          inner join condutas_terapeuticas conduta
            on conduta.tenant_id = versao.tenant_id and conduta.id = versao.conduta_terapeutica_id
          where conduta.tenant_id = $1 and conduta.paciente_id = $2

        union all select max(criado_em) from planos_alimentares where tenant_id = $1 and paciente_id = $2
        union all select max(greatest(coalesce(versao.publicada_em, case when versao.atualizado_em > versao.criado_em then versao.atualizado_em end), versao.revisada_em, escolha.criado_em)) from plano_alimentar_versoes versao
          inner join planos_alimentares plano on plano.tenant_id = versao.tenant_id and plano.id = versao.plano_id
          left join plano_alimentar_escolhas_paciente escolha
            on escolha.tenant_id = versao.tenant_id and escolha.versao_id = versao.id
          where plano.tenant_id = $1 and plano.paciente_id = $2
        union all select max(criado_em) from registros_analises_factuais where tenant_id = $1 and paciente_id = $2

        union all select max(atualizado_em) from restricoes_pacientes where tenant_id = $1 and paciente_id = $2
        union all select max(criado_em) from restricoes_pacientes_revisoes where tenant_id = $1 and paciente_id = $2
        union all select max(atualizado_em) from avaliacoes_restricoes_pacientes where tenant_id = $1 and paciente_id = $2
        union all select max(criado_em) from avaliacoes_restricoes_revisoes where tenant_id = $1 and paciente_id = $2
        union all select max(criado_em) from reconfirmacoes_restricoes where tenant_id = $1 and paciente_id = $2
        union all select max(greatest(criado_em, decidido_em)) from solicitacoes_restricoes_pacientes where tenant_id = $1 and paciente_id = $2

        union all select max(criado_em) from gestacoes_pacientes where tenant_id = $1 and paciente_id = $2
        union all select max(criado_em) from referencias_gestacao where tenant_id = $1 and paciente_id = $2
        union all select max(aceito_em) from consentimentos_gestacao where tenant_id = $1 and paciente_id = $2

        union all select max(greatest(criado_em, finalizado_em)) from respostas_checkin where tenant_id = $1 and paciente_id = $2
        union all select max(registrado_em) from logs_diario_rapido where tenant_id = $1 and paciente_id = $2
        union all select max(confirmado_em) from arquivos_midia
          where tenant_id = $1 and paciente_id = $2 and categoria in ('exame', 'documento', 'foto', 'diario')
      ) registros
    `,
    [tenantId, pacienteId, LIMITE_CONCLUSAO_SEM_DATA]
  );
  const ultimo = linhas[0]?.ultimo ? new Date(linhas[0].ultimo) : null;
  return ultimo && ultimo.getTime() > 0 ? ultimo : null;
}
