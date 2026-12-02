# Parecer — octaclin-nutricionista-ux, FOOD06 P3-4c etapa B (2026-12-02)

Transcrição do parecer da instância do runtime (papel `octaclin-nutricionista-ux.toml`, só papel + brief, 2 leituras).

**Veredito:** marca clara e acionável; aprovar com ajustes de texto P2. Sem P0/P1.

**Limitações declaradas:** só o texto renderizado do brief; sem interação, screenshot, teclado ou leitor de tela; não viu o
parecer do paciente (N/A nesta fatia).

**Positivos:** data explícita; duas saídas para os dois casos; registro rejeitado não apaga a marca.

- **NUX-01 (P2):** o texto diz "faça uma nova conferência" e o botão diz "Registrar reconfirmação". Aceite: mesmo termo.
- **NUX-02 (P2):** "Registre o que o paciente relatou" pressupõe restrição nova; se a alteração foi remoção ou correção, falta dizer
  o que fazer e qual desfecho escolher na nova conferência. Sugestão: "se você inativou ou corrigiu uma restrição, registre uma
  nova conferência". Pergunta ao proprietário: qual desfecho usar nesse caso.
- **NUX-03 (P2):** registro no mesmo dia da reconfirmação, nas duas ordens, precisa de teste.
- **NUX-04 (P3):** um registro apaga a marca mesmo que tenham sido relatadas várias alterações (falsa segurança). Sugestão opcional:
  lembrete "registrou tudo o que foi relatado?".
- **NUX-05 (P2, pergunta):** a marca aparece fora da aba (ex.: editor do plano)? Quem vai direto ao plano pode não vê-la.
- **NUX-06 (P3):** provar foco no campo "Tipo" e anúncio com teclado e leitor de tela.

Não é validação clínica nem revisão R4.
