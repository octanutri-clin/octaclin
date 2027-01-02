# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P1, confiança).** Cenário 2: sem resposta, a tela não pode dizer que falhou nem que deu certo. Aceite: pede para conferir antes de repetir.
- **NUX-02 (P1, clareza).** Se a queda foi na confirmação da senha, a ação nem começou. Aceite: mensagem diferente.
- **NUX-03 (P1, regressão).** Cenário 3: a recusa da senha continua com a mensagem do servidor.

## Etapas B e C (tela executada)

Aceites conferidos no computador e no celular. **NUX-C-01 (P2):** no MFA, uma falha depois de confirmar a senha não aparece, porque a janela já fechou. Já existia e foi para o backlog.
