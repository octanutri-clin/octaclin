import { randomUUID } from 'crypto';
import type { EntityManager } from 'typeorm';

/**
 * CV-03 D2 a D8 (decisão do proprietário): dados da ficha fora do prontuário que saem quando ela chega a DELETED.
 *
 * Só chamar dentro da transação da eliminação, com a trava `gamificacao317` do tenant, a trava da ficha e a ficha já
 * gravada como DELETED: dois gatilhos (histórico de prioridade e medalha 317) só aceitam o DELETE nesse estado.
 * Qualquer erro aqui desfaz a eliminação inteira. Tabela nova com dado do paciente precisa entrar aqui ou na matriz
 * `tasks/food06-cv-03-matriz-retencao.md`.
 */
export async function eliminarDadosForaDoProntuario(
  gerenciador: EntityManager,
  alvo: { tenantId: string; pacienteId: string; contaEliminadaId?: string; marcadorCifrado: Buffer; chaveMensagemRecebida: (idExterno: string) => string }
): Promise<void> {
  const { tenantId, pacienteId } = alvo;
  const daFicha = [tenantId, pacienteId];

  // Primeiro as mensagens: um envio em andamento segura a linha e, se falhar, ainda grava uma notificação da ficha.
  await limparMensagens(gerenciador, daFicha, alvo.chaveMensagemRecebida);

  // Decisão 13 de 2026-12-24: `comandos_ia318` sai. A origem da evolução (`proveniencias_ia318`) fica com o prontuário.
  await gerenciador.query(
    `delete from entregas_compartilhamento_receita e using compartilhamentos_receita_nutricional c
     where c.tenant_id = $1 and c.paciente_id = $2 and e.tenant_id = c.tenant_id and e.compartilhamento_id = c.id`,
    daFicha
  );
  for (const tabela of [
    'pacientes_perfis',
    'prioridades_acompanhamento_paciente', 'prioridades_acompanhamento_historico', 'acompanhamento_tarefas',
    'ai_sentiment_analysis', 'comandos_ia318', 'food_recognition_cache',
    'notificacoes', 'envios_material_paciente',
    'compartilhamentos_receita_nutricional', 'preferencias_compartilhamento_receita', 'subscriptions_push_paciente',
    'consentimentos_conquistas', 'paciente_badges', 'participacoes_desafio',
    'acompanhantes'
  ]) {
    await gerenciador.query(`delete from ${tabela} where tenant_id = $1 and paciente_id = $2`, daFicha);
  }

  // D8: a linha do convite fica como trilha de quem convidou e quando, sem e-mail e com o link morto.
  await gerenciador.query(
    `update convites_paciente_acesso
     set email_hash = $3, email_criptografado = $4, token_hash = 'eliminado:' || id, payload = '{}'::jsonb,
         revogado_em = case when status = 'pendente' then now() else revogado_em end,
         status = case when status = 'pendente' then 'revogado' else status end
     where tenant_id = $1 and paciente_id = $2`,
    [...daFicha, `eliminado:${randomUUID()}`, alvo.marcadorCifrado]
  );

  await limparComunidade(gerenciador, daFicha);

  if (alvo.contaEliminadaId) {
    // O recibo de cada comando do piloto guarda uma cópia cifrada do texto enviado. A linha fica: impede reexecução.
    await gerenciador.query(
      `update comandos_gamificacao set fingerprint_criptografado = null, resultado_criptografado = null, expirado_em = now()
       where tenant_id = $1 and usuario_id = $2 and expirado_em is null`,
      [tenantId, alvo.contaEliminadaId]
    );
  }
}

/**
 * D6: sai o conteúdo; ficam data, canal, status e destino mascarado, como prova de envio. O payload é refeito por
 * allowlist: o id do WhatsApp (`wamid`) carrega o telefone codificado, e o texto do erro pode citar o destino.
 * Sem o id externo, um recibo tardio do provedor também não encontra mais a mensagem.
 *
 * R4-750-01: a mensagem recebida guarda no lugar do id uma chave cega, que o webhook consulta para recusar a reentrega.
 */
async function limparMensagens(gerenciador: EntityManager, daFicha: string[], chaveMensagemRecebida: (idExterno: string) => string): Promise<void> {
  const mensagens = await gerenciador.query<Array<{ id: string; id_externo: string | null }>>(
    `select id, payload->>'idExterno' as id_externo from mensagens_notificacao
     where tenant_id = $1 and paciente_id = $2 order by id for update`,
    daFicha
  );
  const recebidas = mensagens.filter((mensagem) => mensagem.id_externo);
  // Uma chave por id externo: o índice único de (tenant, chave) recusaria a segunda.
  await gerenciador.query(
    `update mensagens_notificacao m set chave_idempotencia = nova.chave
     from (select distinct on (chave) id, chave from unnest($3::uuid[], $4::text[]) as lista(id, chave) order by chave, id) nova
     where m.tenant_id = $1 and m.paciente_id = $2 and m.id = nova.id and m.chave_idempotencia is null
       and not exists (select 1 from mensagens_notificacao outra where outra.tenant_id = $1 and outra.chave_idempotencia = nova.chave)`,
    [...daFicha, recebidas.map((mensagem) => mensagem.id), recebidas.map((mensagem) => chaveMensagemRecebida(mensagem.id_externo!))]
  );
  await gerenciador.query(
    `update mensagens_notificacao m
     set conteudo_criptografado = null,
         erro = case when m.status in ('pendente', 'processando') or m.erro = 'ficha_indisponivel' then 'ficha_indisponivel' end,
         status = case when m.status in ('pendente', 'processando') then 'cancelado' else m.status end,
         payload = jsonb_strip_nulls(jsonb_build_object(
           'conteudoEliminado', true,
           'direcao', substring(m.payload->>'direcao' from '^[a-z_]{1,20}$'),
           'evento', substring(m.payload->>'evento' from '^[a-z0-9_]+(?:[.][a-z0-9_]+)*$'),
           'destinoMascarado', case
             when d.destino is null then null
             when d.destino ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@.[:space:]]+$' then
               left(d.destino, 1) || '***@' || left(split_part(d.destino, '@', 2), 1) || '***' || substring(d.destino from '[.][^.]+$')
             when d.destino ~ '^[0-9+() .-]+$' and length(d.digitos) >= 10 then '***' || right(d.digitos, 4)
             else '***'
           end
         ))
     from (
       select id, destino, regexp_replace(destino, '[^0-9]', '', 'g') as digitos
       from (
         select id, lower(btrim(coalesce(payload->>'destino', payload->>'remetente', payload->>'contato'))) as destino
         from mensagens_notificacao where tenant_id = $1 and paciente_id = $2
       ) origem
     ) d
     where m.tenant_id = $1 and m.paciente_id = $2 and m.id = d.id`,
    daFicha
  );
}

/**
 * D5 e D7. Apaga curtidas, versões antigas, comentários, posts e participação em círculos. A linha que uma denúncia ou
 * o comentário de outra pessoa ainda referencia (FK) fica como esqueleto, sem texto e sem nome, e sai pela rotina de
 * retenção do piloto (`ServicoRetencaoPiloto`) quando a denúncia ou o comentário vencer.
 *
 * As denúncias que ele fez e as feitas contra ele ficam como trilha de moderação, sem evidência nem decisão. Exceção
 * legal vigente (`hold_ate`) mantém só a evidência daquela denúncia e os dados da própria exceção; a decisão sai (R4-750-02).
 */
async function limparComunidade(gerenciador: EntityManager, daFicha: string[]): Promise<void> {
  const autorDoPost = (alias: string) => `exists (select 1 from posts_comunidade p
    where p.tenant_id = ${alias}.tenant_id and p.id = ${alias}.post_id and p.paciente_id = $2)`;
  const autorDoComentario = (alias: string) => `exists (select 1 from comentarios_comunidade cm
    where cm.tenant_id = ${alias}.tenant_id and cm.id = ${alias}.comentario_id and cm.paciente_id = $2)`;
  const autorDoConteudo = (alias: string) =>
    `(case when ${alias}.comentario_id is null then ${autorDoPost(alias)} else ${autorDoComentario(alias)} end)`;
  const semReferencia = (alias: string, chave: string, tabelas: string[]) => tabelas
    .map((tabela) => `and not exists (select 1 from ${tabela} r where r.${chave} = ${alias}.id)`).join(' ');

  const comandos = [
    `delete from curtidas_comunidade c where c.tenant_id = $1
       and (c.paciente_id = $2 or ${autorDoPost('c')} or ${autorDoComentario('c')})`,
    `update denuncias_comunidade d
     set decisao_criptografada = null,
         evidencia_criptografada = case when d.hold_ate > now() then d.evidencia_criptografada end,
         hold_justificativa_criptografada = case when d.hold_ate > now() then d.hold_justificativa_criptografada end,
         hold_autor_usuario_id = case when d.hold_ate > now() then d.hold_autor_usuario_id end,
         hold_ate = case when d.hold_ate > now() then d.hold_ate end
     where d.tenant_id = $1 and (d.paciente_id = $2 or ${autorDoConteudo('d')})`,
    // O gatilho das versões só libera a exclusão com o prazo vencido.
    `update revisoes_publicacao r set eliminar_em = now() where r.tenant_id = $1 and ${autorDoConteudo('r')}`,
    `delete from revisoes_publicacao r where r.tenant_id = $1 and ${autorDoConteudo('r')}`,
    `update comentarios_comunidade
     set conteudo_criptografado = null, estado = 'excluido', retirado_em = coalesce(retirado_em, now()), eliminar_em = now()
     where tenant_id = $1 and paciente_id = $2`,
    `delete from comentarios_comunidade cm where cm.tenant_id = $1 and cm.paciente_id = $2
       ${semReferencia('cm', 'comentario_id', ['denuncias_comunidade'])}`,
    // Parecer automático do post legado (nota e termos encontrados no texto).
    `delete from moderacoes_post r where r.tenant_id = $1 and ${autorDoPost('r')}`,
    `update posts_comunidade
     set conteudo = '', conteudo_criptografado = null, status = 'excluido', retirado_em = coalesce(retirado_em, now()), eliminar_em = now()
     where tenant_id = $1 and paciente_id = $2`,
    `delete from posts_comunidade p where p.tenant_id = $1 and p.paciente_id = $2
       ${semReferencia('p', 'post_id', ['comentarios_comunidade', 'denuncias_comunidade'])}`,
    `update membros_circulo
     set nome_criptografado = null, revogado_em = coalesce(revogado_em, now()), eliminar_em = now(),
         estado_piloto = case when estado_piloto = 'saiu' then 'saiu' else 'revogado' end
     where tenant_id = $1 and paciente_id = $2`,
    `delete from membros_circulo mb where mb.tenant_id = $1 and mb.paciente_id = $2
       ${['comentarios_comunidade', 'denuncias_comunidade'].map((tabela) => `and not exists (select 1 from ${tabela} r
         where r.tenant_id = mb.tenant_id and r.circulo_id = mb.circulo_id and r.paciente_id = mb.paciente_id)`).join(' ')}`
  ];
  for (const sql of comandos) await gerenciador.query(sql, daFicha);
}
