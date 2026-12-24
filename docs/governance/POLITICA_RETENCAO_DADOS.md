# Política de retenção de dados do OctaClin (v1)

> Norma durável. Versão **v1**, decisão do proprietário em 2026-12-17, enviada como resposta às perguntas D11 a D14
> da CV-03 (`tasks/food06-cv-03-matriz-retencao.md`).
>
> - Este arquivo registra a decisão; não é parecer jurídico redigido pelo agente.
> - Não há registro, neste repositório, de revisão por jurídico externo.
> - O estado atual do código e as lacunas ficam na CV-03, não aqui.
> - **A aprovação desta política não autoriza, por si só, a eliminação de dados existentes em produção.** Cada
>   eliminação, purga ou mudança de prazo vira PR própria, com o procedimento das mudanças críticas do `AGENTS.md`.

## 1. Prontuário

Política padrão: eliminação definitiva do prontuário após 20 anos, contados a partir do último registro clínico,
mediante procedimento controlado e autorizado pelo controlador dos dados.

A Resolução CFN nº 594/2017, art. 3º, VI, e a Lei nº 13.787/2018, art. 6º, permitem a eliminação após esse período,
mas não a tornam obrigatória.

Regras:

- Antes dos 20 anos, o prontuário é preservado integralmente, inclusive quando o paciente pede a exclusão da conta.
- Encerrada a finalidade assistencial, o acesso aos dados preservados fica restrito.
- Após os 20 anos, o prontuário se torna **elegível** para eliminação. Nada é eliminado automaticamente por padrão.
- Antes da eliminação definitiva, deve ser possível exportar o prontuário ou entregá-lo ao paciente.
- Não há eliminação enquanto existir obrigação legal adicional, processo judicial, determinação administrativa ou
  outra justificativa legal documentada.
- Prontuários não são mantidos indefinidamente por padrão.
- Informações estatísticas efetivamente anonimizadas podem ser conservadas, quando houver finalidade legítima definida
  previamente.
- A destinação final do prontuário é registrada formalmente.

A contagem dos 20 anos considera o último registro **integrante do prontuário**. Ela não é reiniciada por acessos,
alterações administrativas, pagamentos ou rotinas automatizadas do sistema.

A exclusão da conta do paciente não se confunde com a eliminação do prontuário.

## 2. Agenda e financeiro

Os dados administrativos, financeiros, fiscais e assistenciais são separados, cada um com sua retenção.

**Agenda administrativa**

- Retenção padrão de até 12 meses após o encerramento do relacionamento com o paciente, se houver necessidade
  administrativa.
- Depois desse período, os registros são eliminados ou anonimizados.
- Informação sem finalidade legítima é eliminada antes.
- Registros que integram a documentação assistencial seguem a regra do prontuário.

**Financeiro**

- Prazo operacional padrão: 6 anos para registros financeiros auxiliares, contados do encerramento do exercício
  correspondente. Isso vale sem prejuízo dos prazos legais específicos e das hipóteses de suspensão ou interrupção
  prescricional.
- Só ficam os campos necessários a obrigações fiscais, contábeis e contratuais e ao exercício regular de direitos:
  - data da transação;
  - valor, forma de pagamento, situação do pagamento e parcelas;
  - estornos e reembolsos;
  - identificador da transação e referência ao documento fiscal;
  - informações contratuais estritamente necessárias;
  - identificação do pagador, só quando necessária para obrigação legal ou exercício regular de direitos.
- O registro financeiro não guarda dados clínicos, diagnósticos, prescrições, observações assistenciais ou informações
  desnecessárias.
- Documentos fiscais e contábeis originais são preservados com a integridade e a identificação exigidas pela
  legislação durante o prazo de guarda de cada um.
- Terminados os prazos e sem pendências, os identificadores pessoais são eliminados. Ficam só as informações
  efetivamente anonimizadas necessárias aos indicadores financeiros.

## 3. Auditoria e tombstone

Retenção padrão de 5 anos para a auditoria geral e para os tombstones de eliminação, observadas as exceções abaixo. A
auditoria sobrevive à eliminação do paciente ou do usuário e não depende do registro original.

**Auditoria**

- A estrutura é append-only, protegida contra alteração e exclusão não autorizadas.
- Não há exclusão em cascata que comprometa a trilha.
- São registrados, conforme o evento, identificadores técnicos, ação, data, horário, origem, responsável e resultado.
- Não são registrados conteúdo clínico, senhas, tokens, credenciais, payloads completos ou dados pessoais
  desnecessários.
- Quando for preciso manter a rastreabilidade, usa-se pseudonimização.
- O acesso à auditoria é restrito por permissão específica.
- A auditoria que integra a documentação clínica, ou que comprova a autoria e a integridade dela, segue o prazo do
  prontuário.

**Tombstone**

O tombstone é o registro mínimo que comprova a eliminação e impede que os dados voltem por restauração, integração ou
reprocessamento.

Campos recomendados:

- identificador técnico pseudonimizado da entidade;
- tenant;
- categoria dos dados eliminados;
- identificador da solicitação de eliminação;
- data da solicitação e data da execução;
- responsável ou processo executor;
- fundamento da eliminação;
- versão da política de retenção;
- resultado da operação.

O tombstone não guarda nome, CPF, e-mail, telefone, conteúdo clínico nem cópia dos dados eliminados, salvo quando um
identificador mínimo for comprovadamente exigido por obrigação legal específica.

Pseudonimização não é anonimização definitiva enquanto houver possibilidade razoável de identificação.

Ao fim dos 5 anos, o tombstone é eliminado ou anonimizado definitivamente, desde que não haja backup recuperável,
obrigação legal ou outra necessidade justificada de preservação.

**Exceções**

| Registro | Retenção |
| --- | --- |
| Incidentes de segurança | Mínimo de 5 anos (Resolução CD/ANPD nº 15/2024) |
| Registros de acesso à aplicação sujeitos ao Marco Civil da Internet | 6 meses |
| Registros sob preservação legal | Até a liberação formal |
| Auditoria integrante do prontuário | Mesmo prazo da documentação clínica |

## 4. Backups e logs dos provedores

Parâmetros operacionais padrão:

| Categoria | Retenção |
| --- | --- |
| Backups e PITR do PostgreSQL | Até 30 dias |
| Snapshots e backups manuais | Até 30 dias, salvo exceção formal |
| Backups externos | Até 30 dias |
| Logs operacionais da aplicação | Até 30 dias |
| Logs de erros e monitoramento | Até 30 dias |
| Logs de depuração | Até 7 dias |
| Cache | Até 24 horas, conforme a finalidade |
| Sessões revogadas | Invalidação imediata |

Regras para backups:

- Backups ficam criptografados, com acesso restrito.
- Backups não servem para consultar operacionalmente dados já eliminados.
- Não é preciso alterar individualmente backups imutáveis a cada eliminação, desde que haja política documentada de
  expiração, restrição de acesso e prevenção de reintrodução.

Em qualquer restauração:

1. Restaurar primeiro em ambiente isolado.
2. Consultar o registro atualizado de eliminações, mantido independentemente do backup restaurado.
3. Reaplicar todas as eliminações e anonimizações posteriores à data do backup.
4. Revalidar as restrições de acesso e a integridade.
5. Só então liberar o ambiente.

O runbook documenta a retenção efetivamente configurada em cada provedor: Neon, Render, Upstash, armazenamento de
arquivos e objetos, monitoramento, comunicação e demais subprocessadores. Quando um provedor tiver retenção maior,
menor ou não configurável, registra-se a limitação, a justificativa, o risco e as medidas compensatórias.

## 5. Regras transversais

Valem para todas as categorias:

- isolamento entre tenants;
- separação entre exclusão de conta, arquivamento, pseudonimização, anonimização e eliminação definitiva;
- preservação legal excepcional (legal hold);
- política de retenção centralizada e versionada (este arquivo);
- processos de expiração idempotentes;
- rastreabilidade das operações de eliminação;
- eliminação de arquivos, anexos, caches e demais cópias abrangidas;
- testes automatizados que impeçam exclusão prematura e reintrodução de dados eliminados;
- possibilidade de prorrogação fundamentada da retenção, quando legalmente necessária;
- proibição de reduzir prazos abaixo dos mínimos legais aplicáveis.

Quando o nutricionista ou o estabelecimento de saúde atua como controlador, as decisões sobre guarda e destinação do
prontuário são dele. Quando o OctaClin atua como operador, ele disponibiliza os mecanismos técnicos para cumprir essas
obrigações, respeitando as instruções legítimas do controlador.

## Histórico

| Versão | Data | Mudança |
| --- | --- | --- |
| v1 | 2026-12-17 | Primeira versão, decisão do proprietário (respostas a D11–D14 da CV-03) |
