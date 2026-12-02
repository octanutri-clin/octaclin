# Parecer NUX — FOOD06 P3-4b, etapa B

Subagente distinto do runtime desta sessão, com o papel `octaclin-nutricionista-ux` (sha256 `6259b40a…af6d`) e o brief como
únicas entradas (2 leituras de arquivo; nenhuma outra ferramenta), sem ver o parecer da outra persona. Transcrição editorial fiel.

**Contexto e limitações.** Texto renderizado no celular; sem interação, estado visual de rádios e caixas, teclado ou leitor de
tela. Datas conferidas aritmeticamente. Não reabriu Q10, Q2, regra de renovação, recusas do backend nem a janela de 30 dias.

**Pontos positivos.** Atestação honesta; "Pendência mantida" evita ausência falsa; opções indisponíveis com motivo e próximo
passo; consequência mostrada antes de registrar; regra de renovação visível; individual sem confusão de escopo; datas absolutas e
relativas; erros de validação de uma vez; confirmação extra só para ausência; custo de ~5 interações (estimativa).

| ID | Prioridade | Achado | Sugestão / aceite |
| --- | --- | --- | --- |
| NUX-01 | P1 | "Alteração informada" não encaminha o registro da mudança | Mostrar a consequência antes; depois, caminho de um toque para o cadastro; pendência explícita no cartão |
| NUX-02 | P2 | "Venceu" não diz que as restrições confirmadas continuam valendo | Frase explícita no vencido e no "não conferida" |
| NUX-03 | P2 | Dia-limite e fuso ambíguos ("Reconferir até X" e "venceu em X") | Semântica definida e testes de fronteira (D-1, D, D+1) |
| NUX-04 | P2 | Bloqueio por pendentes só aparece dentro do diálogo | Aviso no cartão, atalho e resumo quando nada renova |
| NUX-05 | P2 | "Inative-a antes" pode induzir inativação apressada | Texto que remete à revisão individual, singular/plural |
| NUX-06 | P2 | Individual sem propósito nem consequência por resultado | Linha de propósito ("continua confirmada") e consequências |
| NUX-07 | P2 | Estado desabilitado e acessibilidade não evidenciados | `fieldset`/`legend`, motivo associado, foco no erro; prova automatizada e manual |
| NUX-08 | P2 | Confirmação de ausência ao trocar de opção; ordem das caixas | Zerar ao trocar; atestação genérica antes |
| NUX-09 | P2 | Sucesso e recusa concorrente não evidenciados | Manter preenchimento na recusa; cartão atualizado no sucesso |
| NUX-10 | P3 | Cartão sem autor, meio e resultado da última conferência | Exibir para quem tem a permissão clínica |
| NUX-11 | P3 | Textos: renovação omitida na consequência, caixa alta, placeholder | Revisar textos; placeholder nunca aceito |

**Oportunidades.** Aviso de prazo fora da aba (agenda, editor de plano, lista da equipe); reaproveitar o meio entre global e
individual sem pré-marcar atestação; voltar ao diálogo depois de conferir os pendentes.

**Conclusão.** Sem P0. Um P1 (NUX-01) e P2 resolvíveis com texto e testes, sem mudar regra.
