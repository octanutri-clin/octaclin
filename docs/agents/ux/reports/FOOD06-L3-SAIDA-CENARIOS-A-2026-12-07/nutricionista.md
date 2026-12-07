# Parecer nutricionista — FOOD06 L3: sair do editor com cenários (etapa A)

Transcrição condensada do parecer do subagente (papel `octaclin-nutricionista-ux`, uma instância, só o `brief.md`).
Mesmo modelo do coordenador, portanto **não independente**. Sem tela, sem pessoas e sem validação clínica.

**Pontos positivos:** fecha a perda silenciosa de trabalho (NUX-B-2). O texto diz o que se perde e o que não muda ("o rascunho
salvo não muda"). O descarte continua sendo o padrão decidido na M12 etapa A, só que agora é explícito.

| ID | Cenário | Achado | Tipo | Sugestão | Prioridade |
| --- | --- | --- | --- | --- | --- |
| NUX-01 | Nutricionista compara cenários e abre "Restrições" para conferir uma alergia | Ter que descartar para consultar outra aba do mesmo paciente atrapalha a comparação | Sugestão de produto | Manter os cenários ao navegar dentro do mesmo paciente | P2 |
| NUX-02 | Rascunho editado com cenários abertos | "Salvar e sair" pode sugerir que os cenários também são salvos | Risco plausível | "Salvar rascunho e sair" quando há cenários | P2 |
| NUX-03 | Quem quer guardar um cenário | O texto não diz como mantê-lo | Hipótese de fricção | "Para manter um cenário, aplique-o ao rascunho antes de sair." nos diálogos de saída e troca de plano | P2 |
| NUX-04 | Cenário igual ao rascunho | A contagem pode incluir cenários sem diferença | Hipótese | Contar só cenários que diferem do rascunho | P2 |
| NUX-05 | Clique errado na aba ou no plano | Se o estado mudar antes da confirmação, "Continuar" não devolve o trabalho | Risco plausível que exige teste | Interceptar antes de mudar o estado; testar que plano, aba e cenários continuam intactos e que nada volta depois de descartar | P1 |
| NUX-06 | Fechar a aba do navegador | A proteção do navegador precisa valer só com cenários e parar depois de descartar | Risco plausível que exige teste | Testar beforeunload com e sem cenários | P2 |
| NUX-07 | Teclado e leitor de tela | Esc, foco inicial e retorno de foco | Risco plausível que exige teste | Esc = continuar; foco volta ao gatilho; considerar `alertdialog` | P2 |
| NUX-08 | Botão de plano desabilitado por alteração não salva | Não explica por que está desabilitado | Sugestão fora do escopo | Dica no botão desabilitado | P3 |
| NUX-09 | Verbo | O editor usa "Aplicar Alternativa N ao rascunho" | Consistência | Usar "aplicar" também no diálogo | P3 |

**Conclusão do revisor:** favorável, com a condição de cobrir NUX-05 com testes e aplicar os textos de NUX-02 e NUX-03.
