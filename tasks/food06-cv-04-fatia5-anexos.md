# FOOD06 CV-04 fatia 5: apagar os arquivos da ficha eliminada (D10)

- Situação: em revisão. Risco **R4** (PHI, exclusão definitiva, storage clínico).
- Decisão do proprietário: D10, "Arquivos no storage: apagar pelo envio durável da CV-04, depois do `DELETED`".
- Sem migration e sem variável nova. Independe das PRs do Google (fatia 3).
- As consultas futuras de ficha em `RETENTION_HELD`, também da fatia 5, ficam para outra PR.

## Por que não há fila

O registro do anexo (`arquivos_midia`) já diz tudo: ficha em `DELETED` e anexo diferente de `excluido` é o que falta apagar.
Uma fila à parte repetiria essa informação, exigiria migration e deixaria de fora as fichas eliminadas antes dela. Sem
confirmação do storage o registro não muda, e a rodada seguinte tenta de novo: a garantia é a mesma do envio durável.

## O que a rotina faz

`ProcessadorAnexosFichaEliminada`, de hora em hora, em toda clínica, inclusive suspensa.

| Situação | O que faz |
| --- | --- |
| Envio não concluído, ou arquivo temporário, de exportação ou administrativo | Apaga |
| Anexo clínico confirmado há mais de 20 anos | Apaga |
| Anexo clínico confirmado há menos de 20 anos | **Não apaga.** Conta no log |
| Anexo já excluído antes da eliminação | Só limpa o registro |
| Ficha ativa, em `DELETION_PENDING` ou `RETENTION_HELD` | Nada |

- Começa uma hora depois da eliminação: quem já tinha a autorização de envio (5 minutos) ainda pode enviar.
- Só marca `excluido` depois que o storage confirma que o arquivo não existe mais. As versões antigas ficam 30 dias no
  bucket (decisão 15).
- O registro perde nome original, hash e metadados. Ficam o tipo, o tamanho e a data da exclusão.
- Só apaga chave da própria clínica e da própria ficha.
- Cinco falhas seguidas param a rodada: o storage deve estar fora. Cada exclusão tem limite de 30 segundos.
- O log só tem contadores. Depois de um dia sem conseguir, aparece um alerta em Operações, só com a contagem.

## Anexo na guarda de 20 anos em ficha eliminada

Desde a #744 um anexo clínico recente leva a ficha a `RETENTION_HELD`, então isso só existe em ficha eliminada antes dela.
Apagar não tem volta e a guarda é obrigação legal; por isso a rotina deixa. Se a contagem no log for maior que zero, o
proprietário decide.

## Limites

- Precisa do storage configurado no ambiente. Sem ele, a rodada falha, tenta de novo e o alerta aparece.
- A resposta real do Backblaze à conferência ainda precisa ser vista em staging (`RUNBOOK_PRODUCAO.md`, "Exclusao").
- Um envio que leve mais de uma hora cai na regra de 1 dia do prefixo `pendentes/`.
- A ativação do ciclo de vida segue bloqueada por ATV-1..9.

## UX (simulação do agente principal, não independente)

- **Nutricionista:** nenhuma tela muda. O alerta diz que o OctaClin tenta sozinho e quando chamar o suporte.
- **Paciente:** nada a fazer; os arquivos saem sem aviso.
