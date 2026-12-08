# Consolidado — FOOD06 L5: referências DRI na comparação de cenários (etapa A)

## Contexto e execução

- **Escopo:** L5b (web). A L5a (backend, opt-in com as 7 confirmações) não muda tela e não depende destes achados.
- **Modalidade:** um subagente do runtime com o papel `octaclin-nutricionista-ux`, só com o brief. Mesmo modelo do coordenador,
  então **não é independente**.
- **Paciente: N/A.** Cenários e referências existem só no editor do profissional; nada vai ao portal nem é gravado.
- **Limitações:** sem tela, pessoas, leitor de tela real ou validação clínica.

## Fatos verificados no código (coordenador)

- O modelo de refeição não tem marca de "opção" ou "equivalente" (só nome, horário e orientações). Não há como detectar opções
  somadas; a proteção depende da confirmação do profissional.
- Com `mesmoDiaPlanejado: false`, o comparador do backend já devolve cada nutriente indisponível (`dia_nao_confirmado`).

## Consolidação

| ID | Prioridade | Estado | Motivo |
| --- | --- | --- | --- |
| NUX-01 | P1 | **APROVADO pelo proprietário (2026-12-08)** | Decisão: confirmação nunca marcada por padrão, ajuda com o exemplo das duas opções de café, e sem ela nenhuma coluna mostra %. Teste de UI com duas opções de café |
| NUX-02 | P2 | APROVAR | Texto "As respostas valem até sair do editor ou trocar de plano" (alinhado à L3/NUX-01 entre abas) |
| NUX-03 | P2 | APROVAR | Mudar resposta marca os cenários como desatualizados e esconde % e UL até comparar de novo |
| NUX-04 | P2 | APROVAR em parte | Rótulo acessível "não disponível" e cabeçalhos associados; destacar mudanças de UL vai para o BACKLOG; leitor real segue SKIPPED |
| NUX-05 | P3 | BACKLOG | Caminho até o cadastro sem perder cenários |
| NUX-06 | P3 | APROVAR | Bloco recolhido por padrão |

## Decisões do proprietário (2026-12-08)

- **NUX-01:** confirmação de dia nunca marcada por padrão, ajuda com o exemplo das duas opções de café; sem ela, nenhuma
  coluna mostra % (indisponível com motivo). Aviso que deixa seguir foi descartado.
- **UL:** "UL: acima (no rascunho salvo: abaixo)" só quando a posição muda; posição igual mostra só "UL: abaixo". Só texto, sem
  cor, ícone ou palavras de risco. Destacar linhas com mudança de UL: BACKLOG.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `077487aa393f3434ad6586ed7669fbd96519502eaeeeb2aceb5e473ca88fa2e5` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Execução | 2026-12-08, uma instância, 2 leituras, saída condensada em `nutricionista.md` |
| Paciente | N/A, justificado acima |
