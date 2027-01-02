# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P1, confiança).** Cenário 1: uma vaga que não existe gera conflito com o paciente. Aceite: sem horário de atendimento cadastrado, ou sem leitura atual da agenda, a tela não fala em vaga.
- **NUX-02 (P1, privacidade).** Cenário 2: a folha no balcão expõe quem é atendido. Aceite: opção de só iniciais; nunca telefone, motivo ou observação.
- **NUX-03 (P1, clínica).** Cenário 4: "<5" não pode virar 5, nem unidades diferentes dividirem a mesma linha. Aceite: ficam fora do gráfico e a tela diz quantos.
- **NUX-04 (P2, clareza).** A busca vê só os eventos carregados. Aceite: a tela diz isso quando há mais antigos.
- **NUX-05 (P2, controle).** Resposta pronta não pode ser enviada sozinha nem trazer conduta. Aceite: entra no campo, sem apagar o que já foi escrito.

## Etapa B (tela executada)

- **NUX-B-01 (P2, acessibilidade).** No celular, a tabela da série do exame rolava para o lado sem acesso pelo teclado. Aceite: recebe foco e tem nome.

## Etapa C (reavaliação)

Corrigido e repetido no computador e no celular. Sem P0 ou P1 aberto.
