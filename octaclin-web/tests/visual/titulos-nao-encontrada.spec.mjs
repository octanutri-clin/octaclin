import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('endereço que não existe mostra a página em português, com o caminho de volta', async ({ page }) => {
  const resposta = await page.goto('/endereco-que-nao-existe');
  expect(resposta.status()).toBe(404);
  await expect(page).toHaveTitle('Página não encontrada | OctaClin');
  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  const inicio = page.getByRole('link', { name: 'Ir para o início' });
  expect((await inicio.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Sem sessão, o início leva ao acesso.
  await inicio.click();
  await expect(page).toHaveURL(/\/login/);
});

test('página pública tem título próprio na aba, sem dado da pessoa', async ({ page }) => {
  await page.route('**/api/**', (rota) => rota.fulfill({ status: 404, json: { mensagem: 'Não encontrado.' } }));
  await page.goto('/agendar/token-sintetico');
  await expect(page).toHaveTitle('Agendar consulta | OctaClin');
  await page.goto('/formularios/token-sintetico');
  await expect(page).toHaveTitle('Formulário | OctaClin');
});
