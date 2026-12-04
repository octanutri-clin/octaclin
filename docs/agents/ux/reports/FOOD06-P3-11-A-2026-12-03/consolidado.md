# Consolidado — FOOD06 P3-11, etapa A (portal sem ninguém para conferir)

- **Modalidade:** dois subagentes do runtime desta sessão, um com o papel `octaclin-paciente-ux` e outro com
  `octaclin-nutricionista-ux`, lendo só o papel e o `brief.md`. Mesmo modelo do coordenador: **não independentes**. Sem tela,
  sem pessoas. Não é validação clínica, jurídica nem R4.
- **Pareceres:** `paciente.md` e `nutricionista.md` (transcrição literal).
- **Decisão do proprietário que vale aqui:** "o portal só oferece 'Informar uma restrição' e 'Pedir correção ou remoção'
  quando o profissional responsável tiver a concessão; sem ela, mostra a lista em modo leitura e 'Fale com quem faz seu
  acompanhamento', e o backend recusa a escrita" (2026-12-03).

| ID | Prioridade | Achado | Destino | Como ficou |
| --- | --- | --- | --- | --- |
| PUX-A1 / NUX-A1 | P1 | Pedidos e declarações enviados antes da retirada da concessão continuam como "pendentes", mas ninguém os confere | AVALIAR → aplicado com **texto provisório** | Cada pendente ganha "Isto pode não ser conferido por aqui. Confirme com quem faz seu acompanhamento." Texto pendente do proprietário |
| PUX-A2 / NUX-A2 | P2 | 409 ao enviar: mensagem fala de "informação mudou" e o texto pode se perder | AVALIAR → aplicado | Conferido no código: o texto **já ficava** no estado do componente (só se perde ao recarregar). A mensagem do envio passou a dizer que o texto continua abaixo e só depois pede recarregar. Nada vai para o navegador. Texto provisório |
| PUX-A3 | P2 | "Fale com quem acompanha" sem caminho | AVALIAR → aplicado | O aviso inclui o link já existente "Escrever para quem faz seu acompanhamento" (mensagens do portal, NUX-20) |
| NUX-A3 / PUX-A4 | P2 | Troca de pessoa: aviso e botões precisam seguir a pessoa | APROVAR → aplicado | Teste de troca nos dois sentidos (Playwright); o aviso cita o nome da pessoa |
| NUX-A4 / PUX-A5 | P2/P3 | "Não é possível enviar" pode soar como "não precisa avisar" | AVALIAR → aplicado com **texto provisório** | "…escreva para quem faz seu acompanhamento ou fale na próxima conversa. Se for uma alergia ou reação nova, avise logo." + aviso de urgência no mesmo bloco. "Avise logo" depende de validação clínica (ATV-1/ATV-7) |
| NUX-A5 | P3 | Esconder em vez de desabilitar | APROVAR → aplicado | Botões somem; o aviso fica no lugar de "Informar uma restrição" |
| PUX-A6 | P3 | Acessibilidade do aviso | AVALIAR → verificado | Bloco de texto com contraste (axe WCAG 2.2 AA sem violações, desktop e celular), `role="note"` com nome "Envio pelo portal", sem rolagem horizontal. Leitor de tela real: SKIPPED (ATV-7) |
| NUX-A6 | P2 | A clínica não sabe que pacientes ficaram sem canal | **Pergunta ao proprietário** | Recomendação: o aviso à clínica continua no BACKLOG, mas vira **condição de ativação** (handoff), não item solto |

## Perguntas ao proprietário

1. Aprova os textos provisórios (aviso, linha dos pendentes, mensagem de falha ao enviar)?
2. O aviso à clínica sobre titulares sem a concessão vira condição formal de ativação (NUX-A6)?
