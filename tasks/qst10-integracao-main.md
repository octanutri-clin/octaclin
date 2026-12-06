# Integração da cadeia QST10 à main

Base da main: `f8790b27` (#636). Ponta da cadeia: `379bdfd8` (#598).
A integração reúne as entregas já revisadas nas branches intermediárias, incluindo
#585–#592 e a estabilização #598. A busca histórica C2-F06 continua em planejamento.

O conflito no mapa de permissões foi resolvido acrescentando as seções QST10-08,
QST10-09 e QST10-10 ao conteúdo da main. O texto FOOD06 foi preservado. Os rótulos
da #575 permanecem em uso. A correção local dos testes de recorrência limita-se a
usar o rótulo vigente “Distribuições”. O RED anterior procurava “Distribuicoes”.

## Banco e operação

As migrations são registradas uma vez na ordem 1086 → 1087 → 1088. A 1087 cria os
índices de paginação. A 1088 acrescenta revisão, pausa e ator autorizado às
recorrências. O contrato exige reconfirmação antes de gerar novos envios de recorrências
legadas sem ator. Os envios e links existentes são preservados.

Antes de aprovar merge que possa disparar deploy, confirmar ledger, versão
PostgreSQL e janela de aplicação fora de banda com a role owner. Validar 1087 e
1088, nessa ordem, antes de iniciar o backend e o worker que usam o novo schema.
A criação de índices da 1087 não é concorrente e o ALTER TABLE da 1088 exige
planejamento de locks. O down da 1088 é recusado após uso dos novos controles;
um rollback de código não autoriza descartar as colunas.

Prova PostgreSQL 15 descartável com fixtures sintéticas e RLS: 105/105 em sete
suítes, incluindo cópia, leitura autorizada, recorrências, registro das três
migrations e exercícios de 1086/1088. A 1087 também é exercitada na fixture de
recorrências. A prova local não consulta nem certifica o schema de produção.
Nenhuma migration foi executada em ambiente externo.

## Escopo da revisão

Revisão cruzada estática de `0e4d1974`: sem bloqueante de integração nos dois
pais, com atenção ao mapa de permissões, rótulos e registro das migrations.
A revisão apontou a necessidade de planejar a sequência de publicação e os locks.
Resultados da validação final do HEAD e do CI ficam registrados na PR.
