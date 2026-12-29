# FOOD06 CV-04 fatia 5: apagar os arquivos da ficha eliminada (D10)

- Situação: em revisão. Risco **R4** (PHI, exclusão definitiva, storage clínico).
- Decisão do proprietário: D10, "Arquivos no storage: apagar pelo envio durável da CV-04, depois do `DELETED`".
- Migration **1099** (`pacientes.anexos_conferidos_em`, aditiva), aplicada antes do deploy: a rotina e os alertas de Operações leem a
  coluna. Não depende da 1097 nem da 1098.
- Variável nova `OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA`, desligada por padrão (R4-781-05). Independe das PRs do Google (fatia 3).
- As consultas futuras de ficha em `RETENTION_HELD`, também da fatia 5, ficam para outra PR.

## Por que não há fila

O registro do anexo (`arquivos_midia`) já diz tudo: ficha em `DELETED` e anexo sem a ausência confirmada é o que falta apagar.
`excluido` sozinho não basta: a reserva vencida e o envio recusado ganham esse estado antes de uma exclusão que pode falhar
(R4-781-02). A confirmação fica em `metadados.ausenciaConfirmadaEm`, gravada só por esta rotina.
Uma fila à parte repetiria essa informação, exigiria migration e deixaria de fora as fichas eliminadas antes dela. Sem
confirmação do storage o registro não muda, e a rodada seguinte tenta de novo: a garantia é a mesma do envio durável.

## O que a rotina faz

`ProcessadorAnexosFichaEliminada`, de hora em hora, em toda clínica, inclusive suspensa.

| Situação | O que faz |
| --- | --- |
| Envio não concluído, ou arquivo temporário, de exportação ou administrativo | Apaga |
| Anexo clínico, com o último registro do prontuário há mais de 20 anos | Apaga |
| Anexo clínico, com o último registro há menos de 20 anos ou sem registro com data | **Não apaga.** Conta no log. Vale também para o que já está `excluido`, se um dia foi publicado (R4-781-01) |
| Anexo já `excluido` antes da eliminação, fora da guarda | Confere no storage, apaga se ainda estiver lá e limpa o registro. A data original da exclusão fica |
| Ficha ativa, em `DELETION_PENDING` ou `RETENTION_HELD` | Nada |

- Começa uma hora depois da eliminação: quem já tinha a autorização de envio (5 minutos) ainda pode enviar.
- O prazo é o mesmo cálculo da eliminação (`obterDataUltimoRegistroProntuario`), não a data do arquivo (R4-781-01).
- Só dá o anexo por removido depois que o storage confirma que o arquivo não existe mais. As versões antigas ficam 30 dias no
  bucket (decisão 15).
- O registro perde nome original, hash e os outros metadados. Ficam o tipo, o tamanho, a data da exclusão e a da confirmação.
- Só apaga chave da própria clínica e da própria ficha.
- "Foi publicado" quer dizer: estado `confirmado`, data de confirmação ou chave em `confirmados/`. O estado `excluido` não basta
  para tirar a guarda: antes da conferência por HEAD ele podia ser gravado com o arquivo ainda no storage (R4-781-01).
- Falha do banco numa clínica conta como falha, e a rodada segue para a próxima. Cada passo no banco, inclusive ler a lista de
  clínicas, tem limite de 60 segundos, que conta também a espera por uma conexão livre. A conexão que chega depois do limite volta
  para o conjunto (R4-781-04).
- Cada clínica tem duas etapas, apagar e conferir as cópias, e a falha de uma não impede a outra. Cinco falhas seguidas encerram
  aquele bucket só naquela etapa: um bucket que recusa exclusões ainda pode ser listado. Os outros buckets e as outras clínicas
  seguem (R4-781-04 e 07).
- A rodada para aos 50 minutos, para não passar por cima da próxima. O tempo é conferido antes de cada clínica, arquivo, ficha e
  bucket, e cada chamada ao storage ou leitura do banco recebe o próprio limite (30 e 60 segundos) ou o que resta, o que for menor.
  Só a gravação do que o storage acabou de responder tem os 60 segundos inteiros, para não perder a resposta. Rodada cortada pelo
  tempo termina como incompleta, mesmo na última clínica. A ordem das clínicas muda a cada rodada (R4-781-04).
- A trava por clínica, usada também pela conferência de cópias, tem limite de 30 segundos para conectar, obter e liberar. Uma falha
  aí conta só naquela clínica, e a conexão é derrubada, para a trava cair com a sessão. Vale para todas as rotinas que usam
  `executarPorTenantAtivo` (R4-781-04). A lista de clínicas dessas outras rotinas segue sem limite próprio, como em `main`.
- Cópia em `confirmados/` que nunca virou anexo (o servidor caiu no meio da confirmação) sai pelo `ProcessadorCopiasAnexo`, que
  agora confere também as clínicas suspensas. Continua valendo a conferência de publicação e a janela de 24 horas (R4-781-03).
- **Cópia antiga sem registro (R4-781-07).** Antes de `bcd0d18f`, uma confirmação interrompida deixava em `confirmados/` uma cópia
  que nenhuma tabela conhece. Uma vez por ficha eliminada, 24 horas depois da eliminação, a rotina lista `confirmados/` daquela
  ficha e compara com os anexos e com as tentativas em aberto. O que não tem dono vira uma tentativa a conferir, e quem apaga é o
  `ProcessadorCopiasAnexo`, com a conferência, a repetição e o alerta que já existem. Chave publicada nunca entra. Cópia com menos
  de 24 horas espera a próxima rodada. Lista incompleta conta como falha.
- O que um bucket mostrou vira tentativa mesmo que outro não responda. A ficha só fica conferida numa rodada em que todos
  responderam; até lá, os buckets que já responderam são listados de novo, sem repetir tentativa (R4-781-07).
- Dois processos na mesma ficha não registram a mesma cópia: a ficha é travada, relida e só então a tentativa entra (R4-781-10).
- Toda ficha eliminada entra nessa conferência, inclusive a que não tem nenhum anexo: excluir uma série de fotos tira a linha do
  anexo antes da eliminação. Por isso a marca de feito fica na ficha, em `pacientes.anexos_conferidos_em`. A lista é feita no bucket
  configurado hoje e em todos os que aparecem nos anexos ou nas tentativas da clínica (R4-781-07).
- A tentativa criada assim tem tipo próprio, `midia.copia.ficha_eliminada`. Só a consome a versão que conhece a variável, e só com
  ela ligada; uma versão anterior, no ar durante um deploy ou uma volta, procura `midia.copia.conferir` e não a vê. As tentativas das
  confirmações seguem como antes (R4-781-05).
- Cópia de anexo que continua `pendente` ou `processando` 26 horas depois (24 da janela de escrita atrasada e 2 de folga para a
  repetição) aparece num alerta próprio em Operações. A que falha já aparece na lista de falhas (R4-781-09).
- O log só tem contadores. O da conferência de cópias também: sem clínica e sem a mensagem do erro (R4-781-08). Depois de um dia sem conseguir, aparece um alerta em Operações, só com a contagem.

## Anexo na guarda de 20 anos em ficha eliminada

Desde a #744 um anexo clínico recente leva a ficha a `RETENTION_HELD`, então isso só existe em ficha eliminada antes dela.
Apagar não tem volta e a guarda é obrigação legal; por isso a rotina deixa. Se a contagem no log for maior que zero, o
proprietário decide.

## Limites

- **Condição de ativação (R4-781-05):** a rotina só roda com `OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA=true`, e a chave só é ligada depois
  de conferir a regra do bucket. Apagar um arquivo num bucket com versões só o esconde. Sem a regra que elimina as versões
  ocultas depois de 30 dias, ele continua recuperável. Passo e conferência no `RUNBOOK_PRODUCAO.md`, "Exclusao".
- Precisa do storage configurado no ambiente. Sem ele, a rodada falha, tenta de novo e o alerta aparece.
- A resposta real do Backblaze à conferência ainda precisa ser vista em staging (`RUNBOOK_PRODUCAO.md`, "Exclusao").
- Um bucket antigo do qual a clínica não tem mais nenhum anexo nem tentativa registrada não é conhecido pela rotina. Se o bucket
  de anexos já foi trocado no ambiente, conferir `confirmados/` do antigo antes de ligar a variável.
- **Voltar atrás:** desligar a variável para as exclusões. Voltar a versão do código não exige desfazer a 1099. Desfeita, perde-se só
  o progresso da conferência.
- **Volta para a versão anterior com cópias na fila:** elas esperam, e a versão anterior as mostra no alerta geral de fila parada. A
  purga dela apaga a tentativa que falhou há mais de 90 dias, porque não conhece o tipo. Se a volta durar tanto, limpar
  `pacientes.anexos_conferidos_em` das fichas eliminadas antes de religar a rotina, para a conferência refazer a fila.
- Um envio que leve mais de uma hora cai na regra de 1 dia do prefixo `pendentes/`.
- A ativação do ciclo de vida segue bloqueada por ATV-1..9.

## UX (simulação do agente principal, não independente)

- **Nutricionista:** nenhuma tela muda. O alerta diz que o OctaClin tenta sozinho e quando chamar o suporte. Com a rotina
  desligada, diz que está desligada.
- **Paciente:** nada a fazer; os arquivos saem sem aviso.
