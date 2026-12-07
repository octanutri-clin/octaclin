# Consolidado — mensagens de erro do portal do paciente, etapa A (2026-12-07)

Escopo: helper compartilhado do BFF do portal (`lib/server/respostas-portal-bff.ts`) em 18 rotas. A tela não muda; só o texto do
aviso de erro.

| ID | Decisão | Aplicação |
| --- | --- | --- |
| PUX-01 | APROVAR, aplicado | `alteraDados` nas rotas que gravam: 5xx ou falha de conexão respondem "Não conseguimos confirmar se a ação foi concluída. Atualize a página para ver a situação atual antes de tentar de novo." Leituras mantêm "Não foi possível concluir agora. Tente de novo em instantes." |
| PUX-02 | BACKLOG | Contador e limite visível na conversa exigem mudança de tela. O backend já recusa antes pelo DTO; a resposta vira o texto fixo de 400 |
| PUX-03 | BACKLOG | Botão "Entrar" no aviso: mudança de tela |
| PUX-04 | BACKLOG | Foco e rolagem até a caixa de aceite: mudança de tela. O texto já cita "aceite dos termos e da política de privacidade" |
| PUX-05 | BACKLOG | Destaque por campo depende de contrato de erro por campo |
| PUX-06 | APROVAR em parte, aplicado | "Recarregue" trocado por "Atualize a página" em todos os textos; botão no aviso fica no BACKLOG |
| PUX-07 | APROVAR em parte, aplicado | 403: "Esta informação não está disponível para a sua conta. Se precisar, fale com quem faz seu acompanhamento." (termo padrão do portal, Q-D2 da P3) |
| PUX-08 | APROVAR, aplicado | "Não é possível registrar neste acompanhamento no momento. Se precisar, fale com quem faz seu acompanhamento." |
| PUX-09 | JÁ COBERTO | Teste por mensagem conhecida (400/409/422 e 500) e por mensagem desconhecida, lista do `ValidationPipe`, texto parecido e `__proto__`; teste de presença da chave no backend |
| PUX-10 | APROVAR, aplicado | "tente de novo" em todos os textos novos; 429 com "Aguarde alguns minutos" |
| Nutricionista | N/A | Nenhuma tela ou rota do profissional muda |

Limitações: revisor simulado pelo mesmo modelo (não independente), sem tela, leitor de tela, teste visual ou pessoas.

## Manifesto

- Papel: `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7`.
- Brief: `brief.md`, sha256 `4b0848c78e89e87240c4d3cacb22d4b8f78f3a45aa271dc547bfdefaf1ea4b2e`.
- Commit base: `105ed0a9`. Modalidade: subagente do runtime com o papel como prompt, 0 chamadas de ferramenta.
