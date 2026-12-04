# Consolidado — FOOD06 P4-1, etapa A (restrições no editor do plano, NUX-C6)

- **Modalidade:** um subagente do runtime desta sessão com o papel `octaclin-nutricionista-ux`, lendo só o papel e o `brief.md`.
  Mesmo modelo do coordenador: **não independente**. Sem tela, sem pessoas. Não é validação clínica, jurídica nem R4.
- **Parecer:** `nutricionista.md` (conteúdo integral do parecer devolvido, com ajustes só de formatação Markdown).
- **Paciente: N/A.** O bloco existe só na tela do profissional (aba "Plano alimentar" da ficha). Portal, impressão do plano e
  apresentação ao paciente não mudam; a impressão mostra só a folha do documento (`.folha-documento` em `app/globals.css`) e o
  bloco ainda recebe `nao-imprimir` (teste no Playwright).
- **Decisão do proprietário que vale aqui:** "NUX-C6: o acesso às restrições a partir do editor de plano entra na P4, como
  primeira fatia (painel só de leitura)" (2026-12-03).

## Respostas às perguntas do revisor (conferidas no código, base `b4876b7a`)

1. O diálogo de saída já oferece **"Salvar e sair"** quando só o plano tem alteração (`prontuario-paciente.tsx`, `salvarPlanoESair`).
2. Sem a permissão, a lista vem com escopo "autoria" (só os registros dele) e a aba conta só esses. O bloco usa a mesma leitura e a
   mesma separação (`separarRestricoesProntuario`), então a contagem é a mesma da aba para o mesmo perfil.
3. Só inativas ou rejeitadas: a aba mostra apenas o grupo recolhido, sem o texto de ausência. O bloco mostra "Nenhuma restrição
   confirmada ou em reavaliação." e não o texto de ausência.
4. A impressão do plano usa só a folha do documento; o bloco fica fora dela.

## Decisões

| ID | Prioridade | Destino | Como fica na P4-1 |
| --- | --- | --- | --- |
| NUX-A1 | P1 | APROVAR → aplicar | Aviso fixo em todos os estados. Falha: "Não foi possível carregar as restrições agora. Confira a aba Restrições antes de prescrever." + "Tentar novamente" + link. Texto de ausência só com tudo zero (como a aba). Só "para conferir": "Nenhuma restrição confirmada ou em reavaliação." + contagem |
| NUX-A2 | P1 | APROVAR → aplicar (texto provisório) | Escopo "autoria": o texto "Você vê só os registros que fez…" sempre visível; sem registros próprios, "Você não registrou restrições para este paciente. Pode haver registros de outros profissionais que você não vê." no lugar do texto de ausência |
| NUX-A3 | P2 | APROVAR recorte; texto aplicado (provisório); link direto ao grupo → BACKLOG | "N informações para conferir. Elas não aparecem nesta lista." O link único "Abrir restrições" leva à aba, onde "Para conferir" é o primeiro grupo |
| NUX-A4 | P2 | AVALIAR → aplicar (provisório) | Confirmadas antes de em reavaliação; dentro, da maior gravidade para a menor; até 5 linhas e "E mais N restrições."; bloco nunca recolhido |
| NUX-A5 | P2 | APROVAR → aplicar | Cada linha: alimento, tipo, gravidade (como na aba) e situação em texto ("Confirmada" / "Em reavaliação") |
| NUX-A6 | P2 | Coberto + BACKLOG | "Salvar e sair" já existe; teste: "Continuar editando" mantém a alteração. "Voltar ao plano" na aba Restrições → BACKLOG |
| NUX-A7 | P2 | APROVAR → aplicar | O bloco monta de novo a cada entrada na aba do plano e relê a lista (sem cache; respostas `no-store`). Teste de ida e volta |
| NUX-A8 | P2 | APROVAR → aplicar | Estilo neutro; sem ícone de sucesso; teste sem "compatível", "ok", "verificado" |
| NUX-A9 | P2 | APROVAR → aplicar | Fora da folha de impressão e com `nao-imprimir`; portal não muda |
| NUX-A10 | P3 | AVALIAR → manter | "Abrir restrições" |
| NUX-A11 | P3 | BACKLOG | Preferências e aversões no editor: escopo novo |

## Para o proprietário (não bloqueia a P4-1)

Textos novos e provisórios: contagem "para conferir", vazio do escopo "autoria", falha com "Confira a aba Restrições antes de
prescrever.", "Nenhuma restrição confirmada ou em reavaliação.", "E mais N restrições." e o limite de 5 linhas.
