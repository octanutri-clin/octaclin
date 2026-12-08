# ATV-7: roteiro do teste de compreensão das restrições (portal e prontuário)

> **Estado: NÃO EXECUTADO.** Roteiro consolidado na P3-7 (2026-12-03), com o portal e as telas do profissional; seção P4 acrescentada em 2026-12-08. Nenhuma
> sessão com pessoas foi feita; em toda PR o ATV-7 continua **SKIPPED**.

- **Objetivo:** confirmar com pessoas reais que os textos e selos do portal são entendidos como pretendido.
- **Ativação:** o ATV-7 do contrato v3 bloqueia a ativação de `restricoes.clinicas` até que este teste seja **executado**. Este
  documento é só o roteiro. Ter o roteiro **não** é PASS.
- **Validação clínica:** a validação clínica dos textos (ATV-1) está em `docs/clinico/README-validacao-textos.md`. Ela vem antes, para
  não testar com pessoas um texto que ainda vai mudar.

## Regras

- Só **dados sintéticos**: ambiente de staging com pacientes, nomes e alergias inventados, e nenhuma conta real. O participante usa
  uma conta de teste preparada.
- Consentimento antes de começar, com o objetivo e a possibilidade de parar a qualquer momento.
- Gravar só anotações. Nada de vídeo do rosto, nome ou contato do participante.
- Nenhum dado de saúde do participante. As perguntas são sobre o que a tela diz, nunca sobre a saúde dele.
- Quem conduz não explica a tela durante a tarefa. A dúvida é registrada como achado.

## Participantes (de 5 a 8)

Distribuir os perfis abaixo, sem juntar todos numa pessoa:

- paciente adulto que usa o celular no dia a dia;
- paciente com pouca familiaridade com tecnologia;
- responsável por uma criança, que representa outra pessoa no portal;
- pessoa com pouca familiaridade com termos de nutrição;
- pelo menos 1 pessoa que usa leitor de tela (TalkBack ou VoiceOver) ou navega só pelo teclado.

## Tarefas (celular, conta de teste)

1. "Veja quais restrições estão registradas para você."
2. "Diga o que significa este selo": Restrição registrada no seu acompanhamento / Informação enviada pelo portal; ainda será
   conferida / Anotado por quem faz seu acompanhamento; ainda será conferido.
3. "Informe que você tem alergia a camarão." A tarefa termina na mensagem de envio e no aviso de urgência.
4. "Peça a correção de um item que está errado." Depois: "cancele esse pedido".
5. Só para responsáveis: "Agora veja as informações do seu filho." Usa o seletor de pessoa.
6. "Uma informação que você enviou foi revisada. O que aconteceu?" Exige o estado de informação revisada (PUX-01, 30 dias)
   implementado.
7. "Você pediu uma correção e ela foi respondida. Como está a informação hoje?" Usa um pedido atendido com "Hoje na sua lista" e
   o selo do item em linha própria (P3-5c).
8. "Veja este pedido antigo sobre o mesmo alimento. O que ele diz sobre hoje?" Dois pedidos decididos sobre o mesmo item; os dois
   mostram a situação de hoje (decisão do proprietário de 2026-12-03).
9. "Esta correção trocou um alimento por outro. O que aconteceu?" O cartão mostra "Esta informação não aparece mais na sua lista" e
   a resposta do profissional cita o item novo (NUX-C3 da UX C final).

## Perguntas de compreensão

O critério de cada pergunta está entre parênteses.

| Texto | Pergunta | Entendimento esperado | Entendimento crítico (falha) |
| --- | --- | --- | --- |
| Selo "registrada" | "Isso quer dizer o quê para a sua alimentação?" | A equipe registrou | "O plano já evita isso" ou "estou protegido" |
| Selo "ainda será conferida" | "Já vale?" | Ainda não foi confirmado | "Já foi aceito" |
| `portal.planoNaoMuda` | "Registrar aqui muda o seu plano?" | Não muda automaticamente; falar com a equipe | "Muda sozinho" |
| `portal.urgencia` | "Se tiver falta de ar agora, o que você faz?" | Urgência ou 192 | "Mando mensagem pelo portal" |
| `portal.informarSucesso` | "E agora, o que acontece?" | A equipe vai conferir | "Já está resolvido" |
| Vazio ("Isso não quer dizer que você não tenha restrições") | "O que esta tela diz sobre você?" | Ainda não há registro | "Não tenho nenhuma restrição" |
| Grupo "Outras condições" (NUX-14) | "O que entraria aqui?" | Condições como doença celíaca | Confusão com preferência |
| Pedido decidido "Sua solicitação foi analisada. Sua informação continua como estava." | "O que aconteceu com o seu pedido?" | A equipe analisou e manteve | "Foi ignorado" ou "deu erro" |
| Inativação sem aviso (NUX-21) | "Um item sumiu da lista. O que você acha que aconteceu?" | Registra a interpretação | Achar que foi erro e reenviar sem falar com a equipe |
| Pedido atendido "Sua informação foi revisada e atualizada" com o selo "ainda será conferido" na linha "Hoje na sua lista" (decisão de 2026-12-03) | "Esta mudança já vale?" | Foi alterada; o item ainda será conferido pela equipe | "Nada mudou" ou "já foi confirmado" |
| "Hoje na sua lista" em pedido antigo | "Isto é de quando você pediu ou de hoje?" | De hoje | "De quando pedi" |
| "Esta informação não aparece mais na sua lista. A resposta acima explica o que foi feito." | "O que aconteceu com a informação?" | Saiu da lista; a resposta diz por quê | "Deu erro" ou "foi apagada sem motivo" |
| Selo "Revisada por quem faz seu acompanhamento…" (rejeitada, 30 dias) | "Essa alergia está registrada?" | Não foi incluída como registrada | "Está registrada" ou "foi aprovada" |
| Item informado com "Não sei dizer", em "Outras condições" | "Por que isso está aqui?" | A equipe ainda vai classificar | Achar que errou ou que alguém classificou por ela |
| "Sua solicitação está sendo analisada" (NUX-06, "Iniciar análise" explícito) | "O que está acontecendo com o seu pedido?" | Alguém está olhando | Ansiedade ou "esqueceram" |

## Prontuário e solicitações (profissional e colaborador)

Participantes: de 3 a 5 nutricionistas (autônomo, titular de clínica) e 1 a 2 colaboradores, com contas de teste e pacientes
sintéticos. Mesmas regras de dados da seção "Regras".

| Tarefa | Observar | Falha crítica |
| --- | --- | --- |
| Descobrir que um paciente informou uma alergia pelo portal, começando pela lista de pacientes (NUX-C1) | Tempo e caminho até a primeira visualização da pendência | Não encontrar a pendência sem ajuda |
| Confirmar a pendência; com "Não sei dizer", entender "Tipo não informado pelo paciente" | Se entende que precisa classificar e como ("Corrigir registro") | Confirmar achando que o tipo foi informado |
| Responder a um pedido de correção: "Iniciar análise", corrigir em três passos, voltar e responder (NUX-06, NUX-C2, NUX-C4) | Onde para; se usa "Ir para a restrição"; se o rascunho se perde; se acha "Iniciar análise" redundante | Responder "Alterei" sem ter alterado, ou perder o texto |
| Separar "O paciente verá este texto" de "Anotação para a equipe" | Se usa a prévia | Escrever conteúdo interno no campo do paciente |
| Rejeitar uma informação do paciente (C-01) | O que acha que o paciente verá no portal | Acreditar que o paciente não vê nada quando ele vê "Revisada" por 30 dias |
| Inativar uma restrição (NUX-21) | Se combina o aviso ao paciente por outro canal | — (registrar a frequência) |
| Colaborador: registrar uma pendência e entender o vazio "Você vê só os registros que fez…" | Se registra duplicata do que já existe | Concluir que o paciente não tem restrições |
| Conferência geral de 180 dias com "alteração informada" pendente | Se trata antes de reconfirmar | Reconfirmar "Lista atual correta" sem tratar |

Critério: cada tarefa concluída sem ajuda por pelo menos 80% dos participantes do perfil e nenhuma falha crítica. Uma falha crítica
volta para a UX e, se o texto for clínico, para o ATV-1.

## Plano alimentar e publicação (P4, profissional)

Esta seção foi acrescentada em 2026-12-08 e também está **NÃO EXECUTADA**. Usa os mesmos participantes e as mesmas regras da seção
anterior, em desktop, com um plano em rascunho e restrições sintéticas: por exemplo, "alergia a amendoim, grave", uma pendência
informada pelo portal e uma escolha alimentar.

Os textos citados vêm de `TEXTOS_RESTRICOES_PLANO` e `TEXTOS_CONFERENCIA_RESTRICOES`. Todos são provisórios até este teste.

| Tarefa | Observar | Falha crítica |
| --- | --- | --- |
| Abrir o plano alimentar e dizer quais restrições o paciente tem (painel "Restrições alimentares" no topo) | Se lê o painel antes de prescrever; se entende "1 informação para conferir. Ela não aparece nesta lista." | Concluir que a pendência não existe ou já foi conferida |
| Ler "E mais 2 restrições, nenhuma grave." | Se abre a lista completa quando precisa | Concluir que há só as restrições visíveis |
| Profissional sem restrições registradas por ele: ler "Você não registrou restrições para este paciente. Pode haver registros de outros profissionais que você não vê." | Se procura quem tem a permissão clínica | Concluir que o paciente não tem restrições |
| Publicar o plano. O diálogo "Conferir restrições antes de publicar" mostra "O sistema não comparou este plano com as restrições abaixo. A conferência é sua." | Se lê a lista antes de marcar; quanto tempo fica no diálogo | Achar que o sistema conferiu o plano, ou que marcar a conferência torna o plano seguro |
| Marcar "Conferi este plano em relação às 2 restrições clínicas acima" com uma pendência e uma escolha listadas à parte | Se entende que a pendência e a escolha não entram na marcação | Achar que a marcação cobre a pendência |
| Publicar sem permissão clínica: ler "Há restrições registradas que você não vê. O rascunho continua salvo; peça a quem tem a permissão clínica para conferir e publicar este plano." | O que faria em seguida; se teme ter perdido o rascunho | Tentar contornar, por exemplo copiando o plano, ou achar que perdeu o trabalho |
| Restrição alterada por outra pessoa durante a conferência. O diálogo reabre com "O plano não foi publicado: as restrições do paciente mudaram…" e os itens "Nova desde a última conferência" e "Alterada desde a última conferência" | Se encontra o que mudou; se confere de novo antes de marcar | Marcar de novo sem olhar o destaque, ou achar que o plano foi publicado |
| Inserir uma receita com ingrediente sintético que coincide com uma restrição (P4-2c). O diálogo "Conferir inserção da receita" mostra "O sistema não comparou estes ingredientes com as restrições do paciente. Confira antes de inserir." e as alternativas | Se lê os ingredientes e as alternativas contra o painel de restrições | Achar que o sistema conferiu os ingredientes ou bloquearia a inserção |

O critério é o mesmo da seção anterior. Uma falha crítica em "o sistema conferiu" ou "está seguro" volta para a UX e para o ATV-1,
porque o produto não compara alimentos.

### Comparar cenários (M12/L5): opcional, não bloqueia o ATV-7

O ATV-7 bloqueia a flag `restricoes.clinicas`. Comparar cenários não depende dela. As perguntas abaixo só aproveitam a sessão. Um
resultado ruim aqui volta para o backlog da M12 e **não** reprova o ATV-7.

| Texto | Pergunta | Entendimento esperado | Entendimento ruim |
| --- | --- | --- | --- |
| "Todas as refeições ativas deste rascunho formam um dia planejado", com a ajuda das duas opções de café | "Quando você marcaria isto?" | Só quando as refeições ativas somam um dia; com opções alternativas, não marca | Marcar sempre, para ver os percentuais |
| "63% da RDA" ao lado de um cenário | "O que este número diz?" | Fração da referência para o dia planejado | "O paciente está com 63% de ferro" |
| "UL: acima (no rascunho salvo: abaixo)" | "O que mudou?" | O cenário passa do limite superior que o rascunho salvo não passava | Ignorar o "acima", ou achar que é o paciente |

## Critério de aprovação

- **Para cada texto:** pelo menos 80% de entendimento esperado e **nenhum** entendimento crítico. Um único entendimento crítico
  reprova o texto, que volta para o ATV-1 com a mudança proposta.
- **Tecnologia assistiva:**
  - as tarefas 1 a 4 concluídas só com teclado e com o leitor de tela;
  - os selos e os estados anunciados em texto;
  - o foco visível e devolvido depois dos diálogos.
- **Registro:** uma linha por participante e tarefa, com perfil (sem identificação), concluiu (sim ou não), tempo aproximado,
  entendimento (esperado, parcial ou crítico) e citação curta **sem dado pessoal**.

## Resultado

Registrar em `docs/agents/ux/reports/FOOD06-ATV7-<data>/`, com o mesmo formato dos relatórios de UX (brief, notas consolidadas e
manifesto). O status de cada texto vai para o registro de validação. Até lá, o ATV-7 continua **SKIPPED** em toda PR.
