import { expect, test } from '@playwright/test';
import { pacienteId, preparar } from './fixtures-console-sintetico.mjs';

// O service worker responderia pelos arquivos e esconderia a queda simulada.
test.use({ serviceWorkers: 'block' });

test('aba que não baixou mostra o motivo no lugar dela e abre ao tentar de novo', async ({ context, page }) => {
  await preparar(context);
  let liberar;
  const espera = new Promise((resolver) => { liberar = resolver; });
  await page.route(`**/api/pacientes/${pacienteId}/prontuario*`, async (route) => { await espera; await route.fallback(); });
  const pedido = page.waitForRequest((requisicao) => requisicao.url().includes(`/api/pacientes/${pacienteId}/prontuario`), { timeout: 45_000 });
  await page.goto(`/pacientes/${pacienteId}?aba=antropometria`);
  await pedido;
  const semArquivo = (route) => route.abort('internetdisconnected');
  await page.route('**/_next/static/**', semArquivo);
  liberar();

  const aviso = page.getByRole('alert').filter({ hasText: 'Não foi possível abrir a antropometria' });
  await expect(aviso).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Algo deu errado')).toHaveCount(0);

  await page.unroute('**/_next/static/**', semArquivo);
  await aviso.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(aviso).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Acompanhamento pediátrico' })).toBeVisible();
});
