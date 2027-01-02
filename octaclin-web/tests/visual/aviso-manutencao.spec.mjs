import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// O aviso sai da configuração do servidor. Rode com OCTACLIN_AVISO_MANUTENCAO=2031-01-12T22:00/2031-01-12T23:30.
test.skip(process.env.OCTACLIN_AVISO_MANUTENCAO !== '2031-01-12T22:00/2031-01-12T23:30', 'precisa do servidor com o aviso configurado');

const webUrl = process.env.E2E_WEB_URL ?? 'http://localhost:3000';
const faixa = (page) => page.getByRole('complementary', { name: 'Manutenção programada' });
const json = (corpo) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) });

async function entrar(page) {
  const permissoes = ['console.acessar', 'pacientes.listar', 'pacientes.ler'];
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', url: webUrl },
    { name: 'octaclin_refresh_token', value: 'fake', url: webUrl },
    { name: 'octaclin_papel', value: 'Professional', url: webUrl },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/pacientes'), url: webUrl },
    { name: 'octaclin_permissoes', value: encodeURIComponent(JSON.stringify(permissoes)), url: webUrl }
  ]);
  await page.route('**/api/auth/session', (r) => r.fulfill(json({ autenticado: true, apiUrl: 'http://backend.test', tenantSlug: 'clinica-sintetica', email: 'pro@example.com', expiraEm: '2032-08-23T10:00:00.000Z', papel: 'Professional', permissoes, destinoInicial: '/pacientes' })));
  await page.route('**/api/profissionais?**', (r) => r.fulfill(json({ itens: [], total: 0 })));
  await page.route('**/api/pacientes?**', (r) => r.fulfill(json({ itens: [], total: 0 })));
  await page.route('**/api/pacientes/filtros-salvos', (r) => r.fulfill(json({ itens: [] })));
}

test('aviso de manutenção aparece no login e dentro do console, com dia e hora', async ({ page }) => {
  await page.goto('/login');
  await expect(faixa(page)).toContainText('domingo, 12/01, das 22:00 às 23:30 (horário de Brasília)');
  const axe = await new AxeBuilder({ page }).include('aside[aria-label="Manutenção programada"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations).toEqual([]);

  await entrar(page);
  await page.goto('/pacientes');
  await expect(page.getByRole('heading', { name: 'Pacientes', level: 1 })).toBeVisible();
  await expect(faixa(page)).toBeVisible();
  // A faixa empurra a tela para baixo; não cobre o cabeçalho nem cria rolagem lateral.
  const [aviso, conteudo] = [await faixa(page).boundingBox(), await page.locator('main').first().boundingBox()];
  expect(conteudo.y).toBeGreaterThanOrEqual(aviso.y + aviso.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('aviso de manutenção some sozinho quando a janela termina, com a página aberta', async ({ page }) => {
  await page.clock.install({ time: new Date('2031-01-13T02:28:00.000Z') });
  await page.goto('/login');
  await expect(faixa(page)).toBeVisible();
  await page.clock.fastForward('05:00');
  await expect(faixa(page)).toHaveCount(0);
});

test('a faixa recolhida diz dia e hora em uma linha e continua recolhida ao trocar de tela', async ({ page }) => {
  await page.goto('/login');
  const alturaAberta = (await faixa(page).boundingBox()).height;
  await faixa(page).getByRole('button', { name: 'Recolher o aviso de manutenção' }).click();
  await expect(faixa(page)).toContainText('Manutenção: domingo, 12/01, às 22:00');
  await expect(faixa(page)).not.toContainText('ficará fora do ar');
  expect((await faixa(page).boundingBox()).height).toBeLessThanOrEqual(alturaAberta);
  const axe = await new AxeBuilder({ page }).include('aside[aria-label="Manutenção programada"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations).toEqual([]);
  await page.evaluate(() => window.next.router.push('/esqueci-senha'));
  await expect(page).toHaveURL(/\/esqueci-senha$/, { timeout: 30_000 });
  await expect(faixa(page)).not.toContainText('ficará fora do ar');
  await faixa(page).getByRole('button', { name: 'Mostrar o aviso de manutenção completo' }).click();
  await expect(faixa(page)).toContainText('ficará fora do ar');
});

test('na última hora a faixa recolhida volta aberta e não recolhe mais', async ({ page }) => {
  await page.clock.install({ time: new Date('2031-01-12T23:55:00.000Z') });
  await page.goto('/login');
  await faixa(page).getByRole('button', { name: 'Recolher o aviso de manutenção' }).click();
  await expect(faixa(page)).not.toContainText('ficará fora do ar');
  await page.clock.fastForward('10:00');
  await expect(faixa(page)).toContainText('ficará fora do ar');
  await expect(faixa(page).getByRole('button')).toHaveCount(0);
});
