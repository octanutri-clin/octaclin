export type PublicoNovidade = 'clinica' | 'paciente';
export interface GrupoNovidades { data: string; itens: { publico: PublicoNovidade; texto: string }[] }

/** Mais recente primeiro. Só entra o que a pessoa percebe ao usar; correção interna fica fora. */
export const NOVIDADES: GrupoNovidades[] = [
  {
    data: '2027-01-02',
    itens: [
      { publico: 'clinica', texto: 'Agenda: resumo do dia, próximo horário livre, impressão da agenda e mensagem de confirmação pronta para copiar.' },
      { publico: 'clinica', texto: 'Prontuário: busca na linha do tempo, gráfico de cada exame e idade ao lado do nascimento.' },
      { publico: 'clinica', texto: 'Agenda: arraste a consulta para remarcar, com confirmação antes, e veja os feriados nacionais no calendário.' },
      { publico: 'clinica', texto: 'Prontuário: nome do paciente sempre à vista ao rolar, próxima ficha da lista sem voltar, última evolução como ponto de partida e resumo do atendimento no papel.' },
      { publico: 'clinica', texto: 'Plano alimentar: desfazer e refazer, índice das refeições, alimentos usados há pouco, lista de compras e cenário removido que pode voltar.' },
      { publico: 'clinica', texto: 'Hoje: aniversariantes da semana.' },
      { publico: 'clinica', texto: 'Recebimentos: gráficos de atendimentos, faltas e valores dos últimos seis meses.' },
      { publico: 'clinica', texto: 'Listas: toque no título da coluna para mudar a ordem.' },
      { publico: 'clinica', texto: 'Formulários: impressão das respostas de um envio. Comunicações: respostas prontas. Automações: busca nas regras.' },
      { publico: 'clinica', texto: 'Ajuda: os guias rápidos agora ficam dentro do sistema.' },
      { publico: 'paciente', texto: 'Plano: a refeição de agora aparece em destaque, e há uma lista de compras para marcar.' },
      { publico: 'paciente', texto: 'Receitas: modo cozinha com letra grande, passos para marcar e cronômetro.' },
      { publico: 'paciente', texto: 'Agenda: guarde a consulta no calendário do celular.' },
      { publico: 'paciente', texto: 'Plano impresso em versão resumida.' },
      { publico: 'paciente', texto: 'Mais opções: letra maior e tela escura, se você preferir.' },
      { publico: 'paciente', texto: 'Uma explicação curta na primeira visita a cada tela, e o guia completo em Ajuda.' }
    ]
  },
  {
    data: '2027-01-01',
    itens: [
      { publico: 'clinica', texto: 'O sistema pergunta antes de sair de uma tela com algo por salvar.' },
      { publico: 'clinica', texto: 'Quando uma lista não carrega, a tela diz que houve falha e oferece tentar de novo, em vez de parecer vazia.' },
      { publico: 'paciente', texto: 'O portal pergunta antes de sair quando há algo escrito que ainda não foi enviado.' }
    ]
  }
];

export function novidadesPara(publico: PublicoNovidade): GrupoNovidades[] {
  return NOVIDADES
    .map((grupo) => ({ ...grupo, itens: grupo.itens.filter((item) => item.publico === publico) }))
    .filter((grupo) => grupo.itens.length);
}
