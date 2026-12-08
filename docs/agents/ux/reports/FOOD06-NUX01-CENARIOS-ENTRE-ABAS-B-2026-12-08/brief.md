# Brief — FOOD06 NUX-01: cenários sobrevivem à troca de aba (etapa B)

Casos sintéticos. Sem dados reais. Comportamento implementado e testado em navegador (Playwright, desktop e celular).

## Contexto

No editor do plano alimentar, a nutricionista monta até três "cenários" (alternativas não gravadas) e os compara lado a lado
com o rascunho. Aplicar um cenário passa por uma confirmação. A L3 (PR anterior) passou a pedir confirmação antes de descartar
cenários. O proprietário aprovou o NUX-01: manter os cenários ao navegar entre abas do mesmo paciente.

## Regra implementada

1. Rascunho salvo + cenários: trocar para outra aba do prontuário (ex.: "Restrições", "Condutas terapêuticas") não pergunta nada.
   Ao voltar a "Plano alimentar", o editor reabre **o mesmo plano** com os cenários, mas **sem o resultado antigo**: cada um mostra
   "Ainda não calculado." e "Aplicar" fica desabilitado até comparar de novo.
2. Rascunho com alteração não salva + cenários: a troca de aba abre "Sair sem salvar" com o texto "…Os cenários não aplicados
   também serão descartados. Para manter um cenário, aplique-o ao rascunho antes de sair." e os botões "Salvar rascunho e sair",
   "Sair sem salvar" e "Continuar editando". Os dois caminhos de saída descartam os cenários.
3. Sair do paciente (Voltar, agenda, representantes) só com cenários: diálogo "Descartar cenários", com os botões "Descartar
   cenários e sair" e "Continuar comparando".
4. Fechar ou recarregar a página com cenários guardados, mesmo estando em outra aba: o navegador pede confirmação.
5. Trocar de plano com cenários: diálogo "Trocar de plano" (L3, sem mudança).
6. Os cenários ficam só na memória da tela. Nada é gravado nem guardado no navegador.

## Perguntas

- A regra é previsível para quem compara cenários e consulta outra aba no meio?
- Reabrir sem o resultado antigo atrapalha ou protege?
- O caso 2 (descartar cenários junto com o rascunho não salvo) fica claro?
