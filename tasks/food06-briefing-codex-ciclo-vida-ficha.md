# Briefing — auditoria R4 independente: ciclo de vida da ficha nas autorizações por paciente (Codex)

Preparado em 2026-12-08 por Claude Code. Somente leitura sobre a `main`. Só dados sintéticos. Achados P0–P3 com arquivo:linha.
Entrega: `.md` + `.json`, no formato das auditorias anteriores. Sem alteração de produto, commit, comentário no GitHub, deploy
ou banco externo.

## Origem

A auditoria FOOD06 (R4-F06-04, `tasks/food06-auditoria-r4-codex-restante-2026-12-08.md`) mostrou o seguinte:

- A eliminação LGPD (`octaclin-backend/src/modulos/pacientes/aplicacao/servico-pacientes.ts`, cerca de 529–541) marca
  `statusCicloVida = 'DELETED'`, mas mantém `arquivadoEm` nulo e o `profissionalResponsavelId`.
- As autorizações de equipe das restrições filtram só `arquivadoEm`.

A correção das restrições sai numa PR própria. Este pedido é verificar se o **mesmo padrão** existe fora do FOOD06. Há um indício:
o helper compartilhado `octaclin-backend/src/modulos/pacientes/aplicacao/escopo-paciente.ts` (`garantirEscopoPaciente`) também
filtra só `arquivadoEm`.

## Estados

`StatusCicloVidaPaciente` em `pacientes/infraestrutura/paciente.orm.ts`: `ACTIVE`, `ARCHIVED`, `RETENTION_HELD`,
`DELETION_PENDING` e `DELETED`. Os campos relacionados são `arquivadoEm`, `deletedAt`, `retentionUntil` e `legalBasis`.

## Perguntas

1. **Qual é o contrato pretendido** para cada estado: quem pode ler, escrever ou exportar a ficha e seus dados clínicos em
   `RETENTION_HELD`, `DELETION_PENDING` e `DELETED`?
   - Procure em `DECISOES_ARQUITETURA.md`, na migration `1720000001043-AdicionarModeloRetencaoLgpdPacientes`, nos runbooks e
     nos testes.
   - Se o contrato não estiver escrito, diga isso e **não** presuma um.
2. **Inventário**: quais caminhos de autorização por paciente aceitam uma ficha `DELETED` (ou `DELETION_PENDING`) que não está
   arquivada e continua ligada ao mesmo profissional?
   - Comece por `garantirEscopoPaciente` e pelos serviços que filtram `profissionalResponsavelId` com `arquivadoEm`.
   - Inclua planos alimentares, evoluções e documentos, exames, condutas, fotografias, questionários, agenda, comunicações e
     automações, IA, integrações e API pública, mobile, dashboard e notificações.
   - Separe o que é leitura do que é escrita, e o que é rota HTTP do que é worker ou job.
3. **O que resta numa ficha `DELETED`**: a eliminação apaga ou neutraliza os dados clínicos (plano, evolução, exame, restrição,
   registro factual)? Em outras palavras, o acesso residual alcança conteúdo clínico ou só o tombstone?
4. **Workers e automações**: algum job pode disparar mensagem, lembrete, check-in ou webhook para uma ficha `DELETED`?
5. **Listagens e busca**: a ficha `DELETED` some das listas e da busca, mas pode ser aberta por id direto?

## Fora do escopo

- A correção das restrições do FOOD06 (R4-F06-04), que já está em andamento.
- Produção, dados reais, deploy e banco externo.
- Mudança de política de retenção, que é decisão do proprietário. Aponte lacunas, não proponha política.

## Gates esperados

- Jest das suítes tocadas.
- `pnpm typecheck`.
- PostgreSQL local, ou a CI do SHA auditado com o log consultado direto.
- Indique quais achados são estáticos e quais foram reproduzidos.

Entregue a tabela do inventário com uma linha por caminho: arquivo:linha, leitura ou escrita, aceita `DELETED`?, impacto e
correção mínima.
