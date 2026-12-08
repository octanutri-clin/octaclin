# Parecer nutricionista — FOOD06 NUX-01: cenários entre abas (etapa B)

Transcrição condensada do parecer do subagente. Papel `octaclin-nutricionista-ux`, uma instância, só leu o papel e o `brief.md`,
2 chamadas de ferramenta (leitura). Usa o mesmo modelo do coordenador, então **não é independente**. Sem tela, sem pessoas e sem
validação clínica.

**Pontos positivos:** a regra 1 resolve o caso comum (consultar "Restrições" no meio da comparação) sem diálogo. Não reaproveitar
o resultado antigo protege mais do que atrapalha. O diálogo diz como manter um cenário. A guarda só em memória e a confirmação ao
fechar a página são proporcionais.

| ID | Cenário | Achado | Tipo | Sugestão | Prioridade |
| --- | --- | --- | --- | --- | --- |
| NUX-01 | Três cenários, porção alterada, troca para "Condutas" com "Salvar rascunho e sair" | Descartar os cenários ao salvar contradiz a regra 1 (salvar e depois sair os mantém) | Risco plausível | Manter os cenários ao salvar e trocar de aba; testar | P2 (argumentável P1) |
| NUX-02 | Volta ao plano com três "Ainda não calculado." | Não explica por quê e exige recomparar | Sugestão | Ação única "Comparar novamente" e nota curta | P2 |
| NUX-03 | Restrição nova registrada na outra aba | Não fica claro se o novo cálculo usa os dados atuais | Risco plausível que exige teste | Testar que o novo cálculo reflete a mudança | P2 |
| NUX-04 | Em "Restrições", fecha a página | O aviso do navegador surpreende sem indicação de cenários guardados | Hipótese de fricção | Selo na aba ("Plano alimentar · 2 cenários") | P2 |
| NUX-05 | Diálogo do caso 2 | A consequência fica no meio de um texto longo | Sugestão | Quantificar e destacar | P3 |
| NUX-06 | Sessão expira com cenários abertos | Comportamento não descrito | Risco plausível que exige teste | Definir e comunicar | P3 |

**Conclusão do revisor:** a direção é adequada e não há P0. A prioridade é tornar "Salvar rascunho e sair" coerente com a regra 1.
