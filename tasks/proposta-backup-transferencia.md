# Proposta: backup diário sem repetir o catálogo de alimentos

- Situação: **opção A aceita pelo proprietário em 2026-12-23**. Implementação na #749, sobre a #724, desligada por padrão. Alertas: #748.
- Data: 2026-12-23. Risco: **R4** (backup e restore de produção). Implementar sobre a #724, que altera os mesmos arquivos.

## Causa do desligamento

O plano Free do Neon permite 5 GB de transferência por mês. O backup diário consome tudo em 22 dias.

| Evidência | Valor |
| --- | --- |
| Transferência da produção em dezembro | 5.500.023.484 bytes |
| Backups concluídos em dezembro | 22, ou 250 MB cada |
| Catálogo de alimentos em disco (medido no staging) | 52 MB |
| O mesmo catálogo em texto, como o `pg_dump` o transfere | 262 MB |
| Backups concluídos em outubro e em novembro | 22 e 22; depois só falhas |
| Erro da execução de 30/11 | `exceeded the quota` |

O catálogo tem 10.693 alimentos públicos (USDA, IBGE e TACO). Cerca de 217 MB são o registro original do USDA, que o código usa
para ler os micronutrientes. É dado público, sem tenant nem paciente, e só muda em importação.

Novembro ficou sem backup de 23 a 30, e outubro de 24 a 31, além de 19 a 21. Só o log de 30/11 foi lido; as demais falhas têm o
mesmo padrão.

## Por que ninguém foi avisado

- **Backup:** ao receber a falha de 30/11, o próprio passo que abre a issue de alerta falhou. Nenhuma issue de backup foi aberta.
- **Saúde da produção:** o monitor falhou em todas as execuções agendadas lidas, desde 17/11, inclusive com o banco no ar. Ele
  exige situação geral `ok`, e ela fica `degradado` enquanto o ClamAV não está configurado. A issue #234 está aberta desde
  12/09, então uma queda real não gera aviso novo.
- **Correção proposta, em PR própria (R3):** abrir a issue de backup de forma confiável e separar indisponibilidade real (banco,
  migrations, Redis, site) de degradação conhecida, sem esconder a falta do antimalware.

## Opções

| Opção | Transferência por mês | Observação |
| --- | --- | --- |
| A. Completo aos domingos e no dia 1º; nos outros dias, tudo menos o catálogo | cerca de 1,5 GB | recomendada |
| B. Plano Launch | 7,5 GB de 500 GB | sem mudança no backup; custo mensal |
| C. Enxugar o registro original do USDA | cerca de 1 GB, a confirmar | mexe em catálogo imutável com hash e em migration |
| D. Backup dia sim, dia não | cerca de 4 GB | piora a perda máxima de 24 para 48 horas; descartada |

**Recomendação: A.** Os dados de pacientes e clínicas continuam copiados todos os dias.

## Desenho da opção A

1. Antes do dump, calcular no servidor a impressão do catálogo: contagem e hash dos `hash_registro`. Transfere poucos bytes.
2. Fazer dump **completo**, com cópia em `weekly/`, no domingo, no dia 1º, em execução manual com restore ou se a impressão diferir da do último completo.
   Sem completo válido e verificado no B2, também fazer completo.
3. Nos demais dias, `pg_dump --exclude-table-data=public.alimentos_composicao`.
4. Todo objeto leva nos metadados o tipo, a impressão do catálogo e, no parcial, a chave e o SHA-256 do completo de que depende.
5. O completo precisa durar mais que os parciais que dependem dele. O parcial aponta para a cópia semanal ou mensal, não para a
   diária. O inventário acusa parcial sem o completo.
6. Restore do parcial, nesta ordem: estrutura do parcial, catálogo do completo, dados do parcial, índices e gatilhos do parcial.
7. O teste semanal passa a restaurar também um parcial, comparando a impressão do catálogo além do manifesto atual.
8. Alerta quando o backup falhar, com o motivo, sem URL nem credencial.

## Ensaio local (PostgreSQL 16 descartável, dados sintéticos)

- Transferência em texto: 21,4 MB completo, 7,7 KB sem o catálogo.
- Restaurar só o parcial **falha** por chave estrangeira. O runbook precisa deixar o passo 6 explícito.
- Restaurar na ordem do passo 6: contagens, hash do catálogo, chave estrangeira e gatilho iguais à origem.
- SKIPPED: ensaio com o dump real e PostgreSQL 18. A produção está desligada; fica como gate antes de ativar.

## Riscos e rollback

- O parcial depende de outro arquivo. Mitigação: itens 2, 4, 5 e 7.
- Tabela grande nova volta a encher a cota. Mitigação: registrar o tamanho do dump em cada execução e avisar acima de um limite.
- Rollback: uma variável do workflow volta a fazer o completo todos os dias.

## Limites

- Não religa a produção agora. O banco volta na virada do mês ou com a troca de plano.
- As demais tabelas da produção não foram medidas; no staging, a segunda maior tem menos de 1 MB.
- Exportações e uso normal também contam na cota e crescem com as clínicas. Para uso real, o plano pago continua recomendado.
