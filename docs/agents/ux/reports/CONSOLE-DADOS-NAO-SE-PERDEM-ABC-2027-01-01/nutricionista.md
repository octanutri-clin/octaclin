# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P1, risco de dado errado).** Cenário 1: salvar o expediente em branco apaga o horário da agenda sem aviso. Aceite: sem leitura, não
  há botão de salvar.
- **NUX-02 (P1, risco clínico).** Cenário 3: "Nenhum exame" quando a leitura falhou pode levar a pedir de novo ou a decidir sem o resultado.
  Aceite: o texto de vazio só aparece quando a leitura respondeu.
- **NUX-03 (P2, dado errado).** Cenário 2: a avaliação da noite fica com a data de amanhã e sai da ordem. Aceite: às 22h a data é a de hoje.
- **NUX-04 (P2, fricção).** Uma falha ao salvar não pode apagar o que foi digitado. Aceite: o formulário continua preenchido.

## Etapa B (tela executada, computador e celular)

- **NUX-B-01 (P2, risco plausível).** Ao trocar depressa de paciente nos pacotes de sessão, a resposta atrasada do anterior podia aparecer no
  novo. Aceite: a resposta antiga é descartada.
- **NUX-B-02 (P3, sugestão).** Algumas filas (check-ins, formulários, alimentos personalizados, medidas caseiras, pedidos LGPD) já não dizem que
  estão vazias quando a leitura falha, mas ainda não têm o botão.

## Etapa C (reavaliação)

Cenários 1 a 3 repetidos, sem P0 ou P1 aberto.
