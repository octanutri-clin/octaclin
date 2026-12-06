# Consolidado — FOOD06 M12, etapa A (2026-12-06)

- **Base:** `7fdac80f`. Uma instância (nutricionista). **Paciente: N/A**. A comparação acontece só no editor do profissional e nada é
  gravado nem publicado. O portal continua mostrando só versões publicadas.
- **Sem P0.** Dois P1 (NUX-A-01, NUX-A-02), decididos antes de implementar.

## Respostas do coordenador às perguntas do revisor

- **Total do dia, da refeição ou os dois?** A comparação calcula o plano inteiro (refeições ativas do rascunho). Cada alternativa é
  uma operação localizada (porção, troca ou receita numa refeição). A tela mostra a operação literal no topo (NUX-A-03).
- **A troca preserva as alternativas liberadas do item?** Sim. A operação M04 só muda quantidade, unidade, porção e alimento do item;
  o resto do documento não muda.
- **Validade no tempo?** A comparação vale para a revisão do rascunho. Qualquer mudança no rascunho desatualiza os cenários
  (NUX-A-01), e aplicar exige o fingerprint atual (NUX-A-02).

## Decisões do proprietário (2026-12-06)

| Ponto | Decisão |
| --- | --- |
| Editar outro item com cenários abertos (NUX-A-01) | **Desatualizar**: marcar "desatualizado", bloquear "Aplicar" até "Recalcular todos" |
| Quantidade e entrada | **3 alternativas + original; 2 entradas** ("Adicionar como cenário" em "Simular alteração" e "Inserir receita") |
| Fatias | **M12-1** backend, **M12-2** web, **M12-3** alternativa composta |

Onde cada achado entra:

- **M12-2:** NUX-A-02 (mensagem de conflito e "Recalcular este cenário"), NUX-A-03 (operação literal no topo da coluna, base e
  diferenças com sinal) e NUX-A-04 (energia, macros e maiores diferenças primeiro; micros recolhíveis).
- **BACKLOG:**
  - NUX-A-05: nome editável sem duplicados. A primeira entrega usa "Alternativa N".
  - NUX-A-06: "aplicado via cenário X" no histórico. Exige gravar metadado novo, decisão do proprietário.

Modalidade: subagente do runtime com o papel como prompt, mesmo modelo do coordenador, **não independente**; sem tela nem pessoas.
Não substitui validação clínica nem revisão R4.
