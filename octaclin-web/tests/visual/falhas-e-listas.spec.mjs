import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Só dados sintéticos. Cobre: repetir a leitura que falhou, mensagem em português quando a internet cai,
// lista longa com o total à vista, rolagem sobre campo numérico e volta à mesma área ao recarregar.
const json = (corpo, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
const em = (caminho) => (url) => url.pathname === caminho;

async function entrar(page, papel, permissoes, destino) {
  const cookie = (name, value) => ({ name, value, domain: 'localhost', path: '/' });
  await page.context().addCookies([
    cookie('octaclin_access_token', 'fake'), cookie('octaclin_refresh_token', 'fake'), cookie('octaclin_papel', papel),
    cookie('octaclin_permissoes', encodeURIComponent(JSON.stringify(permissoes))), cookie('octaclin_destino_inicial', encodeURIComponent(destino))
  ]);
  await page.route('**/api/**', (rota) => rota.fulfill(json({ mensagem: 'Fora deste teste.' }, 503)));
  await page.route('**/api/auth/session', (rota) => rota.fulfill(json({ autenticado: true, papel, permissoes, destinoInicial: destino,
    email: 'pessoa@exemplo.test', tenantSlug: 'clinica-sintetica', apiUrl: 'http://backend.test', expiraEm: '2030-01-01T00:00:00.000Z' })));
  await page.route('**/api/notificacoes**', (rota) => rota.fulfill(json({ naoLidas: 0, itens: [] })));
}

const semRolagemLateral = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

for (const fila of [
  { nome: 'registros de hábitos', rota: '/checkins/revisoes', api: '/api/checkins/revisoes/pendentes', falha: 'Não foi possível carregar os registros pendentes.', vazio: 'Nenhum registro pendente nesta página.', regiao: 'Registros de hábitos aguardando revisão' },
  { nome: 'formulários', rota: '/questionarios/revisoes', api: '/api/questionarios/revisoes/pendentes', falha: 'Não foi possível carregar a fila de revisão.', vazio: 'Nenhuma resposta pendente nesta página.', regiao: 'Formulários aguardando revisão' }
]) {
  test(`fila de ${fila.nome}: a falha fica na lista e o botão tenta de novo`, async ({ page }) => {
    await entrar(page, 'Professional', ['questionarios.ler', 'pacientes.ler', 'pacientes.gerenciar'], '/questionarios');
    let falhar = true;
    await page.route(em(fila.api), (rota) => falhar ? rota.abort('internetdisconnected') : rota.fulfill(json({ pagina: 1, tamanho: 20, total: 0, itens: [] })));
    await page.goto(fila.rota);
    const regiao = page.getByRole('region', { name: fila.regiao });
    await expect(regiao.getByRole('alert')).toContainText(fila.falha);
    await expect(regiao.getByText('Carregando fila…')).toHaveCount(0);
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
    await semRolagemLateral(page);
    falhar = false;
    await regiao.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(regiao.getByText(fila.vazio)).toBeVisible();
    await expect(regiao.getByRole('alert')).toHaveCount(0);
  });
}

test('revisão de formulário exige a leitura antes de confirmar', async ({ page }) => {
  await entrar(page, 'Professional', ['questionarios.ler', 'pacientes.ler', 'pacientes.gerenciar'], '/questionarios');
  const envioId = '00000000-0000-4000-8000-000000000333';
  const enviados = [];
  await page.route(em('/api/questionarios/revisoes/pendentes'), (rota) => rota.fulfill(json({ pagina: 1, tamanho: 20, total: enviados.length ? 0 : 1,
    itens: enviados.length ? [] : [{ id: envioId, pacienteId: 'p-1', pacienteNome: 'Paciente Sintético', respondidoEm: '2026-09-30T12:00:00Z' }] })));
  await page.route(em(`/api/questionarios/envios/${envioId}/revisar`), (rota) => { enviados.push(rota.request().postDataJSON()); return rota.fulfill(json({ id: envioId })); });
  await page.route(em(`/api/questionarios/revisoes/${envioId}`), (rota) => rota.fulfill(json({ id: envioId, titulo: 'Questionário sintético', pacienteId: 'p-1', pacienteNome: 'Paciente Sintético', respondidoEm: '2026-09-30T12:00:00Z',
      versaoHistoricaDisponivel: true, comprovanteLeitura: 'recibo-sintetico', respostas: [] })));
  await page.goto('/questionarios/revisoes');
  await page.getByRole('button', { name: /Paciente Sintético/ }).click();
  const resposta = page.getByRole('region', { name: 'Resposta selecionada' });
  await expect(resposta.getByRole('heading', { name: 'Questionário sintético' })).toBeVisible();
  const concluir = resposta.getByRole('button', { name: /revis/i });
  await expect(concluir).toBeDisabled();
  await resposta.getByRole('checkbox').check();
  await concluir.click();
  await expect.poll(() => enviados).toEqual([{ comprovanteLeitura: 'recibo-sintetico' }]);
  await expect(page.getByText('Nenhuma resposta pendente nesta página.')).toBeVisible();
});

test('rolar a página sobre um campo numérico não troca o valor', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Roda do mouse só existe no computador.');
  await entrar(page, 'Professional', ['questionarios.ler'], '/questionarios');
  await page.goto('/questionarios/revisoes');
  await expect(page.getByRole('heading', { name: /Pendentes/ })).toBeVisible();
  await page.evaluate(() => {
    const campo = Object.assign(document.createElement('input'), { type: 'number', value: '10', id: 'numero-sintetico' });
    campo.style.cssText = 'position:fixed;top:300px;left:400px;z-index:9999;width:120px;height:40px';
    document.body.append(campo);
    document.body.style.minHeight = '3000px';
    campo.focus();
  });
  const campo = page.locator('#numero-sintetico');
  await campo.hover();
  await page.mouse.wheel(0, 100);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(campo).toHaveValue('10');
  await expect(campo).not.toBeFocused();
});

test('Operações volta para a mesma área ao recarregar e ignora área desconhecida', async ({ page }) => {
  await entrar(page, 'SuperAdmin', ['console.acessar', 'operacoes.auditoria.ler'], '/operacoes');
  await page.goto('/operacoes');
  await page.getByRole('tab', { name: 'LGPD' }).click();
  await expect(page).toHaveURL(/\/operacoes\?area=lgpd$/);
  await page.reload();
  await expect(page.getByRole('tab', { name: 'LGPD' })).toHaveAttribute('aria-selected', 'true');
  for (const desconhecida of ['outra', 'grupos']) {
    await page.goto(`/operacoes?area=${desconhecida}`);
    await expect(page.getByText('clinica-sintetica em http://backend.test')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Saúde' })).toHaveAttribute('aria-selected', 'true');
  }
});

test('portal mostra as primeiras notificações e abre todas', async ({ page }) => {
  await entrar(page, 'Patient', [], '/portal');
  const notificacoesPaciente = Array.from({ length: 8 }, (_, indice) => ({ id: `n-${indice}`, titulo: `Aviso sintético ${indice + 1}`, canal: 'push', status: 'enviado', criadoEm: '2026-09-30T12:00:00Z' }));
  await page.route(em('/api/portal/paciente'), (rota) => rota.fulfill(json({
    paciente: { id: 'paciente-1', nome: 'Paciente Sintético', statusAdesao: 'aderente' }, perfil: { preferenciasContato: { email: true, whatsapp: false } },
    resumo: { consultasProximas: 0, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0, tarefasPendentes: 0, materiaisDisponiveis: 0, checkinsRecentes: 0, notificacoesPendentes: 0, notificacoesHistorico: 8 },
    evolucaoPeso: [], progresso: { metricas: [], marcos: [] }, consultasProximas: [], formulariosPendentes: [], formulariosRespondidos: [],
    mensagensRecentes: [], notificacoesPaciente, tarefasAcompanhamento: [], materiaisDisponiveis: [], diariosRecentes: [], lgpd: { consentimentos: [], solicitacoes: [] }
  })));
  await page.route(em('/api/portal/paciente/conversa'), (rota) => rota.fulfill(json(null)));
  await page.goto('/portal/mensagens');
  await expect(page.getByText(/^Aviso sintético/)).toHaveCount(6);
  const botao = page.getByRole('button', { name: 'Ver todas as 8 notificações' });
  await expect(botao).toHaveAttribute('aria-expanded', 'false');
  await botao.click();
  await expect(page.getByText(/^Aviso sintético/)).toHaveCount(8);
  await expect(page.getByRole('button', { name: 'Mostrar menos notificações' })).toHaveAttribute('aria-expanded', 'true');
  await semRolagemLateral(page);
});
