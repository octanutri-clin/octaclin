# CV-03: decisões de P5, P6 e sobras (2026-12-24)

O proprietário aceitou as 15 sugestões apresentadas nesta data. Este arquivo registra a decisão; não é parecer jurídico.
Os itens marcados com ⚖️ têm efeito legal: podem ser desenvolvidos, mas a **ativação** espera a confirmação do advogado
(ou do contador, no item 10). Nenhuma decisão autoriza apagar dado de produção por si só.

## Prontuário depois de 20 anos (P5)

| # | Decisão |
| --- | --- |
| 1 ⚖️ | Só o administrador da clínica autoriza, confirmando a senha na hora e escrevendo o motivo. Nada é automático. |
| 2 ⚖️ | A eliminação só é liberada depois que o arquivo completo foi gerado e baixado. |
| 3 | A exportação é um ZIP com PDF, arquivo de dados e anexos. A clínica baixa e entrega; o sistema não envia por e-mail. |
| 4 | Há 7 dias entre autorizar e apagar. Nesse prazo, qualquer administrador cancela. |
| 5 ⚖️ | O administrador pode marcar "não eliminar", com motivo. O bloqueio não vence sozinho. |
| 6 | Uma lista em Operações mostra as fichas que completaram 20 anos. Sem e-mail e sem aviso ao paciente. |

## Agenda, 12 meses (P6)

| # | Decisão |
| --- | --- |
| 7 | O relacionamento acaba quando a ficha é arquivada. Restaurar a ficha zera a contagem. |
| 8 | Saem consultas canceladas, faltas e as que não aconteceram, além das séries e dos pedidos de horário. Consulta concluída segue o prontuário. |

## Financeiro, 6 anos (P6)

| # | Decisão |
| --- | --- |
| 9 | Antes de apagar consulta ou ficha, copiar data, valor, forma e situação para um registro financeiro separado. |
| 10 ⚖️ | Esse registro não guarda o nome de quem pagou, só um código. |
| 11 | Ao completar 6 anos, sai sozinho uma vez por ano, em janeiro. A primeira vez só mostra a quantidade e espera aprovação. |

## Sobras

| # | Decisão | Situação |
| --- | --- | --- |
| 12 | Evento da fila que falhou sai depois de 90 dias. | Feito em `tasks/food06-cv-03-d9-purga-outbox.md`. A auditoria que falhou ficou de fora: ela tem prazo próprio e o evento é a única cópia. A conferência de cópia de anexo que falhou também: só o evento guarda a chave do arquivo que falta apagar. |
| 13 | Pedidos feitos à IA (`comandos_ia318`) saem na eliminação da ficha. A origem da evolução (`proveniencias_ia318`) segue o prontuário. | PR própria |
| 14 | E-mails em "Enviados" do Gmail saem depois de 30 dias. | Ação do proprietário, com passo a passo |
| 15 | Versão antiga de anexo excluído fica 30 dias na Backblaze e depois sai. | Ação do proprietário, com passo a passo |

## Ordem de desenvolvimento

Sobras 12 e 13; registro financeiro (9 a 11); agenda (7 e 8); prontuário (1 a 6).
