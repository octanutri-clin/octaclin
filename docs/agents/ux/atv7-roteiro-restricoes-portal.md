# ATV-7: roteiro do teste de compreensão das restrições (portal e prontuário)

> **Estado: NÃO EXECUTADO.** Roteiro consolidado na P3-7 (2026-12-03), com o portal e as telas do profissional. Nenhuma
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
