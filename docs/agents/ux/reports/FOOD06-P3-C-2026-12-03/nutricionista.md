# NUX — persona nutricionista, FOOD06 P3, etapa C final

Transcrição da saída do subagente (papel `octaclin-nutricionista-ux`), com ajustes de formatação e encurtamento editorial de
trechos repetidos. O conteúdo é do revisor; a análise do coordenador está no `consolidado.md`.

## 1. Contexto e limitações

- Persona fictícia; não é validação clínica, jurídica ou normativa, pesquisa com pessoas nem R4.
- Etapa C (fechamento da P3 na P3-7), também D para a P4. Versão `main` em `dd6547cc`.
- Modalidade: só brief textual, sem tela, sem código além dos textos do brief. Estimativas marcadas como estimativa.
- Entradas: papel e brief. Subagente separado; não viu o parecer da persona paciente.
- Limites: flags desligadas, ninguém real usou as telas, ATV-7 e ATV-1 não executados. Testes automatizados mostram comportamento
  programado, não compreensão. Nenhum PII, PHI ou segredo no brief.

## 2. Pontos positivos

- Registrar e confirmar separados em todas as superfícies.
- Correção em três passos segura, dizendo onde parou; sem janela sem restrição válida.
- Pedido do paciente desacoplado da mudança da restrição, com a explicação na tela, situação atual, separação entre texto ao paciente
  e anotação interna, e prévia.
- Texto digitado preservado no 409 e no resultado incerto.
- Conferência de 180 dias com prazo, opções indisponíveis com motivo e orientação sobre "alteração informada".
- Avisos honestos sobre o que o sistema ainda não faz, nos dois lados.
- Papéis da equipe claros (colaborador nunca confirma; acesso inclui pacientes futuros).
- "Hoje na sua lista" fecha o ciclo do pedido.

## 3. Riscos (resumo)

Coerente dentro de cada superfície; os riscos estão na passagem entre superfícies: descobrir a pendência a tempo (NUX-C1), resposta
antes de terminar a correção (NUX-C2), correção por substituição vista como "não aparece mais" (NUX-C3), rascunho só em memória
(NUX-C4), "Revisada" dentro da lista e efeito da rejeição no portal (NUX-C5), restrições ausentes no editor de plano (NUX-C6, P4).

## 4. Achados

### NUX-C1 — Onde o profissional descobre o que o paciente informou (P1, AVALIAR)

- Cenário: Júlia informa "Alergia: camarão" numa terça; Ana, com 40 pacientes, só abre a ficha três semanas depois. Bruno e Carla
  têm o mesmo problema na carteira.
- Comportamento: a pendência só aparece na aba e em "Solicitações do paciente", dentro da ficha; indicador no cabeçalho e contador
  fora da seção estão no BACKLOG; o brief não cita visão de pendências da carteira toda.
- Dificuldade: abrir ficha por ficha (estimativa: 1 a 2 cliques e 1 troca de aba por paciente).
- Tipo: risco plausível que exige teste. A condição NUX-26 não diz se "tela que mostra as pendências" é a aba da ficha ou uma visão
  da carteira.
- Impacto: uma alergia informada pode ficar semanas sem conferência enquanto o paciente acredita que alguém viu.
- Sugestão: o proprietário esclarece o NUX-26; se for só a aba, avaliar antes de ligar a escrita do portal uma lista mínima de
  pacientes da carteira com informação esperando conferência ou pedido aberto, mais antigos primeiro (outra superfície; não reabre o
  indicador do cabeçalho).
- Aceite: com a escrita ligada em teste, listar todos os pacientes da carteira com pendência sem abrir fichas; E2E confere ordem e
  isolamento por tenant e carteira.
- Não bloqueia o fechamento da P3 (flags desligadas); deve bloquear a ativação da escrita do portal se a resposta for "só a aba".

### NUX-C2 — Responder antes de terminar a correção em três passos (P2, AVALIAR, possivelmente JÁ COBERTO)

- Cenário: Ana conclui os passos 1 e 2 da correção pedida por Marcos, é interrompida e responde "Alterei a restrição" antes do passo 3.
- Dificuldade: se a ajuda de coerência não detectar, Marcos lê "revisada e atualizada" e vê o item antigo em "Hoje na sua lista".
- Impacto: resposta contradiz o estado real; risco clínico baixo (a anterior continua valendo).
- Sugestão: confirmar se a ajuda já avisa quando o item do pedido segue ativo e sem mudança; senão, acrescentar aviso.
- Aceite: teste com item do pedido ativo e sem alteração e "Alterei" marcado mostra a ajuda antes do envio.

### NUX-C3 — Correção por substituição aparece como "não aparece mais" (P3, AVALIAR)

- Cenário: correção de "Intolerância: leite" para "Intolerância: lactose" concluída; o item do pedido fica inativo e o cartão mostra
  "Esta informação não aparece mais na sua lista. A resposta acima explica o que foi feito."
- Dificuldade: se a resposta for só "Corrigido.", Júlia pode achar que a intolerância foi removida.
- Diferente da "frase padrão para correção que terminou em remoção" do BACKLOG: aqui terminou em substituição.
- Sugestão: dica no diálogo de resposta quando o item do pedido está inativo e "Alterei" é escolhido: "Se você registrou uma
  restrição nova no lugar, diga qual no texto ao paciente." Sem vínculo novo no backend.
- Aceite: teste da dica, ou no ATV-7 4 de 5 descrevem certo o resultado.

### NUX-C4 — Rascunho da resposta só em memória durante correção longa (P2, AVALIAR)

- Cenário: Ana usa "Ir para a restrição", faz os três passos e precisa ver outra área da ficha, ou a sessão expira.
- Dificuldade: o texto se perde ao sair da seção, recarregar ou cair a sessão; o brief não cita aviso de saída.
- Sugestão: garantir os três passos sem sair da página que guarda o rascunho; aviso ao navegar para fora com rascunho; nada no
  navegador.
- Aceite: E2E de ida e volta com os três passos mantém o rascunho; sair pede confirmação; nada em Web Storage, IndexedDB ou Cache
  Storage.

### NUX-C5 — Rejeitar sem saber o que o paciente verá; "Revisada" dentro da lista (P2, AVALIAR)

- Cenário: Ana rejeita "Alergia: morango" informada por Júlia; por 30 dias Júlia vê o item no grupo "Alergias" com "Revisada…".
- Dificuldade: "Revisada" pode ser lido como "confirmada"; o brief não diz o que o diálogo de rejeição informa sobre o portal.
- Sugestão: linha de efeito no diálogo de rejeição ("O paciente verá este item por 30 dias como 'Revisada', sem a sua
  justificativa. Combine como avisá-lo."); selo "Revisada" como tarefa do ATV-7.
- Aceite: teste do texto do diálogo; no ATV-7, 4 de 5 distinguem rejeitado de confirmado.

### NUX-C6 — Restrições ausentes onde a prescrição acontece (P2, BACKLOG para a P4)

- O aviso "Confira antes de prescrever" fica na aba "Restrições", não no editor de plano; não há atalho do editor para as restrições.
- Sugestão para a P4: acesso de leitura às restrições a partir do editor, com o mesmo aviso e a contagem de pendências (não é alerta
  nem bloqueio).
- Aceite: do editor, um clique até as restrições; contagem igual à da aba.

### JÁ COBERTO

Atestar lista com pendência na conferência de 180 dias; perda de texto em 409 ou incerto; pedido duplicado por erro de rede no portal.

## 5. Observar no ATV-7

1. Selo "ainda será conferido" ao lado da resposta: o paciente vê contradição?
2. "Iniciar análise" explícito (NUX-06): esquecimento, redundância, pedido parado em "aberto".
3. Correção em três passos: conclusão sem ajuda, onde param, resposta antes do passo 3.
4. Ida e volta por "Ir para a restrição" com rascunho.
5. Descoberta da pendência sem indicador no cabeçalho (medir tempo até a primeira visualização).
6. Colaboradora que só vê os próprios registros: frequência de duplicatas.
7. "Tipo não informado pelo paciente": o profissional entende que precisa classificar e como.
8. Compreensão de "Revisada" e "não aparece mais" pelo paciente.
9. Troca de pessoa e "pedido feito por outra pessoa que acompanha {nome}" com leitor de tela real.
10. Inativação sem aviso (NUX-21): os profissionais combinam o aviso por outro canal?

## 6. Perguntas de produto

1. O NUX-26 se cumpre com a aba da ficha ou exige visão da carteira?
2. A P4 inclui acesso às restrições a partir do editor de plano, ou fica para depois do alerta automático?

## 7. Conclusão

Sem P0. Coerente dentro de cada superfície; pode fechar com ressalvas. NUX-C1 (P1, AVALIAR) deve ser resolvido ou esclarecido antes
de ligar a escrita do portal, não necessariamente antes de fechar a P3. NUX-C2, C4 e C5 (P2) pedem verificação ou testes baratos;
NUX-C3 (P3) é opcional; NUX-C6 entra no planejamento da P4.

Chamadas de ferramenta reportadas pelo revisor: 2 leituras (papel e brief) e a entrega.
