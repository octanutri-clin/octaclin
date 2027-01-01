# Brief sintético: título das abas e página não encontrada (etapas A, B e C)

Base: a PR dos acentos. Branch `claude/titulos-paginas`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 dar título próprio às páginas, traduzir a página não encontrada e tirar textos técnicos do console.

## Comportamento atual (lido no código)

Vinte e nove páginas aparecem na aba só como "OctaClin" ou "Portal do paciente". Um endereço errado mostra "This page could not be found". O
histórico de versões do plano mostra um código de 64 letras. A validade do pacote aparece como "2026-12-31".

## Proposta

1. Um título por página, sem nome de pessoa nem dado clínico, porque ele fica no histórico do navegador.
2. Página não encontrada em português, com um caminho de volta.
3. O código sai da lista de versões; datas no formato brasileiro; "Hold" vira "Exceção".

## Cenários

1. Dra. Lia tem quatro abas abertas e procura a da agenda.
2. Ana, paciente, abre um link de formulário cortado pelo aplicativo de mensagens.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. O código de integridade continua guardado no servidor.
