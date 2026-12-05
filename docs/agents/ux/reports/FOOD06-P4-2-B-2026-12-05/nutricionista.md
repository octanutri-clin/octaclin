# Parecer — octaclin-nutricionista-ux, FOOD06 P4-2b, etapa B

Subagente do runtime desta sessão, mesmo modelo do coordenador (não independente), lendo só o papel (TOML) e `brief.md`; sem tela,
sem pessoas. Transcrição resumida fiel dos achados; o texto integral consta na trilha da sessão.

**Positivos:** descrição fixa "O sistema não comparou…"; graves primeiro com tipo, gravidade e situação em texto; escolhas separadas
e informativas; motivo do botão desabilitado visível e acessível; recusa mantém diálogo e rascunho, destaca e desmarca; falha diz
"O plano não foi publicado." e relê só as restrições; bloqueio sem a permissão; "Voltar ao plano"/Esc sem efeito.

| ID | P | Achado | Sugestão |
| --- | --- | --- | --- |
| NUX-B1 | P1 cond. | Sem clínica confirmada e com pendências, o aviso "para conferir" precisa aparecer; "se tiver dúvida" é genérico | Aviso com contagem em todos os estados; trocar o texto genérico quando há pendências; teste |
| NUX-B2 | P2 | Caixa única sem contagem vira reflexo; "acima" cobre escolhas | Rótulo com a contagem e "clínicas" |
| NUX-B3 | P2 | Depois da recusa, removidos somem em silêncio; "Alterada" exige lembrar o valor anterior | Mostrar antes → depois; linha de removidas; mensagem coerente |
| NUX-B4 | P2 | Foco e anúncio depois da recusa | Foco na mensagem; incluir "O plano não foi publicado." |
| NUX-B5 | P2 | Bloqueio sem próximo passo | Dizer que o rascunho continua salvo e quem pode publicar; aviso antecipado é decisão do proprietário |
| NUX-B6 | P3 | Atalho para a aba Restrições a partir do diálogo | Link que preserve o rascunho |
| NUX-B7 | P2 | A conferência vale para qual versão do plano? | Confirmar que a publicação está presa à revisão do rascunho |
| NUX-B8 | P3 | Mensagem de sucesso não pode sugerir validação pelo sistema | Manter neutra |

Perguntas de produto: pendências relatadas pelo paciente continuam fora do bloqueio? Publicação presa à revisão conferida? Registro
visível de quem conferiu e quando?

**Veredito:** seguir para a etapa C, condicionado a provar NUX-B1; P2 na própria P4-2b ou registrados; P3 opcionais.
