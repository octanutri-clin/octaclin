# FOOD06 CV-03 — exportar a ficha completa, UX/produto, etapas A e B

## Contexto e execução

- Escopo autorizado: decisão 3 do proprietário, 2026-12-24. A exportação é um ZIP com PDF, dados e anexos; a clínica baixa e entrega; o sistema não envia por e-mail.
- Base: branch `claude/cv-03-exportar-ficha` (PR #759).
- Modalidade: simulações sequenciais pelo agente principal, não independentes. Os dois papéis foram lidos de `.codex/agents/`. Sem pessoas reais.
- Evidência: A, sobre o plano e o código. B, sobre a tela executada no Chromium, em computador e em celular emulado, com dados sintéticos.
- Limitações: sem leitor de tela, sem validação clínica, jurídica ou R4.

## Fluxo proposto

Botão "Exportar ficha" no prontuário e na lista de arquivados. O diálogo mostra o nome do paciente, pede a senha, espera e baixa o arquivo.

## Nutricionista — parecer separado

Pontos positivos: a senha protege contra o uso de um computador aberto; o nome no diálogo evita exportar a ficha errada.

- **NUX-01 (P1, risco plausível):** o prontuário de quem está arquivado não abre pela lista, e é antes da eliminação que a cópia mais importa. Sugestão: botão também na lista de arquivados. Aceite: exportar a partir dela.
- **NUX-02 (P2, hipótese de fricção):** a espera pode levar minutos. Sugestão: dizer isso, pedir para manter a página aberta e permitir cancelar. Aceite: mensagem visível e cancelamento que interrompe o pedido.
- **NUX-03 (P2, risco plausível):** um clique fora ou Esc durante a espera perderia a exportação. Aceite: só o botão de cancelar interrompe.
- **NUX-04 (P2, hipótese de fricção):** quem está com um rascunho aberto pode achar que ele vai junto. Aceite: o diálogo diz que só entra o que foi salvo.
- **NUX-05 (P3, sugestão):** duas exportações seguidas ficam com o mesmo nome na pasta de downloads.

## Paciente — parecer separado

O paciente não usa esta tela, mas recebe o arquivo.

- **PUX-01 (P2, risco plausível):** o arquivo pode ir para a pessoa errada. Aceite: a mensagem final lembra a quem entregar.
- **PUX-02 (P2, sugestão):** se algo ficou de fora, preciso saber. Aceite: o diálogo e o LEIA-ME dizem onde ver o que faltou.
- **PUX-03 (P3, hipótese de fricção):** abrir um ZIP no celular é difícil para quem tem pouca familiaridade. A clínica pode entregar só o PDF.

## Consolidação do coordenador

| ID | Prioridade | Solução | Estado |
| --- | --- | --- | --- |
| NUX-01 | P1 | Botão na lista de arquivados | Aplicado, com teste |
| NUX-02 | P2 | Texto de espera e "Cancelar exportação" | Aplicado, com teste |
| NUX-03 | P2 | Esc e clique fora ignorados durante a espera | Aplicado, com teste |
| NUX-04 | P2 | "Entra só o que já foi salvo" | Aplicado |
| NUX-05 | P3 | Data ou iniciais no nome do arquivo | BACKLOG: o nome do paciente fica fora do arquivo por privacidade |
| PUX-01 | P2 | "Entregue só ao paciente ou a quem ele autorizou" | Aplicado, com teste |
| PUX-02 | P2 | Referência ao LEIA-ME no diálogo | Aplicado |
| PUX-03 | P3 | Orientar a clínica a entregar só o PDF quando preferir | BACKLOG |

## Etapa B

Tela executada nos dois tamanhos, com capturas das três situações: lista de arquivados, pedido de senha e espera.

- **NUX-B-01 (P1, defeito comprovado):** no celular, os dois botões da lista de arquivados cortavam o nome do paciente ("Ana Si…"), e a pessoa podia exportar ou restaurar a ficha errada. Corrigido: no celular o nome ocupa a linha inteira. Há teste, que falhava antes.
- Servidor web de produção com backend simulado: 300 MB repassados em partes, queda no meio vira erro e nada é salvo, cancelar encerra o pedido no backend.
- Teclado: um diálogo por vez, e o foco vai para "Cancelar exportação" durante a espera. Leitor de tela não executado.

## Decisões e continuidade

| IDs | Decisão humana e referência | Data | Próxima revisão |
| --- | --- | --- | --- |
| Fluxo | ACEITA: decisão 3 | 2026-12-24 | C, antes de concluir a PR |
| NUX-05, PUX-03 | PENDENTE | | Próxima fase |
