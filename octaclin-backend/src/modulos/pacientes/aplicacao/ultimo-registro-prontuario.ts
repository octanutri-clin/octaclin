import type { EntityManager } from 'typeorm';

/**
 * Data do último registro integrante do prontuário, base do prazo de 20 anos (CV-03 D1). `null` quando a ficha não
 * tem nenhum: aí o prazo não se aplica. Família nova de registro clínico precisa entrar aqui; esquecer uma permite
 * eliminar a ficha antes da hora.
 *
 * Evento com data própria (exame, avaliação, foto, documento, consulta) conta pela mais nova entre o evento e o
 * lançamento: digitar hoje um exame antigo é um registro de hoje (decisão do proprietário de 2026-12-22).
 *
 * Conta o conteúdo clínico, não a mudança administrativa (política de retenção v1): conduta e plano entram pelas
 * versões, então arquivar ou ativar não reinicia o prazo. Restrição e gestação só mudam por ato do profissional ou do
 * paciente e não separam os dois casos: ali vale `atualizado_em`, que só pode estender a guarda.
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
        union all select max(greatest(inicio_em, criado_em)) from agenda_consultas where tenant_id = $1 and paciente_id = $2 and status = 'concluida'
        union all select max(greatest(coletada_em::timestamptz, criado_em)) from coletas_exames_laboratoriais where tenant_id = $1 and paciente_id = $2
        union all select max(greatest(capturada_em::timestamptz, criado_em)) from evolucoes_fotograficas where tenant_id = $1 and paciente_id = $2
        union all select max(mensagem.criado_em) from mensagens_portal_paciente mensagem
          inner join conversas_portal_paciente conversa
            on conversa.tenant_id = mensagem.tenant_id and conversa.id = mensagem.conversa_id
          where conversa.tenant_id = $1 and conversa.paciente_id = $2

        union all select max(criado_em) from condutas_terapeuticas where tenant_id = $1 and paciente_id = $2
        union all select max(versao.atualizado_em) from condutas_terapeuticas_versoes versao
          inner join condutas_terapeuticas conduta
            on conduta.tenant_id = versao.tenant_id and conduta.id = versao.conduta_terapeutica_id
          where conduta.tenant_id = $1 and conduta.paciente_id = $2

        union all select max(criado_em) from planos_alimentares where tenant_id = $1 and paciente_id = $2
        union all select max(greatest(versao.atualizado_em, escolha.criado_em)) from plano_alimentar_versoes versao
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
        union all select max(atualizado_em) from solicitacoes_restricoes_pacientes where tenant_id = $1 and paciente_id = $2

        union all select max(atualizado_em) from gestacoes_pacientes where tenant_id = $1 and paciente_id = $2
        union all select max(criado_em) from referencias_gestacao where tenant_id = $1 and paciente_id = $2
        union all select max(aceito_em) from consentimentos_gestacao where tenant_id = $1 and paciente_id = $2

        union all select max(greatest(criado_em, finalizado_em)) from respostas_checkin where tenant_id = $1 and paciente_id = $2
      ) registros
    `,
    [tenantId, pacienteId]
  );
  const ultimo = linhas[0]?.ultimo ? new Date(linhas[0].ultimo) : null;
  return ultimo && ultimo.getTime() > 0 ? ultimo : null;
}
