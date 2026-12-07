# Brief sintético — FOOD06 portal: mensagens de erro do plano alimentar (etapa A)

Base: `main` 105ed0a9 (antes desta mudança). Só dados sintéticos. Nada implementado ainda.

## Propósito

Três rotas do portal do paciente repassam ao navegador o texto de erro do backend: listar planos, abrir um plano e registrar a
troca de um alimento ("Trocas liberadas"). A correção de segurança é o BFF não repassar mais nenhum texto do backend e responder
uma mensagem própria por status. A rota de troca também passa a não deixar a resposta em cache.

## Comportamento atual (lido no código)

- Listar e abrir plano: a tela já ignora o texto recebido e mostra mensagens próprias:
  - "Não foi possível carregar seus planos alimentares. Tente novamente."
  - 404 ao abrir: "Este plano deixou de estar disponível. A lista foi atualizada."
  - outro erro ao abrir: "Não foi possível abrir este plano. Tente novamente."
  Nada muda para o paciente nessas duas.
- Registrar troca: o paciente escolhe uma alternativa liberada e confirma. Em erro, a tela mostra **o texto recebido**, num aviso
  com botão de fechar, logo abaixo das trocas. Hoje esse texto pode ser:
  - do backend, sem acentos: "Substituicao nao encontrada para este item.", "Esta alternativa nao foi liberada para escolha do
    paciente.", "A troca so pode ser registrada na versao publicada atual do plano.", "Item de plano alimentar nao encontrado.",
    "Usuario nao possui paciente vinculado.";
  - técnico, em inglês: "Internal server error", "Validation failed (uuid is expected)", "substituicaoId must be a UUID";
  - se não houver texto: "Nao foi possivel registrar a troca. Tente novamente." (fallback da tela, sem acento).

## Proposta (textos para avaliar)

Mensagem da troca, escolhida só pelo status:

| Situação (status) | Texto proposto |
| --- | --- |
| Plano mudou; troca só vale na versão atual (400) | "Seu plano foi atualizado. Recarregue a página para ver as trocas disponíveis." |
| Alternativa não liberada ou conta sem vínculo (403) | "Esta troca não está liberada para você. Recarregue a página para ver as trocas disponíveis." |
| Item ou alternativa não existe mais (404) | "Este alimento não está mais disponível no seu plano. Recarregue a página." |
| Sessão terminou (401) | "Sua sessão terminou. Entre novamente para registrar a troca." |
| Muitas tentativas (429) | "Muitas tentativas seguidas. Aguarde um pouco e tente de novo." |
| Qualquer outro erro, inclusive servidor (409, 5xx) | "Não foi possível registrar a troca agora. Tente novamente em instantes." |

Também: o fallback da tela ganha acentos ("Não foi possível registrar a troca. Tente novamente.").

## Cenários sintéticos

1. Paciente Bia, celular, abre o plano de manhã; à tarde a nutricionista publica nova versão; Bia escolhe uma troca sem recarregar → 400.
2. Seu Antônio, 74 anos, leitor de tela, escolhe uma alternativa que a nutricionista acabou de recolher → 403.
3. Responsável por um adolescente, sessão expirou durante a escolha → 401.
4. Servidor instável → 500.

## Limites

- Não muda a lógica de troca, nem o que o paciente vê fora de erros. Não há tela nova. Não há teste com pessoas.
- Não é validação clínica. O status 400 do backend também cobre identificador malformado, que a tela não envia; nesse caso o
  texto "Seu plano foi atualizado..." seria impreciso, mas inofensivo.
