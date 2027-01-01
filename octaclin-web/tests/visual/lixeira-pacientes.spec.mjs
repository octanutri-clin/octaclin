import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const webUrl = process.env.E2E_WEB_URL ?? 'http://localhost:3000';
const PERMISSOES = ['console.acessar', 'pacientes.listar', 'pacientes.ler', 'pacientes.gerenciar', 'profissionais.ler'];
const profissional = { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-1', nome: 'Dra. Sintética', criadoEm: '2026-08-22T10:00:00.000Z' };
const json = (corpo, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(corpo) });

async function preparar(page, { papel = 'Professional', permissoes = PERMISSOES } = {}) {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', url: webUrl },
    { name: 'octaclin_refresh_token', value: 'fake', url: webUrl },
    { name: 'octaclin_papel', value: papel, url: webUrl },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/pacientes'), url: webUrl },
    { name: 'octaclin_permissoes', value: encodeURIComponent(JSON.stringify(permissoes)), url: webUrl }
  ]);
  await page.route('**/api/auth/session', (r) => r.fulfill(json({ autenticado: true, apiUrl: 'http://backend.test', tenantSlug: 'clinica-sintetica', email: 'pro@example.com', expiraEm: '2030-08-23T10:00:00.000Z', papel, permissoes, destinoInicial: '/pacientes' })));
  await page.route('**/api/profissionais?**', (r) => r.fulfill(json({ itens: [profissional], total: 1 })));
  await page.route('**/api/pacientes?**', (r) => r.fulfill(json({ itens: [], total: 0 })));
  await page.route('**/api/pacientes/filtros-salvos', (r) => r.fulfill(json({ itens: [] })));
}

const arquivados = Array.from({ length: 130 }, (_, i) => ({
  id: `arquivado-${i + 1}`, tenantId: 'tenant-1', profissionalResponsavelId: profissional.id, nome: i === 119 ? 'José Sintético' : `Paciente Sintético ${i + 1}`,
  statusAdesao: 'novo', criadoEm: '2026-08-22T10:00:00.000Z', arquivadoEm: '2026-08-22T10:00:00.000Z'
}));
const lixeira = (page) => page.getByRole('dialog', { name: 'Lixeira de pacientes' });

/** O servidor de mentira pagina e restaura como o de verdade. */
async function abrir(page, { falharPagina = () => false } = {}) {
  await preparar(page);
  let atuais = [...arquivados];
  const pedidos = [];
  await page.route('**/api/pacientes/arquivados**', (r) => {
    const url = new URL(r.request().url());
    const pagina = Number(url.searchParams.get('pagina'));
    const limite = Number(url.searchParams.get('limite'));
    pedidos.push(url.search);
    if (falharPagina(pagina)) return r.fulfill(json({ mensagem: 'Falha sintética.' }, 503));
    return r.fulfill(json({ itens: atuais.slice((pagina - 1) * limite, pagina * limite), total: atuais.length }));
  });
  await page.route('**/api/pacientes/*/restaurar', (r) => {
    const id = new URL(r.request().url()).pathname.split('/').at(-2);
    atuais = atuais.filter((item) => item.id !== id);
    return r.fulfill({ status: 204 });
  });
  await page.goto('/pacientes');
  await page.getByRole('button', { name: 'Lixeira' }).click();
  await expect(lixeira(page)).toBeVisible();
  return pedidos;
}

test.describe('lixeira com mais de uma página', () => {
  test('diz quantos faltam e carrega o restante, com o teclado no primeiro nome novo', async ({ page }) => {
    await abrir(page);
    await expect(lixeira(page).getByText('Mostrando 100 de 130')).toBeVisible();
    await lixeira(page).getByRole('button', { name: 'Carregar mais' }).click();
    await expect(lixeira(page).getByText('Mostrando 130 de 130')).toBeVisible();
    await expect(lixeira(page).getByRole('listitem').nth(100)).toBeFocused();
    await expect(lixeira(page).getByRole('button', { name: 'Carregar mais' })).toHaveCount(0);
    const axe = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations).toEqual([]);
  });

  test('a busca percorre a lixeira inteira, ignora acento e não leva o nome ao servidor', async ({ page }) => {
    const pedidos = await abrir(page);
    await lixeira(page).getByLabel('Buscar por nome').fill('jose');
    await expect(lixeira(page).getByText('1 de 130 com esse nome')).toBeVisible();
    await expect(lixeira(page).getByRole('listitem')).toHaveText([/José Sintético/]);
    expect(pedidos.join('')).not.toContain('jose');
    await lixeira(page).getByLabel('Buscar por nome').fill('ninguém');
    await expect(lixeira(page).getByText('0 de 130 com esse nome')).toBeVisible();
  });

  test('restaurar antes de carregar mais não pula ninguém', async ({ page }) => {
    await abrir(page);
    for (const nome of ['Paciente Sintético 1', 'Paciente Sintético 2']) {
      await lixeira(page).getByRole('listitem').filter({ has: page.getByText(nome, { exact: true }) }).getByRole('button', { name: 'Restaurar' }).click();
      await expect(lixeira(page).getByText(nome, { exact: true })).toHaveCount(0);
    }
    await expect(lixeira(page).getByText('Mostrando 98 de 128')).toBeVisible();
    await lixeira(page).getByRole('button', { name: 'Carregar mais' }).click();
    await expect(lixeira(page).getByText('Mostrando 100 de 128')).toBeVisible();
    await lixeira(page).getByRole('button', { name: 'Carregar mais' }).click();
    await expect(lixeira(page).getByText('Mostrando 128 de 128')).toBeVisible();
    await expect(lixeira(page).getByText('Paciente Sintético 102', { exact: true })).toHaveCount(1);
  });

  test('falha no meio da busca diz que a conferência ficou incompleta e permite tentar de novo', async ({ page }) => {
    let falhar = true;
    await abrir(page, { falharPagina: (pagina) => pagina > 1 && falhar });
    await lixeira(page).getByLabel('Buscar por nome').fill('José');
    await expect(lixeira(page).getByRole('alert')).toBeVisible();
    await expect(lixeira(page).getByText('Só 100 foram conferidos')).toBeVisible();
    falhar = false;
    await lixeira(page).getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(lixeira(page).getByText('1 de 130 com esse nome')).toBeVisible();
    await expect(lixeira(page).getByRole('alert')).toHaveCount(0);
  });
});
