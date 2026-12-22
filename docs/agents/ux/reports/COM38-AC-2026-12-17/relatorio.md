# COM38 — aviso de variáveis reservadas no editor de templates, UX/produto, etapas A e C

## Contexto e execução

- **Escopo autorizado.** Item R4-703-16 / tarefa 38. O proprietário decidiu em 2026-12-15: "aviso no editor em PR
  separada".
  - O que muda: no editor de templates de comunicação, avisar que `{{idExterno}}` e `{{resultadoEnvio}}` saem vazias e
    sugerir `{{referencia}}`.
  - O backend já descarta essas chaves no disparo (R4-703-14/15).
- **Versão avaliada.** Etapa A sobre `origin/main` `7db418bc`. Arquivos e SHA-256:
  - `painel-comunicacoes.tsx`: `39c54a11…`
  - TOML nutricionista: `6259b40a…`
  - TOML paciente: `a40b1ded…`
- **Modalidade.** **Fallback sequencial pelo agente principal, não independente.** Foram duas passagens separadas
  (nutricionista, depois paciente), com as instruções dos TOMLs aplicadas como texto. Não houve seleção nativa de
  papel nem subagente.
- **Evidência.**
  - Etapa A: só o plano e o código.
  - Etapa C: interação executada pelo coordenador em Playwright (tela local com rotas simuladas e dados sintéticos),
    descrita abaixo. As personas não viram imagem.
- **Limitações.**
  - Sem pessoas reais e sem leitor de tela manual.
  - Não é validação clínica nem R4.

## Proposta avaliada (etapa A)

1. **Aviso.** Quando o assunto, o corpo ou os parâmetros do WhatsApp citam `{{idExterno}}` ou `{{resultadoEnvio}}`
   (inclusive com subcaminho, como `{{resultadoEnvio.status}}`), aparece um aviso abaixo do corpo. Ele:
   - lista só as variáveis encontradas;
   - explica que elas ficam vazias na mensagem enviada, porque são reservadas ao registro de envio;
   - sugere `{{referencia}}` para uma referência própria.
2. **Prévia.** A prévia com dados fictícios mostra essas variáveis vazias, como ficarão no envio, em vez de
   "valor de exemplo".
3. **Salvar.** O aviso não impede salvar. O template pode existir por outro motivo, e o backend já protege o envio.
4. **Acessibilidade.** O aviso usa `role="status"` e fica ligado ao corpo por `aria-describedby`.

## Nutricionista — parecer separado (simulação sequencial)

Cenários sintéticos:

- a nutricionista autônoma copia um modelo de e-mail de outro sistema que usava `{{idExterno}}` como número do
  pedido;
- a equipe de clínica edita o aviso de retorno.

**Pontos positivos**

- O aviso aparece no momento da edição, antes do primeiro envio.
- Explica a causa e já dá a alternativa.
- A prévia vazia mostra o resultado real, sem precisar enviar um teste para si mesma.

**Achados**

- **NUX-COM38-01**
  - Problema: o termo "registro de envio" pode não ser claro.
  - Sugestão: uma frase curta, como "o sistema usa esses nomes para registrar o envio".
  - Tipo e prioridade: hipótese de fricção, P3.
  - Aceite: o texto não usa jargão técnico ("provedor", "payload").
- **NUX-COM38-02**
  - Problema: se o aviso só aparecer depois de salvar, ele chega tarde.
  - Tipo e prioridade: risco plausível, P2.
  - Aceite: o aviso aparece enquanto se digita, sem salvar.
- **NUX-COM38-03**
  - Problema: bloquear o salvamento atrapalharia quem mantém um modelo antigo e vai corrigir depois.
  - A proposta já não bloqueia. Estado: JÁ COBERTO.

## Paciente — parecer separado (simulação sequencial)

O paciente não usa o editor. Mesmo assim, o conteúdo chega a ele por e-mail ou WhatsApp, então não é N/A.

Cenário: o paciente recebe "Sua referência: " sem nada depois, e fica em dúvida se houve erro ou golpe.

- **PUX-COM38-01**
  - O aviso e a prévia reduzem a chance de mensagem com lacuna.
  - Não há mudança visível ao paciente além disso.
  - Tipo e prioridade: sugestão de melhoria, P3. Sem pedido adicional.

## Consolidação do coordenador

| ID | Origem | Problema | Tipo | Prioridade | Solução | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| NUX-COM38-01 | Nutricionista | Termo técnico | Hipótese | P3 | Texto: "o sistema usa esses nomes para registrar o envio" | APROVAR (implementado) |
| NUX-COM38-02 | Nutricionista | Aviso tardio | Risco | P2 | Aviso ao digitar | APROVAR (implementado) |
| NUX-COM38-03 | Nutricionista | Bloquear salvar | — | — | Não bloquear | JÁ COBERTO |
| PUX-COM38-01 | Paciente | Mensagem com lacuna | Melhoria | P3 | Coberto pelo aviso e pela prévia | JÁ COBERTO |

APROVAR é recomendação, não decisão humana. As mudanças ficam dentro do escopo que o proprietário já aprovou (aviso
no editor) e não criam regra de produto nova.

## Etapa C (pré-conclusão, mesma modalidade)

Evidência executada pelo coordenador: Playwright desktop-chromium, `comunicacoes-templates-iniciais.spec.mjs`, teste
"editor avisa que variáveis reservadas ao registro de envio saem vazias". Tela local, rotas simuladas, dados sintéticos.

- RED antes da implementação: aviso não encontrado (`toBeVisible` falhou).
- GREEN depois:
  - sem variável reservada, não há aviso;
  - `{{ idExterno }}` no assunto e `{{resultadoEnvio.status}}` no corpo fazem o aviso citar as duas e sugerir
    `{{referencia}}`;
  - o corpo ganha `aria-describedby`;
  - a prévia mostra os valores vazios ("situação: .");
  - trocar o assunto para `{{referencia}}` tira `{{idExterno}}` do aviso;
  - salvar continua funcionando com o aviso visível;
  - com o corpo limpo, o aviso some.
- Regressão: 11 testes Playwright das telas de comunicações passaram.

Reavaliação das personas:

- NUX-COM38-01: atendido. O texto é "o sistema usa esses nomes para registrar o envio", sem "provedor" nem
  "payload".
- NUX-COM38-02: atendido, com o aviso aparecendo ao digitar.
- PUX-COM38-01: sem mudança.
- Novo, nutricionista: o aviso não cita o campo (assunto ou corpo). É P3 e vai para o BACKLOG, sem implementação.

Não executado:

- o caso de parâmetros do WhatsApp na tela (a lógica cobre, mas não há teste Playwright);
- leitor de tela manual;
- viewport mobile.

## Decisões e continuidade

| IDs | Decisão humana e referência | Data | Tarefa/PR | Aceite e prova | Próxima revisão |
| --- | --- | --- | --- | --- | --- |
| COM38 (escopo) | ACEITA: "aviso no editor em PR separada" | 2026-12-15 | tarefa 38 | Playwright, etapa C | — |
| NUX-COM38-01/02 | PENDENTE: dentro do escopo aceito | 2026-12-17 | esta PR | Playwright | — |

## Adendo pós-merge (2026-12-21): R4-716-01/02/03, associação, anúncio e texto do aviso

- **Origem.** Revisão Codex pós-merge da #716, com 3 P3 e nenhum bloqueador.
  - R4-716-01 foi fechado na main pela #719.
  - R4-716-02 e R4-716-03 foram fechados pela #736.
  - A #725 cobria parte do mesmo ponto e foi fechada como substituída.
- **Mudança.**
  - Cada campo (Assunto no e-mail, Corpo, Parâmetros no WhatsApp) aponta para o aviso somente quando o próprio
    campo contém a variável reservada.
  - O aviso fica numa região `role="status"` sempre montada, com `aria-atomic`. Ela começa vazia, recebe o aviso
    e volta a ficar vazia.
  - O aviso indica em que campo está cada referência.
  - O texto agora diz que a referência fica vazia na prévia e que o sistema reserva `idExterno` e `resultadoEnvio`
    no envio. Se o disparo informar uma referência, oriente o uso de `{{referencia}}`.
- **Nutricionista (simulação sequencial do agente principal, não independente).**
  - A tela continua igual. O aviso só fica mais preciso sobre onde está o problema e quando ele aparece (na prévia
    ou no envio).
  - Salvar não é bloqueado.
  - Quem usa leitor de tela ouve o aviso inteiro ao voltar ao campo que tem a variável. Sem fricção nova.
- **Paciente.** N/A. O editor de templates é uma tela da clínica, e o texto enviado ao paciente não muda.
- **Evidência (Codex, no SHA `c22546da`).**
  - Playwright desktop e mobile, com rotas e dados sintéticos.
  - RED: 4 falhas antes da correção.
  - GREEN: 30 testes, incluindo o gate axe.
- **Limite.** Não houve teste manual com leitor de tela. A prova verifica o DOM, o foco e o reflow no Chromium.
