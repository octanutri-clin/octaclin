# Brief sintético: erro ao lado do campo e modelos prontos com acento (etapas A, B e C)

Base: main em 2027-01-02. Branch `claude/formularios-e-modelos`. Só dados sintéticos.

## Propósito e autorização

Itens 13, 14 e 16 da lista aprovada pelo proprietário em 2027-01-02.

## Comportamento atual (lido no código)

- Na agenda, a falta da data gera um aviso no topo da página, atrás do diálogo "Nova consulta" que está aberto.
- Em exames, o erro fala "cada marcador", sem dizer qual. Em antropometria, o erro do sexo fica no topo da aba.
- No agendamento público, a falta do horário é avisada junto do botão, longe dos horários.
- Os modelos prontos de questionário e duas categorias padrão aparecem sem acento para a clínica e para o paciente.

## Proposta

- O motivo fica embaixo do campo, que é marcado e recebe o foco. Corrigir o campo retira a marca.
- Textos dos modelos com acento. Valores de resposta, identificadores e nomes gravados de categoria não mudam, e questionários já criados ficam como estão.

## Cenários

1. Dra. Lia agenda uma consulta e esquece a data.
2. Dra. Lia registra dois marcadores e esquece a unidade do segundo.
3. Ana pede um horário pelo link público sem escolher qual.
4. Ana responde a um questionário criado de um modelo pronto.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Os demais formulários seguem como estavam.
