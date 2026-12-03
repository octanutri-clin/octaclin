import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// FOOD06 P3-9 (NUX-26 / NUX-C1): "Restrições do portal" no painel "Hoje" (título NUX-B1 e contagens NUX-A3 na P3-10). Dados sintéticos e BFF simulado. Não prova
// concessão, carteira nem tenant (isso é do backend, no unitário, no HTTP com guardas reais e no PostgreSQL); prova o que a
// tela mostra, esconde, relê e não guarda.

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const P1 = '33333333-3333-4333-8333-333333333333';
const P2 = '44444444-4444-4444-8444-444444444444';
const JULIA = { pacienteId: P1, nome: 'Júlia Sintética', informacoes: 1, pedidos: 1, maisAntigaEm: '2026-11-12T10:00:00.000Z' };
const MARCOS = { pacienteId: P2, nome: 'Marcos Sintético', informacoes: 0, pedidos: 1, maisAntigaEm: '2026-12-01T10:00:00.000Z' };
const json = (route, status, corpo) => route.fulfill({ status, contentType: 'application/json', headers: { 'cache-control': 'private, no-store' }, body: JSON.stringify(corpo) });
const bloco = (page) => page.getByRole('region', { name: 'Restrições do portal' });

async function preparar(page, { papel = 'Professional', disponivel = true, pendencias = () => ({ pacientes: [JULIA, MARCOS], maisPacientes: false }) } = {}) {
  const pedidos = [];
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: papel, domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/dashboard'), domain: 'localhost', path: '/' }
  ]);
  const permissoes = ['console.acessar', 'dashboard.ler', 'pacientes.ler'];
  await page.route((url) => url.pathname === '/api/auth/session', (route) => json(route, 200, { autenticado: true, apiUrl: 'http://localhost:3001',
    tenantSlug: 'clinica-sintetica', email: 'profissional@example.test', expiraEm: '2026-12-30T12:00:00.000Z', papel, permissoes, destinoInicial: '/dashboard' }));
  await page.route((url) => url.pathname === '/api/auth/permissoes', (route) => json(route, 200, { papel, permissoes }));
  await page.route((url) => url.pathname.startsWith('/api/notificacoes'), (route) => json(route, 200, { naoLidas: 0, itens: [], resumos: [] }));
  await page.route((url) => url.pathname === '/api/dashboard/clinico', (route) => json(route, 200, {
    contexto: { periodo: 'hoje', inicioEm: '2026-12-03T00:00:00.000Z', fimEm: '2026-12-03T23:59:59.999Z' },
    indicadores: { consultasHoje: 0, proximas: 0, concluidas: 0, reagendadas: 0, canceladas: 0, faltas: 0, semRetorno30: 0, semRetorno60: 0,
      semRetorno90Mais: 0, formulariosPendentes: 0, tarefasVencidas: 0, solicitacoesPendentes: 0, comunicacoesEmAlerta: 0, pacientesRiscoAlto: 0 },
    atendimentos: [], semRetorno: [], tarefasVencidas: [], formulariosPendentes: [], solicitacoesPendentes: [], comunicacoes: [], alertas: [], selecaoObrigatoria: false
  }));
  await page.route((url) => url.pathname === '/api/restricoes/equipe/disponibilidade', (route) => {
    pedidos.push({ caminho: '/api/restricoes/equipe/disponibilidade' });
    return json(route, 200, { habilitada: disponivel });
  });
  await page.route((url) => url.pathname === '/api/profissional/restricoes/pendencias', (route) => {
    pedidos.push({ caminho: '/api/profissional/restricoes/pendencias', metodo: route.request().method(), corpo: route.request().postData() });
    const r = pendencias();
    return typeof r === 'number' ? json(route, r, { mensagem: 'CANARIO_PRIVADO' }) : json(route, 200, r);
  });
  return { pedidos };
}

async function semViolacoes(page) {
  const { violations } = await new AxeBuilder({ page }).include('section[aria-labelledby="restricoes-para-conferir"]').withTags(TAGS).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(',')}`)).toEqual([]);
}

test.describe('FOOD06 P3-9 — restrições para conferir no painel', () => {
  test('lista nome, informações e pedidos à parte, data da mais antiga, na ordem recebida, com link direto para a aba; nada guardado', async ({ page }) => {
    const { pedidos } = await preparar(page);
    await page.goto('/dashboard');
    const regiao = bloco(page);
    await expect(regiao.getByText('Informações para conferir e pedidos para responder, enviados pelo portal.')).toBeVisible();
    const itens = regiao.getByRole('listitem');
    await expect(itens).toHaveCount(2);
    await expect(itens.nth(0)).toContainText('Júlia Sintética');
    await expect(itens.nth(0)).toContainText('1 informação · 1 pedido · o mais antigo chegou em 12/11/2026');
    await expect(itens.nth(1)).toContainText('Marcos Sintético');
    await expect(itens.nth(1)).toContainText('1 pedido · chegou em 01/12/2026');
    await expect(regiao.getByRole('link', { name: 'Abrir restrições de Júlia Sintética' })).toHaveAttribute('href', `/pacientes/${P1}?aba=restricoes`);
    await expect(regiao).not.toContainText('CANARIO');
    const chamada = pedidos.find((p) => p.caminho === '/api/profissional/restricoes/pendencias');
    expect(chamada).toMatchObject({ metodo: 'POST', corpo: '{}' });
    await semViolacoes(page);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    const guardado = await page.evaluate(async () => {
      const web = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
      const caches = 'caches' in window ? await Promise.all((await window.caches.keys()).map(async (k) => (await (await window.caches.open(k)).keys()).map((r) => r.url))) : [];
      return { web, caches: caches.flat() };
    });
    expect(guardado.web).not.toMatch(/Sintétic|restricoes/);
    expect(guardado.caches.filter((u) => u.includes('/api/'))).toEqual([]);
  });

  test('só com teclado: Tab chega ao link de cada paciente, com foco visível, e Enter abre a aba de restrições (NUX-B5)', async ({ page }) => {
    await preparar(page);
    await page.goto('/dashboard');
    const link = bloco(page).getByRole('link', { name: 'Abrir restrições de Júlia Sintética' });
    await expect(link).toBeVisible();
    let chegou = false;
    for (let i = 0; i < 80 && !chegou; i++) {
      await page.keyboard.press('Tab');
      chegou = await link.evaluate((el) => el === document.activeElement);
    }
    expect(chegou).toBe(true);
    const contorno = await link.evaluate((el) => { const s = getComputedStyle(el); return { estilo: s.outlineStyle, largura: parseFloat(s.outlineWidth), sombra: s.boxShadow }; });
    expect(contorno.estilo !== 'none' && contorno.largura > 0 || contorno.sombra !== 'none').toBe(true);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/pacientes/${P1}\\?aba=restricoes$`));
  });

  test('vazio diz que se refere ao portal (NUX-A1); mais de 50 pacientes mostra o aviso', async ({ page }) => {
    let resposta = { pacientes: [], maisPacientes: false };
    await preparar(page, { pendencias: () => resposta });
    await page.goto('/dashboard');
    await expect(bloco(page).getByText('Nada do portal para conferir')).toBeVisible();
    await expect(bloco(page).getByText('Informações e pedidos enviados pelo portal aparecerão aqui.')).toBeVisible();
    resposta = { pacientes: [JULIA], maisPacientes: true };
    await page.reload();
    await expect(bloco(page).getByText('Mostrando os 50 pacientes com pendências mais antigas.')).toBeVisible();
  });

  test('relê ao voltar a ser exibido (NUX-A2): item conferido some sem recarregar a página', async ({ page }) => {
    let resposta = { pacientes: [JULIA, MARCOS], maisPacientes: false };
    await preparar(page, { pendencias: () => resposta });
    await page.goto('/dashboard');
    await expect(bloco(page).getByRole('listitem')).toHaveCount(2);
    resposta = { pacientes: [MARCOS], maisPacientes: false };
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(bloco(page).getByRole('listitem')).toHaveCount(1);
    await expect(bloco(page)).not.toContainText('Júlia Sintética');
  });

  test('falha mostra mensagem fixa com "tentar de novo", sem texto do servidor; depois carrega', async ({ page }) => {
    let resposta = 503;
    await preparar(page, { pendencias: () => resposta });
    await page.goto('/dashboard');
    const regiao = bloco(page);
    await expect(regiao.getByRole('alert')).toContainText('Não foi possível carregar as restrições do portal.');
    await expect(regiao).not.toContainText('CANARIO');
    await semViolacoes(page);
    resposta = { pacientes: [JULIA], maisPacientes: false };
    await regiao.getByRole('button', { name: /Tentar/ }).click();
    await expect(regiao.getByRole('listitem')).toHaveCount(1);
  });

  test('área desligada: o bloco não aparece e a lista não é consultada', async ({ page }) => {
    const desligada = await preparar(page, { disponivel: false });
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Pendentes', exact: true })).toBeVisible();
    await expect(bloco(page)).toHaveCount(0);
    expect(desligada.pedidos.filter((p) => p.caminho === '/api/profissional/restricoes/pendencias')).toEqual([]);
  });

  test('sem a concessão (403): o bloco some sem mensagem', async ({ page }) => {
    await preparar(page, { pendencias: () => 403 });
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Pendentes', exact: true })).toBeVisible();
    await expect.poll(async () => bloco(page).count()).toBe(0);
    await expect(page.locator('body')).not.toContainText('CANARIO');
  });

  test('colaborador não chega ao painel "Hoje" e não consulta a lista', async ({ page }) => {
    const { pedidos } = await preparar(page, { papel: 'Collaborator' });
    await page.goto('/dashboard');
    await expect(page.getByText('Você não tem permissão para acessar aquela página.')).toBeVisible();
    await expect(bloco(page)).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho === '/api/profissional/restricoes/pendencias')).toEqual([]);
  });
});
