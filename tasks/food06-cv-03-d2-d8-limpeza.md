# CV-03 D2 a D8: limpeza dos dados fora do prontuário na eliminação (R4)

Decisões do proprietário de 2026-12-17 (D2 a D8). Risco: **R4** (PHI/PII, exclusão irreversível, migration). Empilhada
sobre a D1 (#744).

## Fato observado antes da mudança

Quando a ficha chegava a `DELETED`, só a própria ficha e as conversas do portal eram limpas. Perfil cadastral, tarefas,
análises de IA, avisos, mensagens, receitas enviadas, publicações, convites e acompanhantes continuavam no banco.

## O que acontece agora, na mesma transação da eliminação

| Decisão | Efeito |
| --- | --- |
| D2 | Apaga `pacientes_perfis`. |
| D3 | Apaga prioridade e histórico, tarefas de acompanhamento, análise de sentimento e cache de alimento. |
| D4 | Apaga avisos do sino, envios de material, receita compartilhada e entregas, preferência e assinatura push. |
| D5 | Apaga medalhas, participação em desafio, consentimentos e participação em círculo. |
| D6 | Mensagem perde conteúdo, destino, texto do erro e identificador do provedor. Ficam data, canal, status, tipo do evento e destino mascarado. O que ainda não saiu é cancelado. |
| D7 | Apaga posts, comentários, versões e curtidas. A denúncia fica sem evidência nem decisão. |
| D8 | O convite perde e-mail e link; pendente vira revogado. Apaga `acompanhantes`. O vínculo de representação já era revogado e fica. |

Código: `eliminar-dados-ficha.ts`. Qualquer erro desfaz a eliminação inteira. `RETENTION_HELD` não apaga nada disso.

Além do texto das decisões:

- **Post ou comentário ainda citado** por uma denúncia ou pelo comentário de outra pessoa fica como linha vazia, sem
  texto e sem nome, porque a chave estrangeira impede o `DELETE`. A rotina de retenção do piloto a remove depois.
- **Exceção legal vigente** (`hold_ate` no futuro) preserva a evidência daquela denúncia e os dados da própria exceção.
  A decisão da moderação sai mesmo assim (R4-750-02).
- **Recibos do piloto** (`comandos_gamificacao`) da conta eliminada perdem a cópia cifrada do texto.

## Rotas que regravariam o dado

Apagar não basta: rota ou robô que leu a ficha antes gravaria de volta depois. Todas as rotas abaixo agora travam a ficha
antes de gravar e recusam `DELETION_PENDING` (409) e `DELETED` (404):

- cadastro complementar (identificação, contato, fiscal);
- criação e ativação de convite;
- envio de material, avulso e em lote;
- gamificação antiga (medalha, círculo, post, desafio);
- IA (análise, reconhecimento e revisões), conferida de novo depois da chamada externa.

Robôs (automação, lembretes, recálculo diário) ignoram a ficha indisponível. Ação protetiva e recebimento continuam: revogar convite
funciona em `DELETION_PENDING`, e mensagem recebida de ficha em eliminação ou `DELETED` entra como contato desconhecido (regra da `main`, #718).

Quem altera uma mensagem já existente (envio, recibo do WhatsApp, reprocessamento) passa a travar a linha ao ler.

**Mensagem recebida que o WhatsApp entrega de novo (R4-750-01):** a eliminação troca o id do provedor, que traz o telefone
codificado, por uma chave cega (HMAC, com o tenant no cálculo) em `chave_idempotencia`. O webhook consulta o id e a chave.
A repetida também para na clínica em que já existe; antes, seguia para a próxima clínica do mesmo número.

**Entregas simultâneas da mesma mensagem (R4-750-05):** uma por vez, por clínica e id do provedor. A segunda espera a primeira
terminar e então confere: vê a mensagem gravada ou, se a ficha já foi eliminada, a chave cega dela. Não grava de novo.

**Falha já limpa (R4-750-03):** sai da central de Operações, e o reprocessamento responde 404 sem mudar a linha.

**Envio de material em lote (R4-750-04):** trava as fichas em ordem de id, como a reconciliação de tarefas.

**Trava da ficha na eliminação:** passou de `FOR UPDATE` para `FOR NO KEY UPDATE`. Continua bloqueando toda escrita
guardada, mas não a conferência de chave estrangeira. Com a trava antiga, um envio que falha e a eliminação esperariam
um pelo outro.

## Migration 1093

`1720000001093-LimparDadosFichaEliminada` troca o corpo de duas funções de gatilho que proibiam todo `DELETE`
(histórico de prioridade e medalha do piloto). O `DELETE` passa a valer só quando a ficha da linha está `DELETED`.
Não toca em linha, tabela, RLS nem permissão.

O gatilho protege contra acidente, não contra um runtime comprometido: a role runtime também pode mudar o estado da ficha.

**Ordem:** aplicar a 1093 fora de banda, com a role owner, **antes** do deploy. O código anterior funciona com ela. Se o
deploy vier antes, a eliminação de ficha com histórico ou medalha dá erro e nada é apagado.

## Rollback e limite de não reversão

- Código: reverter a PR. As fichas ativas não mudam.
- Schema: o `down` devolve as funções originais. Reverter a migration com o código novo no ar bloqueia a eliminação.
- **Dado apagado não volta.** Só um backup anterior o teria, e o runbook manda reaplicar a eliminação após qualquer restore.

## Validação

`eliminar-dados-ficha.integracao.spec.ts`, em PostgreSQL com o schema das migrations e role runtime sob RLS:

- cada tabela, com vizinho do mesmo círculo e outra clínica intactos;
- guarda vigente, falha no meio, usuário de outra clínica e ida e volta da migration;
- cada rota três vezes: gravando durante a eliminação, em `DELETION_PENDING` e em ficha ativa.

Com as rotas antigas, as corridas falham; com a correção, passam. A prova usa a conexão local; a do CI usa Testcontainers.

Impacto de UX: N/A para nutricionista e paciente. Nenhuma tela muda. As novas recusas usam as respostas 409 e 404 que
as outras rotas da ficha já devolvem.

## Registros do assistente de IA (decisão 13, de 2026-12-24)

- `comandos_ia318` (pedidos de geração e de confirmação) **sai** na mesma transação.
- `proveniencias_ia318` (origem de cada evolução escrita com a IA) **fica** com a evolução: explica como o registro
  clínico foi feito, é protegida contra alteração por gatilho e sai junto com o prontuário (P5).
- Um pedido em andamento não regrava: o serviço só insere com a ficha ativa e travada, e depois apenas atualiza a linha.
- A cota (gerações por 15 minutos) e a reserva (uma por vez, até 2 minutos) contam pela auditoria do pedido, gravada na
  mesma transação e que sobrevive à eliminação. Apagar os comandos não devolve cota nem libera um segundo envio enquanto
  o fornecedor responde (R4-755-01). Efeito aceito: eliminar a ficha logo depois de uma geração já terminada segura uma
  nova geração do mesmo usuário por até 2 minutos.

## Limites conhecidos

- **Fichas já `DELETED`** antes desta mudança não são limpas: a aplicação recusa eliminar de novo. A contagem de
  2026-12-10 deu zero em staging e produção; repetir a contagem do CV-01 antes do deploy.
- Mensagem recebida no WhatsApp sem ficha associada (`paciente_id` nulo) não é alcançada.
- Trocar `CRIPTOGRAFIA_CHAVE_INDICE_HMAC` (ou a chave principal, sem a dedicada) desfaz a chave cega: uma reentrega depois
  disso não seria reconhecida.
- A denúncia mantém o id da ficha eliminada, que já não tem nome.
- Recibos do piloto em nome de profissional seguem o prazo próprio de 90 dias.
- Tabelas com `paciente_id` criadas só por migration não são vistas pelo gate da matriz (D15). `anotacoes_voz`,
  `eventos_timeline` e `metricas_temporais` não têm código que as use e seguem sem decisão.
- Fora desta PR: fila de eventos (D9) e arquivos no storage (D10, `food06-cv-04-fatia5-anexos.md`).
