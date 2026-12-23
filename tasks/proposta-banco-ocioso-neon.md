# Proposta: deixar o banco dormir quando não há uso

- Situação: **premissa refutada por medição em 2026-12-23**. A pausa das rotinas está suspensa até o proprietário reconfirmar.
  Nenhum código mudou.
- Data: 2026-12-23. Risco estimado da mudança: **R3** (atraso de entregas; não muda autorização nem dados).

## Correção de 2026-12-23: o limite que acabou foi outro

Leitura do projeto de produção no Neon (período de 1 a 23 de dezembro), depois de o banco ser desligado:

| Recurso | Usado | Limite do plano Free |
| --- | --- | --- |
| Transferência de dados | 5,5 GB | **5 GB (estourado)** |
| Computação | 12,5 CU-h | 100 CU-h |

- O Neon desliga o banco quando o projeto passa de 5 GB de transferência no mês, até o próximo ciclo ou a troca de plano.
- **Causa provável: o backup diário.** O banco tem 216 MB e houve 22 backups agendados no mês. O staging roda as mesmas rotinas,
  sem esse backup, e transferiu 55 MB. É inferência: o plano Free não informa a transferência por cliente.
- **As rotinas não mantêm o banco ligado.** Ele ficou ativo 49 horas em cerca de 540. Como elas consultam a cada 15 segundos, o
  backend só pode estar parado na maior parte do tempo, e nele parado nenhuma rotina roda.
- Consequência: a pausa das rotinas (opção B) não evita este desligamento, e hoje economizaria pouco. O plano Launch (500 GB de
  transferência por mês) resolve.
- A verificar: se o serviço no Render adormece. Se sim, lembretes atrasam até alguém acessar o sistema. Se ele passar a ficar
  sempre ligado, a conta das seções abaixo volta a valer e a opção B volta a fazer sentido.

As seções abaixo são a proposta original, mantida como histórico.

## Problema

No plano Free, cada projeto do Neon tem 100 horas de computação (CU-h) por mês. Ao acabar, o banco é suspenso até o próximo
ciclo ou até a troca de plano. O banco só dorme depois de 5 minutos sem consultas
([planos do Neon](https://neon.com/docs/introduction/plans)).

As rotinas agendadas do backend consultam o banco mesmo sem ninguém usando o sistema. Contagem feita no código da `main`:

| Intervalo | Rotinas | Rodadas por hora |
| --- | --- | --- |
| 15 s | gatilhos de automação | 240 |
| 30 s | comunicações, webhooks, e-mail de resumos, avisos de receita | 480 |
| 1 min | auditoria, follow-ups, reagendamento após falta, lembretes de materiais, questionários | 300 |
| 5 min | lembretes de agenda, retenção da gamificação | 24 |
| 10 min | entregas incertas, lembretes de acompanhamento | 12 |

São 1.056 rodadas por hora, e o maior intervalo sem consulta é de 15 segundos. Com o backend no ar, o banco nunca dorme.
Com 0,25 CU ligado o mês inteiro, são cerca de 182 CU-h, contra 100 gratuitas: a cota acaba em cerca de 17 dias.

As PRs #98 e #100 resolveram o mesmo tipo de desperdício no **Redis**. O banco ficou de fora.

## Limites deste levantamento

- É contagem no código mais a tabela do Neon, não medição do consumo real. O painel do Neon mostra o valor real.
- O consumo também inclui o uso normal, o backup diário e telas abertas, que consultam a cada 60 segundos.
- Se o Render também adormecer o backend, o consumo real é menor. Não foi verificado.
- Só aumentar os intervalos não basta: qualquer consulta a cada menos de 5 minutos mantém o banco ligado.

## Opções

| Opção | Efeito | Custo estimado |
| --- | --- | --- |
| A. Só mudar para o plano Launch | Nada muda no sistema | cerca de US$ 19 por mês em computação |
| B. Pausar as rotinas quando não há uso | O banco dorme fora do expediente | abaixo de 100 CU-h na maioria dos casos |
| C. As duas | Sem risco de suspensão e com conta menor | poucos dólares por mês |

**Recomendação: C.** Um sistema com pacientes reais não deve depender de uma cota que desliga o banco. A opção B reduz a conta,
porque o Launch cobra por uso.

## Como seria a opção B

1. Uma marca de "última atividade", atualizada por toda requisição autenticada, webhook recebido e tarefa de fila.
2. Com atividade nos últimos 10 minutos, tudo roda como hoje.
3. Sem atividade, as rotinas frequentes passam a rodar **juntas a cada 30 minutos**. Isso acorda o banco 48 vezes por dia, por
   cerca de 5 minutos cada: aproximadamente 1 CU-h por dia parado.
4. As rotinas diárias (3h e 9h) não mudam.
5. O ponto único da mudança é `executarPorTenantAtivo`, mais a retenção da gamificação, que não o usa.

**Efeito percebido:** sem ninguém usando o sistema, um lembrete, follow-up, questionário ou aviso agendado pode sair até 30
minutos depois. Mensagem enviada por uma pessoa sai na hora, porque o envio conta como atividade.

**Cuidados na implementação:**

- Produção usa `OCTACLIN_PROCESSO=all`, com uma instância. Com `web` e `worker` separados, a marca precisa ficar no Redis; se ele
  falhar, as rotinas rodam no ritmo atual.
- Chamadas de `/health` não contam como atividade. A versão detalhada consulta o banco: um monitor frequente o manteria ligado.
- Lembretes de consulta têm janela de envio: provar em teste que 30 minutos de atraso não fazem perder nenhum.
- Reservas vencidas de fila (hoje 5 minutos) podem demorar mais para serem retomadas.
- O pool precisa tolerar conexões encerradas pelo banco ao dormir.
- Rollback: uma variável que desliga a pausa e volta ao ritmo atual.

## Decisão do proprietário (2026-12-23, antes da correção acima)

1. Opção C: plano Launch e pausa das rotinas quando não há uso.
2. Até 30 minutos de atraso dos avisos automáticos fora de uso é aceitável.
