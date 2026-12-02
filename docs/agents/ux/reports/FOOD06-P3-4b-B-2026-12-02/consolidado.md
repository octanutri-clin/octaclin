# Consolidado — FOOD06 P3-4b, etapa B (2026-12-02)

Reconfirmação de 180 dias das restrições (global e individual) e aviso de prazo. Entrada: `brief.md` (texto renderizado no
celular com dados sintéticos). Modalidade: dois subagentes distintos do runtime, cada um com só o próprio papel e o brief; não
independentes do coordenador; sem pessoas, sem leitor de tela real. Não é validação clínica nem R4 (a R4 está na PR).

## Sem P0

## Corrigido nesta PR (com teste)

| Achados | O que mudou | Prova |
| --- | --- | --- |
| NUX-01 / PUX-01 (P1) | A consequência de "Alteração informada" aparece antes de registrar ("Depois, registre ou corrija…"); ao registrar, o anúncio pede o registro e o foco vai para o formulário de restrição | Playwright "UX B (PUX-01)" |
| PUX-03 | A atestação individual nomeia a restrição ("…sobre alergia alimentar: Amendoim por este meio") | unitário e Playwright individual |
| NUX-02 | Vencida: "As restrições confirmadas continuam valendo; reconfira com o paciente"; "não conferida" também diz que as confirmadas continuam valendo | unitário e Playwright de prazo |
| NUX-03 | No dia-limite: "vence hoje"; contagem em dias de calendário UTC, a mesma das datas exibidas | unitário |
| NUX-04 | Resumo no diálogo quando nenhuma opção renova; o cartão já mostrava "N registros ainda aguardam conferência" | Playwright de pendência |
| NUX-05 | Motivo da ausência indisponível remete à revisão da restrição, sem mandar inativar | Playwright global |
| NUX-06 | Individual: "Registra que esta restrição foi perguntada; ela continua confirmada"; consequências por resultado iguais às da global | Playwright individual |
| NUX-07 | Já atendido: `fieldset`/`legend`, motivo por `aria-describedby`, foco no primeiro erro, axe nos diálogos | Playwright (axe e `toHaveAccessibleDescription`) |
| NUX-08 | A declaração de ausência zera ao trocar o resultado; a atestação geral vem antes | Playwright de ausência |
| NUX-09 | 409 mantém o diálogo e recarrega; sucesso recarrega o cartão | Playwright R4 |
| NUX-11 (a), PUX-06 | "…até uma nova reconfirmação que a renove"; "Pendência mantida (… ou a resposta não foi clara)" | textos |

## Verificado no código

O portal mostra só a data da "Última confirmação pela equipe" e a lista vigente; não mostra situação, prazo nem "sem
restrições". A lista vazia já diz "Isso não quer dizer que você não tenha restrições". PUX-04 e PUX-05: N/A nesta fase.

## Decisão do proprietário

- **PUX-02:** registrar quem respondeu (paciente, responsável ou ambos). Exige campo novo no contrato e no backend.
- **NUX-01 (c):** pendência explícita "alteração informada sem restrição registrada" no cartão. Exige leitura nova da última
  reconfirmação.

## BACKLOG

NUX-03 (fuso da clínica em vez de UTC, em todo o prontuário), NUX-10 (autor, meio e resultado da última conferência), NUX-11 (b)
(caixa alta do rótulo, componente compartilhado), oportunidades de aviso de prazo fora da aba e reaproveitar o meio, histórico de
reconfirmações.

## N/A e limites

Paciente: tela da equipe; impacto indireto avaliado. Leitor de tela real e pessoas: SKIPPED (ATV-7).
