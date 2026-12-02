# Consolidado UX B — FOOD06 P3-4c (2026-12-02)

Marca "alteração informada sem restrição registrada" na conferência geral. Sem P0 nem P1.

**Paciente: N/A.** O portal não muda nesta fatia: a projeção do portal não recebe a última reconfirmação, e o paciente continua vendo
só a data da última confirmação pela equipe.

## Corrigidos

- **NUX-01:** o texto passou a usar o termo do botão: "registre uma nova reconfirmação".
- **NUX-02 (parte do texto):** "Se você já inativou ou corrigiu a restrição, registre uma nova reconfirmação."
- **NUX-03:** a regra compara instantes, não datas: registro 1 s depois da reconfirmação apaga a marca; 1 s antes, não (teste
  unitário nas duas ordens).
- **NUX-06 (parte):** foco no campo "Tipo" provado no Playwright (desktop e mobile), axe sem violações na marca. Leitor de tela real:
  SKIPPED (ATV-7).

## Decisão do proprietário

- **NUX-02 (desfecho):** depois de inativar ou corrigir uma restrição relatada, qual resultado da nova reconfirmação a equipe usa?
  Hoje "Sem alteração" exige ao menos uma restrição confirmada (regra do backend); a tela não orienta a escolha.

## BACKLOG

- **NUX-04:** lembrete de "registrou tudo o que foi relatado?" depois do primeiro registro.
- **NUX-05:** marca fora da aba (cabeçalho da ficha, editor do plano); junta-se ao NUX-08 da P3 (indicador no cabeçalho).
- **NUX-06:** leitor de tela real (ATV-7).

Modalidade: um subagente distinto do runtime com o papel como prompt, só papel e brief; mesmo modelo do coordenador, não
independente; sem pessoas reais. [Parecer](nutricionista.md).
