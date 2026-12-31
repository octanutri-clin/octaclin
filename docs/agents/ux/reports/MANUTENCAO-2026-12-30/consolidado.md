# Consolidado: página de manutenção (A, B e C)

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. Papéis de `.codex/agents/octaclin-nutricionista-ux.toml` e
  `.codex/agents/octaclin-paciente-ux.toml`. Sem pessoas reais e sem leitor de tela real.
- **Escopo:** com o sistema fechado, qualquer endereço do web mostra uma página única, sem dado de ninguém. Fora da manutenção nada muda.
- **Prova:** build de produção aberto no Chromium em 390 e 1280 px (B e C); `octaclin-web/scripts/manutencao.spec.ts`.

| ID | Papel | Prioridade | Estado | Achado e solução |
| --- | --- | --- | --- | --- |
| PUX-01 | Paciente | P2 | Aplicado | Sem explicação, a pessoa acharia que perdeu os dados. O texto diz que estão guardados |
| PUX-02 | Paciente | P2 | Aplicado | Quem está preenchendo um formulário recebe a mensagem de manutenção no lugar de um erro genérico |
| NUX-01 | Nutricionista | P2 | Aplicado | "Fale com a sua clínica" não serve para quem é da clínica. A frase agora é só para pacientes |
| NUX-02 | Nutricionista | P3 | BACKLOG | Avisar com antecedência, dentro do sistema, dia e hora da manutenção |

Sem P0 e sem P1.
