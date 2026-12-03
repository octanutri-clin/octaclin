# FOOD06 P3 → P4 — handoff

Registrado em 2026-12-03 (Claude Code), na P3-7. **Reconfirme o estado real no Git e nas PRs antes de continuar.** Este arquivo
descreve o fim da P3; não é fonte de estado de produção.

## Objetivo da P3

Telas web das restrições clínicas, via BFF, para o profissional, o colaborador e o portal (paciente e representante), com as
leituras de backend que faltavam. Plano aprovado em `tasks/food06-p3-plano.md`; registros por fatia em `tasks/food06-p3-*.md`.

## Entregue (PRs mergeadas, conferidas no GitHub em 2026-12-03)

| Fatia | PR | Conteúdo |
| --- | --- | --- |
| P3-1 | #555 | Portal: leitura (seletor, resumo, pedidos), textos por chave, flag da web |
| P3-2 | #558 | Portal: informar, pedir correção ou remoção, cancelar; aviso de urgência (rascunho clínico) |
| P3-0a | #559 | Backend: listagem da equipe, leitura da avaliação, disponibilidade do tenant, marca "não sabia classificar" (NUX-24), F3 corrigido |
| P3-0b | #560 | Backend: candidatos a colaborador, busca de representante por e-mail exato, nomes nas listas |
| P3-6 | #561 | Web: delegação da carteira e "Quem acompanha pelo portal"; NUX-24 na web |
| P3-3 | #562 | Web: aba "Restrições" (lista, registrar, confirmar, rejeitar; visão do colaborador) |
| P3-4a | #565 | Web: reavaliar, inativar em dois passos, "Corrigir registro" em três passos |
| P3-4b | #624 | Web: conferência geral de 180 dias e aviso de prazo |
| P3-4c | #625 | Backend + web: "alteração informada" sem restrição registrada |
| P3-4d | #626 | Web: orientação da reconfirmação depois de tratar a alteração; "Lista atual correta" |
| P3-5 | #627 | Web: "Solicitações do paciente" (listar, iniciar análise, responder) |
| P3-5b | #628 | Web: textos do portal para pedido respondido (PUX-01, PUX-04) |
| P3-5c | #629 | Backend + web: "Hoje na sua lista" no pedido respondido |
| P3-7 | esta PR | Documentação: mapa de rotas, matriz, UX C final, roteiro do ATV-7, este handoff |

Nenhuma fatia fez migration, deploy ou ligou flag. Rotas e permissões: `MAPA_ROTAS_PERMISSOES.md` (seção FOOD06 P3). Riscos e
provas: `MATRIZ_CONFIABILIDADE_TESTES.md` (seções FOOD06 P2 e P3).

## Estado das flags e da ativação

- Web: `OCTACLIN_WEB_RESTRICOES_CLINICAS` (só `true` literal liga), desligada por padrão.
- Backend: `restricoes.clinicas` por tenant, desligada por padrão.
- **Ativação bloqueada** por ATV-1..9 (`tasks/food06-m11-restricoes-contrato-v3.md`) e por decisão explícita do proprietário por
  ambiente. Estado de cada ATV no fim da P3:

| ATV | Estado | O que falta |
| --- | --- | --- |
| ATV-1 validação clínica | Pendente | Textos clínicos do portal (urgência, "não muda o plano", sucesso, "Revisada") e taxonomia; registro em `docs/clinico/` |
| ATV-2 LGPD | Pendente | Matriz de tratamento assinada |
| ATV-3 fluxos sensíveis | Pendente | Auditoria e plano do histórico de questionários |
| ATV-4 regulatório | Pendente | Vigência confirmada em fonte oficial |
| ATV-5 curadoria | Pendente | Responsável e fila |
| ATV-6 representados | Parcial | Vínculos de representação e telas entregues (P2d, P3-6). Não conferido nesta etapa se a regra documentada atende ao critério do contrato v3: conferir antes da ativação |
| ATV-7 compreensão | **Não executado** | Roteiro pronto em `docs/agents/ux/atv7-roteiro-restricoes-portal.md` |
| ATV-8 migrations e flags por ambiente | Pendente | 1083 e 1085 nunca aplicadas em staging ou produção |
| ATV-9 R4 independente e UX B/C | Parcial | UX B por fatia e C final registradas; todas as revisões R4 foram do mesmo modelo, **não independentes** |

## Condições de ativação acumuladas na P3

1. **NUX-26:** a escrita do portal só liga com a tela do profissional que mostra as pendências. Decisão do proprietário
   (2026-12-03): é preciso a lista de pendências da carteira. **Entregue na P3-9** (`tasks/food06-p3-9.md`), atrás das flags; a
   condição fica atendida quando a P3-9 for mergeada e implantada junto com a escrita do portal.
2. ~~**Disponibilidade do portal só consulta a flag da web.**~~ **Corrigido na P3-8** (`tasks/food06-p3-8.md`): o portal agora
   exige a flag da web e a do tenant, como a disponibilidade de equipe. Registro original: `/api/portal/paciente/restricoes/disponibilidade` não pergunta ao
   backend pela flag do tenant (a de equipe pergunta). Com a web ligada e o tenant desligado, o link aparece e a página mostra
   "Não foi possível abrir…" (o backend nega; não há vazamento). Corrigir antes de ligar a web em ambiente com tenants mistos.
3. **Ordem de deploy:** a web com NUX-24 depende do backend da #559 (senão "Não sei dizer" recebe 400). O backend sempre antes.
4. HawkScan nunca rodou nas rotas novas (sem `HAWK_API_KEY` na sessão): fazer antes da ativação.
5. **NUX-B2 da P3-9 (2026-12-03):** sem a concessão `restricoes.confirmar`, o titular vê na aba só o que ele registrou (Q6), e a
   lista de pendências não aparece; as declarações e os pedidos do portal dos pacientes dele ficam sem ninguém que os veja. Só
   ligar a escrita do portal num tenant em que todo titular com pacientes no portal tenha a concessão (ou depois de um aviso à
   clínica, no BACKLOG). **Mitigado na P3-11** (`tasks/food06-p3-11.md`): sem a concessão do responsável, o portal não oferece
   informar nem pedir, mostra o aviso e marca os pendentes; o backend recusa a escrita. A condição continua valendo para que o
   portal ofereça o envio a todos.
6. **Aviso à clínica (NUX-A6 da P3-11, aprovado pelo proprietário em 2026-12-03):** antes de ativar, a clínica precisa ser
   avisada de quais titulares com pacientes no portal estão sem a concessão `restricoes.confirmar` (o aviso em si está no
   BACKLOG; sem ele, esta condição não está atendida).
7. **Textos da P3-11** aprovados pelo proprietário em 2026-12-03; "o quanto antes" segue sujeito à validação clínica (ATV-1,
   ATV-7).

## Pendências e decisões abertas

- **Decisões do proprietário (UX C final):** NUX-C1 (acima); C-01, corrigir o texto do diálogo de rejeição, que diz que a
  informação some do portal quando ela aparece 30 dias como "Revisada" (defeito de texto comprovado; proposta no consolidado);
  NUX-C6, acesso às restrições a partir do editor de plano na P4.
- **Textos clínicos pendentes:** NUX-27 (urgência), PUX-01 da P3-1 (sucesso ao informar), PUX-03 (não muda o plano).
- **Escopo novo aprovado e não implementado:** link de contato configurável (NUX-20, clínica e profissional; desenho em
  `tasks/food06-p3-plano.md`).
- **BACKLOG relevante para a P4** (`docs/agents/ux/BACKLOG.md`): autor das ações; separar as causas do 409; aviso de duplicata;
  indicador no cabeçalho da ficha; aviso ao paciente quando um pedido é decidido; histórico de reconfirmações e de revogados;
  "substituir" atômico no backend e vínculo "correção de"; frase padrão para correção que terminou em remoção ou substituição;
  aviso de saída com rascunho não enviado; campo de reação (NUX-25); alerta de varredura na busca de representante.
- **Riscos aceitos pelo proprietário:** resposta da busca de representante confirma, dentro do tenant, que o e-mail é de conta
  Patient ativa (P3-0b); a conta do paciente e cada representante veem a qual item se referia um pedido decidido feito por outra
  dessas pessoas (P3-5c).

## Fatos novos desta etapa

- A disponibilidade do portal não usa a flag do tenant (item 2 das condições). O achado MÉDIA da R4 da #555 foi corrigido no
  backend (#559) e na disponibilidade de equipe (#561), mas não na do portal.
- O texto `avisoRejeicaoPaciente` contradiz a projeção do portal (C-01).

## Validações desta PR

`pnpm -s test:confiabilidade`, `pnpm -s test:tooling-agentes`, `git diff --check` e `pnpm security:secrets`. Resultados na PR.
Nenhum código mudou; backend, web, Playwright e `test:authz` são NA.

## Próxima ação

1. O proprietário responde as três perguntas do consolidado da UX C (`docs/agents/ux/reports/FOOD06-P3-C-2026-12-03/`).
2. Se aprovado, fatia web curta: texto do diálogo de rejeição (C-01) e disponibilidade do portal consultando o tenant (item 2).
3. Planejamento da P4 com etapa UX A, começando pela etapa D (este handoff, o consolidado da UX C e o BACKLOG).

## Decisões do proprietário depois da P3-7 (2026-12-03)

- **NUX-26 / NUX-C1:** a escrita do portal só liga com uma **lista de pendências da carteira** (não basta a aba da ficha). Fatia
  própria, backend e web, R4: pacientes da carteira com informação esperando conferência ou pedido aberto, só nome, quantidade e
  data da mais antiga, mais antigas primeiro.
- **C-01:** aprovado o texto novo do diálogo de rejeição; aplicado na P3-8 junto com a disponibilidade do portal.
- **NUX-C6:** o acesso às restrições a partir do editor de plano entra na P4, como primeira fatia (painel só de leitura).
- **Ordem aprovada:** P3-8 (fatia curta) → lista de pendências da carteira → reauditoria do painel de maturidade e dos 29
  critérios → P4 (painel de leitura, depois consumo e aplicação controlada) → M12 integrada e lacunas da reauditoria → ATV-8 em
  staging, ATV-7 com pessoas, R4 independente e ativação por ambiente. Em paralelo desde já: pacotes para ATV-1, ATV-2 e ATV-3 e
  registro da evidência de B05 e B06.

## Decisões do proprietário sobre a P3-9 (2026-12-03)

- NUX-A3 e NUX-B1: aplicados na P3-10 (`tasks/food06-p3-10.md`).
- NUX-A4: BACKLOG.
- NUX-B2: fatia própria **antes de qualquer ativação**. O portal só oferece informar e pedir correção ou remoção quando o
  titular do paciente tem a concessão `restricoes.confirmar`. Sem ela, o portal mostra a lista só para leitura e orienta a falar
  com quem faz o acompanhamento, e o backend recusa a escrita. A condição 5 continua valendo como verificação de implantação.
- Ordem: #632 → P3-10 → fatia do NUX-B2 → reauditoria do painel de maturidade e dos 29 critérios.

## Decisões do proprietário sobre a P3-11 (2026-12-03)

- Textos do aviso, da nota dos pendentes e da falha ao enviar: aprovados.
- NUX-A6: aprovado. O aviso à clínica sobre titulares sem a concessão vira condição formal de ativação (condição 6).
