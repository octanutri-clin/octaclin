# Consolidado — FOOD06 P4-2, etapa A (2026-12-04)

- **Base:** `f8790b27`. Uma instância (nutricionista). **Paciente: N/A** — a proposta só muda a tela do profissional; o portal
  continua mostrando só versões publicadas e não muda nesta fatia.
- **Sem P0.** Quatro P1 (NUX-A1 a A4).

## Fatos conferidos no código pelo coordenador (respondem ao "não avaliado")

- **Existe o momento de enviar ao paciente:** o plano passa por "Revisar" e "Publicar" (`POST :planoId/revisao` e
  `POST :planoId/publicacao`, com pré-condição de revisão). O paciente só vê versões publicadas. Os dois caminhos de alteração (editor
  livre e simulador) passam por essa publicação.
- **A prévia de receita não mostra ingredientes** hoje no diálogo "Simular alteração alimentar" (confirma o risco do NUX-A4).

## Recomendação do coordenador (para decisão do proprietário)

O NUX-A2 muda o desenho: em vez de proteger só o simulador, a P4-2 deve pôr a conferência **na publicação**, que cobre os dois
caminhos com uma marcação por versão (menos clique automático que uma por troca, NUX-A6).

**P4-2 revista — conferência de restrições ao publicar:**
- Ao publicar uma versão de paciente com restrição clínica confirmada ou em reavaliação, o diálogo de publicação mostra a lista
  (graves primeiro), o texto "O sistema não comparou este plano com as restrições abaixo" (NUX-A5) e a marcação "Conferi este plano
  em relação às restrições acima" (NUX-A6). Sem marcar, "Publicar" fica desabilitado com o motivo ligado ao botão (NUX-A10).
- O backend relê as restrições sob lock na publicação e compara com a impressão que a tela conferiu; se mudou, recusa e a tela mostra
  a restrição nova em destaque (NUX-A3).
- Falha ao ler: não publica; "Tentar de novo" recarrega só as restrições (NUX-A8).
- Contagem de "para conferir" com texto que diz que não entra na marcação (NUX-A7).
- Quem só vê o que registrou: aviso genérico de que pode haver registros que não vê (NUX-A1, opção 2); a forma (bloquear ou ciência
  própria) é decisão do proprietário.
- Auditoria da marcação (quem, quando, impressão), sem texto livre.

**Fica para depois:** marcação por alteração no simulador e ingredientes da receita na prévia (NUX-A4, útil mesmo sem gate),
escolhas como linha informativa (NUX-A9).

Modalidade: subagente do runtime com o papel como prompt, mesmo modelo do coordenador, **não independente**; sem tela nem pessoas.

## Decisões do proprietário (2026-12-04)

| Ponto | Decisão |
| --- | --- |
| Onde conferir (A/C, NUX-A2) | **Na publicação** (cobre editor livre e simulador) |
| Sem a permissão clínica (B, NUX-A1) | **Bloquear a publicação** com aviso genérico, sem conteúdo |
| Extras (NUX-A4, NUX-A9) | **Ambos incluídos:** ingredientes da receita na prévia do simulador (P4-2c) e escolhas como linha informativa |

NUX-A3, A5, A6 (no texto da publicação), A7, A8 e A10 entram na P4-2b. A dispensa de marcação para mudança só de porção deixou de
se aplicar (a marcação é por publicação, não por alteração).
