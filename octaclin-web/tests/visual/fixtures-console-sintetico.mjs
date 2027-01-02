export const pacienteId = 'cdn-paciente-sintetico';
export const instante = '2026-10-14T12:00:00.000Z';
export const profissionais = [
  { id: 'cdn-prof-a', tenantId: 'cdn-tenant', usuarioId: 'cdn-u-a', nome: 'Profissional A Sintético', especialidade: 'Nutrição', criadoEm: instante },
  { id: 'cdn-prof-b', tenantId: 'cdn-tenant', usuarioId: 'cdn-u-b', nome: 'Profissional B Sintético', especialidade: 'Nutrição', criadoEm: instante }
];
export const pacientes = [
  { id: pacienteId, tenantId: 'cdn-tenant', profissionalResponsavelId: 'cdn-prof-a', nome: 'Paciente Um Sintético', statusAdesao: 'aderente', criadoEm: instante },
  { id: 'cdn-paciente-dois', tenantId: 'cdn-tenant', profissionalResponsavelId: 'cdn-prof-a', nome: 'Paciente Dois Sintético', statusAdesao: 'aderente', criadoEm: instante }
];
const permissoesConsole = [
  'console.acessar', 'pacientes.listar', 'pacientes.ler', 'pacientes.gerenciar', 'profissionais.ler',
  'planos_alimentares.ler', 'planos_alimentares.gerenciar', 'agenda.consultas.ler', 'agenda.consultas.criar',
  'comunicacoes.ler', 'comunicacoes.gerenciar', 'materiais.ler'
];

const planoId = 'cdn-plano';
const rascunho = { id: 'cdn-rascunho', numero: 1, status: 'rascunho', rascunhoRevisao: 1, objetivos: 'Objetivo sintético', criadoEm: instante, atualizadoEm: instante, refeicoes: [{ id: 'cdn-refeicao', nome: 'Lanche sintético', ordem: 0, horarioLocal: '15:00', itens: [] }], ativacaoRefeicoes: [], ativacaoEdicao: [], ativoParaPaciente: true, ativacaoRevisao: 1 };
const plano = { id: planoId, pacienteId, profissionalId: 'cdn-prof-a', titulo: 'Plano sintético', criadoEm: instante, atualizadoEm: instante, ativoParaPaciente: true, ativacaoRevisao: 1, draft: rascunho, historico: [] };
export const respostasPlano = {
  [`GET /api/pacientes/${pacienteId}/planos-alimentares`]: { itens: [plano], total: 1, pagina: 1, limite: 25 },
  [`GET /api/pacientes/${pacienteId}/planos-alimentares/${planoId}`]: plano
};
export const urlPlano = `/pacientes/${pacienteId}?aba=plano_alimentar`;

/**
 * Responde a tudo com listas vazias. `falhas` guarda os caminhos que devem
 * responder 500: o teste tira o caminho do conjunto para simular a volta do servidor.
 */
export async function preparar(context, { papel = 'Professional', respostas = {} } = {}) {
  const falhas = new Set();
  const gravacoes = [];
  const destino = papel === 'Patient' ? '/portal' : '/pacientes';
  await context.addCookies(
    Object.entries({
      octaclin_access_token: 'synthetic', octaclin_refresh_token: 'synthetic', octaclin_papel: papel,
      octaclin_destino_inicial: encodeURIComponent(destino)
    }).map(([name, value]) => ({ name, value, domain: 'localhost', path: '/' }))
  );
  await context.route('**/api/**', async (route) => {
    const requisicao = route.request();
    const url = new URL(requisicao.url());
    const caminho = url.pathname;
    if (falhas.has(caminho) || falhas.has(`${caminho}${url.search}`)) {
      await route.fulfill({ status: 500, json: { statusCode: 500, message: 'Internal server error' } });
      return;
    }
    if (requisicao.method() !== 'GET') gravacoes.push({ metodo: requisicao.method(), caminho, corpo: requisicao.postDataJSON?.() });
    const resposta = respostas[`${requisicao.method()} ${caminho}`] ?? respostas[caminho];
    if (resposta !== undefined) {
      await route.fulfill({ json: typeof resposta === 'function' ? resposta(url, requisicao) : resposta });
      return;
    }
    let corpo = { itens: [], total: 0, pagina: 1, limite: 25 };
    if (caminho === '/api/auth/session') corpo = { autenticado: true, tenantSlug: 'cdn-sintetico', email: 'sintetico@example.test', papel, permissoes: permissoesConsole, destinoInicial: destino, expiraEm: '2030-01-01T12:00:00Z' };
    else if (caminho.endsWith('/prontuario')) corpo = { paciente: pacientes[0], resumo: { consultas: 0, formulariosPendentes: 0, respostas: 0, checkinsRapidos: 0, mensagens: 0, evolucoes: 0, tarefasPendentes: 0, indicadoresRecentes: [], leituraClinica: { deltaUltimaAvaliacao: [], deltaDesdeInicio: [], condutasVencendo: [] } }, linhaDoTempo: [] };
    else if (caminho.endsWith('/prioridade-acompanhamento')) corpo = { pacienteId, apurado: false, valorCalculado: { score: 0, faixa: 'baixa', fatores: [] }, valorEfetivo: { faixa: 'baixa', origem: 'calculado' } };
    else if (caminho.endsWith('/avaliacoes-antropometricas')) corpo = { avaliacoes: [], deltaUltimas: [] };
    else if (caminho.endsWith('/gestacoes')) corpo = { itens: [], proximoCursor: null };
    else if (caminho.endsWith('/acompanhamento-pediatrico')) corpo = { itens: [], registrosExaminados: 0, itensExibidos: 0, temMaisHistorico: false };
    else if (/\/(consultas-recentes|exames-laboratoriais|documentos|condutas-terapeuticas|evolucoes|evolucoes-fotograficas|evolucoes-fotograficas\/consentimentos|uploads)$/.test(caminho)) corpo = [];
    else if (caminho === '/api/profissionais') corpo = { itens: profissionais, total: profissionais.length };
    else if (caminho === '/api/pacientes') corpo = { itens: pacientes, total: pacientes.length };
    else if (['/api/agenda/consultas', '/api/agenda/feed', '/api/agenda/pacotes', '/api/agenda/tipos-atendimento', '/api/agenda/expediente', '/api/materiais', '/api/comunicacoes/canais', '/api/comunicacoes/templates', '/api/comunicacoes/mensagens'].includes(caminho)) corpo = [];
    else if (caminho === '/api/agenda/followups/padrao') corpo = { ativo: false, etapas: [], configurado: false };
    else if (caminho === '/api/comunicacoes/portal-paciente') corpo = { itens: [], pagina: 0, temMais: false };
    else if (caminho === '/api/agenda/agendamento-publico') corpo = null;
    else if (caminho === '/api/agenda/google/status') corpo = { conectado: false };
    else if (caminho === '/api/notificacoes') corpo = { naoLidas: 0, itens: [], resumos: [] };
    else if (caminho === '/api/portal/paciente') corpo = { paciente: { id: pacienteId, nome: 'Paciente Um Sintético', statusAdesao: 'aderente' }, perfil: { profissionalResponsavelId: 'cdn-prof-a', preferenciasContato: {} }, resumo: { consultasProximas: 0, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0 }, consultasProximas: [], formulariosPendentes: [], formulariosRespondidos: [], mensagensRecentes: [], notificacoesPaciente: [], planoAlimentar: null, linhaDoTempo: [], lgpd: { versaoAtual: '1', documentosLegais: [], consentimentos: [], solicitacoes: [] } };
    else if (caminho === '/api/portal/paciente/receitas') corpo = [];
    else if (caminho.endsWith('/preferencias/receitas')) corpo = { email: false, whatsapp: false, push: false };
    await route.fulfill({ json: corpo });
  });
  return { falhas, gravacoes };
}
