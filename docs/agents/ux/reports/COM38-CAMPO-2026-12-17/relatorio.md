# COM38-CAMPO — aviso de variáveis reservadas indica o campo, UX/produto, etapas A e C

## Contexto e execução

- **Escopo autorizado.** Item do backlog P3 aberto na etapa C de COM38
  (`docs/agents/ux/reports/COM38-AC-2026-12-17/relatorio.md`): "o aviso não cita o campo (assunto ou corpo)". O
  proprietário pediu em 2026-12-17 para seguir com esse item ("pode fazer nessa ordem, um por vez").
- **Versão avaliada.** Etapa A sobre `origin/main` `13fbfc4b` (com a #716).
- **Modalidade.** **Fallback sequencial pelo agente principal, não independente.** Foram duas passagens separadas
  (nutricionista, depois paciente), sem subagente.
- **Limitações.**
  - Sem pessoas reais e sem leitor de tela manual.
  - Viewport mobile não foi executado.
  - Não é validação clínica nem R4.

## Proposta avaliada (etapa A)

1. **Campo por variável.** O aviso diz em que campo cada variável está, por exemplo
   `{{idExterno}} (Assunto, Corpo); {{resultadoEnvio}} (Parâmetros do corpo)`.
2. **Ordem dos campos.** É a mesma da tela: Assunto, Parâmetros do corpo, Corpo.
3. **Acessibilidade.** Só os campos que contêm variável reservada ganham `aria-describedby` apontando para o aviso. Antes,
   só o Corpo era ligado, mesmo quando a variável estava no Assunto.
4. **O que não muda.** O aviso continua no mesmo lugar e não bloqueia salvar. No WhatsApp, o Assunto continua fora da
   checagem.

## Nutricionista — parecer separado (simulação sequencial)

Cenário sintético: a nutricionista recebe o aviso, mas não encontra a variável no corpo porque ela está no assunto.

- **NUX-COM38C-01**
  - O nome do campo resolve a busca.
  - Os nomes usados são os rótulos visíveis da tela ("Parâmetros do corpo" com acento no aviso; o rótulo do campo
    segue "Parametros do corpo").
  - Tipo e prioridade: P3.
  - Estado: APROVAR (implementado).
- **NUX-COM38C-02**
  - Problema: o rótulo "Parametros do corpo" sem acento destoa do aviso.
  - Está fora do escopo deste item e vai para o BACKLOG.
  - Tipo e prioridade: P3.

## Paciente — parecer separado (simulação sequencial)

O paciente não usa o editor, mas recebe a mensagem.

- **PUX-COM38C-01**
  - A correção fica mais rápida, então há menos mensagem com lacuna.
  - Sem mudança visível ao paciente.
  - Estado: JÁ COBERTO.

## Etapa C (mesma modalidade)

Evidência: Playwright desktop-chromium, teste "aviso de variáveis reservadas indica em qual campo cada uma está" em
`comunicacoes-templates-iniciais.spec.mjs`, com rotas simuladas e dados sintéticos.

- **RED.** O aviso mostrava `{{idExterno}}.` sem o campo.
- **GREEN, e-mail:**
  - variável só no Assunto: o aviso mostra `{{idExterno}} (Assunto)`, o Assunto é ligado ao aviso e o Corpo não;
  - a mesma variável no Assunto e no Corpo: o aviso mostra `(Assunto, Corpo)`.
- **GREEN, WhatsApp:**
  - o aviso mostra `{{resultadoEnvio}} (Parâmetros do corpo)`, e o campo de parâmetros é ligado ao aviso;
  - o Assunto não conta e não é ligado.

  Isso cobre a lacuna "parâmetros do WhatsApp sem teste" deixada por COM38.
- **Mutação.** Voltar a ligar todos os campos ao aviso faz o teste falhar.
- **Regressão.** 12 testes Playwright das telas de comunicações passaram.

## Decisões e continuidade

| IDs | Decisão humana e referência | Data | Tarefa/PR | Aceite e prova | Próxima revisão |
| --- | --- | --- | --- | --- | --- |
| COM38-CAMPO (escopo) | ACEITA: "pode fazer nessa ordem, um por vez" | 2026-12-17 | esta PR | Playwright, etapa C | — |
| NUX-COM38C-02 | BACKLOG (P3) | 2026-12-17 | — | — | próxima mudança no editor |
