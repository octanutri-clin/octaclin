import AxeBuilder from '@axe-core/playwright';
import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { aguardarLayoutEstavel, aplicarEspacamentoDeTextoWcag, auditarReflow } from './apoio-reflow.mjs';
import { instante, pacienteId, pacientes, preparar } from './fixtures-console-sintetico.mjs';
import * as operacoes from './fixtures-operacoes.mjs';

/**
 * Toda tela do produto passa pelas regras automáticas de acessibilidade e cabe
 * em 320 e 640 CSS px (zoom de 400% e 200%). Rota nova entra nesta lista: o
 * teste final compara a lista com as pastas de `app/`.
 */
const ABAS_PRONTUARIO = ['resumo', 'evolucoes', 'historico', 'mensagens', 'antropometria', 'exames_laboratoriais', 'evolucao_fotografica', 'formularios', 'acompanhamento', 'plano_alimentar', 'condutas_terapeuticas', 'materiais', 'documentos', 'anexos', 'financeiro'];
const AREAS_OPERACOES = ['saude', 'rollout', 'incidentes', 'comunicacoes', 'lgpd', 'auditoria', 'filas'];
const pagina = (itens) => ({ itens, total: itens.length, pagina: 1, limite: 25 });
const longo = 'Participante Sintético com Nome Bastante Longo Para Testar Quebra';
const RESPOSTAS = {
  '/api/pacientes': { itens: [{ ...pacientes[0], nome: longo, contato: 'participante.sintetico.com.email.longo@example.test' }, pacientes[1]], total: 2 },
  '/api/dashboard/clinico': {
    contexto: { periodo: 'hoje', inicioEm: instante, fimEm: instante },
    indicadores: { consultasHoje: 1, proximas: 1, concluidas: 0, reagendadas: 0, canceladas: 0, faltas: 0, semRetorno30: 0, semRetorno60: 0, semRetorno90Mais: 0, formulariosPendentes: 0, tarefasVencidas: 0, solicitacoesPendentes: 0, comunicacoesEmAlerta: 0, pacientesRiscoAlto: 0 },
    atendimentos: [], semRetorno: [], tarefasVencidas: [], formulariosPendentes: [], solicitacoesPendentes: [], comunicacoes: [], alertas: [], selecaoObrigatoria: false
  },
  [`/api/pacientes/${pacienteId}`]: { ...pacientes[0], nome: longo },
  [`/api/pacientes/${pacienteId}/tarefas-acompanhamento`]: [],
  '/api/questionarios/modelos': [],
  '/api/biblioteca-perguntas': [],
  '/api/categorias-pergunta': [],
  '/api/automacoes/regras': [{ id: 'regra-sintetica', tenantId: 'cdn-tenant', profissionalId: 'cdn-prof-a', nome: 'Retomar contato após registro de hábitos atrasado', gatilho: { tipo: 'checkin.atrasado' }, condicoes: [{ campo: 'checkinsPerdidos', operador: 'maior_ou_igual', valor: 3 }], acoes: [{ tipo: 'notificar_profissional' }], ativa: false, criadoEm: instante }],
  '/api/automacoes/avaliacoes': [],
  '/api/portal/paciente/conversa': null,
  [`/api/pacientes/${pacienteId}/perfil-cadastro`]: { identificacao: { nomeUso: longo }, contato: { email: 'participante.sintetico@example.test', endereco: {} }, operacao: { tags: [] } },
  [`/api/pacientes/${pacienteId}/perfil-cadastro/fiscal`]: {},
  [`/api/pacientes/${pacienteId}/perfil-cadastro/qualidade-acesso`]: { percentualPreenchido: 40, secoes: [{ secao: 'contato', titulo: 'Contato', camposFaltantes: ['Celular', 'Canal preferido'], preenchidos: 1, total: 3 }], possiveisDuplicidades: [], acessoPortal: { status: 'nao_convidado', aceites: [] } },
  '/api/cliente/resumo': {
    conta: { tenantId: 'cdn-tenant', nome: 'Clínica Sintética', slug: 'clinica-sintetica', status: 'ativo', criadoEm: instante, atualizadoEm: instante },
    assinatura: { plano: 'Profissional', planoId: 'profissional', status: 'trial', origem: 'manual_admin', renovacaoEm: instante, limites: { usuariosAdministrativos: 3, pacientes: 100, mensagensMes: 1000, formulariosAtivos: 20, armazenamentoMb: 2048 }, uso: { usuariosAdministrativos: 3, pacientes: 82, mensagensMes: 790, formulariosAtivos: 12, armazenamentoMb: 640 }, alertas: [{ recurso: 'usuariosAdministrativos', uso: 3, limite: 3, percentual: 100, status: 'excedido' }] },
    usuarios: { totalAtivos: 4, clientes: 1, profissionais: 2, pacientes: 1 },
    acesso: { usuarioId: 'cdn-u-c', papel: 'Client', escopoDados: 'conta_cliente', destinoInicial: '/cliente' }
  },
  '/api/cliente/configuracoes': { tenantId: 'cdn-tenant', nome: 'Clínica Sintética', slug: 'clinica-sintetica', status: 'ativo', timezone: 'America/Sao_Paulo', idioma: 'pt-BR', canaisPadrao: { email: true, whatsapp: true, googleCalendar: true }, marca: { nomeExibido: 'Clínica Sintética', emailRemetente: 'contato@example.test', corPrimaria: '#197d8f' }, atualizadoEm: instante },
  '/api/cliente/perfil-empresa': { tenantId: 'cdn-tenant', tipoPessoa: 'pj', documento: '', nomeLegal: 'Clínica Sintética', nomeFantasia: 'Clínica Sintética', responsavel: {}, endereco: {}, contatos: {}, fiscal: {}, atualizadoEm: instante },
  '/api/cliente/modelos-documento': [],
  '/api/cliente/painel-operacao': { mes: '2026-10', timezone: 'America/Sao_Paulo', pacientes: { novos: 3, ativos: 40, emRisco: 2 }, retorno: { pacientesElegiveis: 10, pacientesSemProximaConsulta: 4, percentualSemProximaConsulta: 40, pacientesComHistorico: 8, intervaloMedianoDias: 30 }, faltasPorHorario: { desfechos: 20, faltas: 2, taxaFalta: 10, faixas: [{ inicioHora: 8, fimHora: 12, desfechos: 20, faltas: 2, taxaFalta: 10 }], possuiFaixasSuprimidas: true }, respostaFormularios: { respostasValidas: 5, medianaSegundos: 3600 }, consultasSemProfissional: 1, profissionais: [{ id: 'cdn-prof-a', nome: longo, pacientesResponsaveis: 20, consultas: 15, concluidas: 12, faltas: 1, canceladas: 2, taxaConclusao: 80, taxaNoShow: 7, arquivado: false, minutosDisponiveis: 4800, minutosOcupados: 2400, ocupacaoPercentual: 50, consultasForaExpediente: 1 }] },
  '/api/operacoes/resumo': operacoes.resumoOperacionalFixture,
  '/api/operacoes/alertas': operacoes.alertasOperacionaisFixture,
  '/api/operacoes/rollout': operacoes.rolloutOperacionalFixture,
  '/api/operacoes/feature-flags': operacoes.featureFlagsOperacoesFixture,
  '/api/operacoes/tenants': operacoes.tenantsOperacoesFixture,
  '/api/operacoes/outbox/falhas': operacoes.falhasOutboxFixture,
  '/api/operacoes/outbox/falhas/paginada': pagina(operacoes.falhasOutboxFixture),
  '/api/operacoes/mobile/sincronizacoes': operacoes.sincronizacoesMobileFixture,
  '/api/operacoes/auditoria': operacoes.auditoriaOperacionalFixture,
  '/api/operacoes/auditoria/paginada': pagina(operacoes.auditoriaOperacionalFixture),
  '/api/operacoes/comunicacoes/falhas': operacoes.falhasComunicacaoFixture,
  '/api/operacoes/lgpd/solicitacoes': operacoes.solicitacoesLgpdFixture,
  '/api/operacoes/lgpd/retencao': operacoes.retencaoLgpdFixture,
  '/api/operacoes/lgpd/eventos-google': { aguardando: 0, total: 0, depoisDe: null, proxima: null, itens: [] },
  '/api/operacoes/assinaturas/solicitacoes': operacoes.solicitacoesAssinaturaFixture
};
for (const base of ['/api/profissional/integracoes', '/api/cliente/integracoes']) {
  Object.assign(RESPOSTAS, {
    [`${base}/acesso`]: { escoposApi: ['pacientes:ler', 'agenda:ler'], eventosWebhook: ['paciente.criado'] },
    [`${base}/chaves`]: [{ id: 'chave-sintetica', nome: 'Chave sintética de integração', prefixo: 'sintetico', escopos: ['pacientes:ler'], criadoEm: instante }],
    [`${base}/webhooks`]: [{ id: 'webhook-sintetico', nome: 'Aviso sintético', url: 'https://example.test/um/endereco/bastante/longo/para/testar/quebra', eventos: ['paciente.criado'], ativo: true, criadoEm: instante, atualizadoEm: instante }],
    [`${base}/entregas`]: [],
    [`${base}/permissoes-profissionais`]: []
  });
}
const TELAS = [
  ...['/login', '/esqueci-senha', '/recuperar-senha?token=sintetico', '/primeiro-acesso?token=sintetico', '/offline'].map((rota) => ({ rota, papel: null })),
  ...['/dashboard', '/agenda', '/pacientes', '/pacientes/novo', `/pacientes/${pacienteId}/editar`, `/pacientes/${pacienteId}/representantes`, '/checkins/revisoes', '/questionarios', '/questionarios/revisoes', '/comunicacoes', '/automacoes', '/ia', '/gamificacao', '/gamificacao/piloto', '/profissionais', '/integracoes', '/operacoes', ...AREAS_OPERACOES.map((area) => `/operacoes?area=${area}`), '/conta/ajuda', '/conta/novidades', '/conta/delegacao', '/conta/sessoes'].map((rota) => ({ rota, papel: 'SuperAdmin' })),
  ...ABAS_PRONTUARIO.map((aba) => ({ rota: `/pacientes/${pacienteId}?aba=${aba}`, papel: 'Professional' })),
  ...['/cliente', '/cliente/gamificacao-piloto'].map((rota) => ({ rota, papel: 'Client' })),
  ...['/portal', '/portal/agenda', '/portal/checkins', '/portal/formularios', '/portal/gamificacao', '/portal/mais', '/portal/mensagens', '/portal/perfil', '/portal/plano', '/portal/privacidade', '/portal/receitas', '/portal/restricoes'].map((rota) => ({ rota, papel: 'Patient' }))
];

for (const { rota, papel } of TELAS) {
  test(`${rota} (${papel ?? 'sem login'}): acessibilidade e zoom`, async ({ context, page }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'As larguras são definidas pelo próprio teste.');
    if (papel) await preparar(context, { papel, respostas: RESPOSTAS });
    await page.goto(rota);
    await expect(page.locator('main').first()).toBeVisible({ timeout: 30_000 });
    await aguardarLayoutEstavel(page);
    await expect(page.getByText('Algo deu errado')).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((item) => `${item.id}: ${item.nodes.map((no) => no.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
    for (const largura of [640, 320]) {
      await page.setViewportSize({ width: largura, height: 512 });
      await auditarReflow(page, `${rota} @ ${largura}`);
    }
    await aplicarEspacamentoDeTextoWcag(page);
    await auditarReflow(page, `${rota} @ 320 + espaçamento`);
  });
}

test('toda página de app/ está na lista', () => {
  const app = new URL('../../app/', import.meta.url);
  const rotas = readdirSync(app, { recursive: true }).map(String).filter((arquivo) => /(^|[\\/])page\.tsx$/.test(arquivo))
    .map((arquivo) => `/${arquivo.replace(/\\/g, '/').replace(/\/?page\.tsx$/, '')}`);
  // Cobertas com dados próprios em `reflow-visual`, `acessibilidade` e `fase-309-notificacoes`.
  const emOutrosTestes = ['/agendar/[token]', '/formularios/[token]', '/conta/notificacoes', '/'];
  const cobertas = new Set(TELAS.map(({ rota }) => rota.split('?')[0].replace(pacienteId, '[id]')));
  expect(rotas.filter((rota) => !cobertas.has(rota) && !emOutrosTestes.includes(rota))).toEqual([]);
});
