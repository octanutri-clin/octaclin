import { expect, test } from '@playwright/test';
import { ZIP_SINTETICO } from './zip-sintetico.mjs';

const webUrl = process.env.E2E_WEB_URL ?? 'http://localhost:3000';
const PERMISSOES = ['console.acessar', 'pacientes.listar', 'pacientes.ler', 'pacientes.gerenciar', 'profissionais.ler'];
const profissional = { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-1', nome: 'Dra. Sintética', criadoEm: '2026-08-22T10:00:00.000Z' };
const arquivada = { id: 'paciente-9', tenantId: 'tenant-1', profissionalResponsavelId: profissional.id, nome: 'Ana Sintética', contato: 'ana@example.com', dataNascimento: '1990-04-15', statusAdesao: 'em_acompanhamento', criadoEm: '2026-08-22T10:00:00.000Z', arquivadoEm: '2026-12-01T10:00:00.000Z' };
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
  await page.route('**/api/pacientes/arquivados**', (r) => r.fulfill(json({ itens: [arquivada], total: 1 })));
}
async function abrirLixeira(page) {
  await page.goto('/pacientes');
  await page.getByRole('button', { name: 'Lixeira' }).click();
}
const dialogo = (page) => page.getByRole('dialog', { name: 'Exportar ficha completa' });

test.describe('CV-03 - exportar a ficha completa', () => {
  test('ficha arquivada: confirma a senha, espera e baixa o ZIP', async ({ page }) => {
    await preparar(page);
    const senhas = [];
    await page.route('**/api/auth/reautenticar', (r) => { senhas.push(r.request().postDataJSON()); return r.fulfill(json({ confirmado: true, expiraEmSegundos: 300 })); });
    let liberar;
    const espera = new Promise((resolver) => { liberar = resolver; });
    await page.route('**/api/pacientes/paciente-9/exportacao', async (r) => {
      await espera;
      await r.fulfill({ status: 200, contentType: 'application/zip', body: ZIP_SINTETICO });
    });
    await abrirLixeira(page);
    await page.getByRole('button', { name: 'Exportar ficha de Ana Sintética' }).click();
    // Um diálogo por vez: dois abertos disputariam o foco do teclado.
    await expect(page.locator('[role$="dialog"]')).toHaveCount(1);
    await expect(dialogo(page)).toContainText('Ana Sintética');
    await expect(dialogo(page)).toContainText('entregue apenas o ficha.pdf');
    await dialogo(page).getByLabel('Confirme sua senha').fill('senha-sintetica');
    const download = page.waitForEvent('download');
    await dialogo(page).getByRole('button', { name: 'Exportar ficha' }).click();
    await expect(dialogo(page).getByRole('status')).toContainText('Pode levar alguns minutos');
    await expect(dialogo(page).getByRole('button', { name: 'Cancelar exportação' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialogo(page)).toBeVisible();
    liberar();
    expect((await download).suggestedFilename()).toMatch(/^ficha-paciente-\d{4}-\d{2}-\d{2}-\d{2}h\d{2}\.zip$/);
    await expect(dialogo(page)).toHaveCount(0);
    await expect(page.getByText('A ficha de Ana Sintética foi baixada')).toBeVisible();
    expect(senhas).toEqual([{ senha: 'senha-sintetica' }]);
    // A senha não fica guardada para a próxima abertura.
    await page.getByRole('button', { name: 'Lixeira' }).click();
    await page.getByRole('button', { name: 'Exportar ficha de Ana Sintética' }).click();
    await expect(dialogo(page).getByLabel('Confirme sua senha')).toHaveValue('');
  });

  test('o nome do paciente arquivado aparece inteiro ao lado das ações', async ({ page }) => {
    await preparar(page);
    await abrirLixeira(page);
    const nome = page.getByText('Ana Sintética', { exact: true });
    await expect(nome).toBeVisible();
    expect(await nome.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  });

  test('senha errada não pede o arquivo; falha do servidor explica e permite repetir', async ({ page }) => {
    await preparar(page);
    let confirma = false; let pedidos = 0;
    await page.route('**/api/auth/reautenticar', (r) => r.fulfill(confirma ? json({ confirmado: true, expiraEmSegundos: 300 }) : json({ mensagem: 'Senha incorreta.' }, 401)));
    await page.route('**/api/pacientes/paciente-9/exportacao', (r) => { pedidos += 1; return r.fulfill(json({ mensagem: 'A exportação está indisponível no momento. Tente de novo em alguns minutos.' }, 503)); });
    await abrirLixeira(page);
    await page.getByRole('button', { name: 'Exportar ficha de Ana Sintética' }).click();
    await dialogo(page).getByLabel('Confirme sua senha').fill('senha-sintetica');
    await dialogo(page).getByRole('button', { name: 'Exportar ficha' }).click();
    await expect(dialogo(page).getByRole('alert')).toBeVisible();
    expect(pedidos).toBe(0);
    confirma = true;
    await dialogo(page).getByRole('button', { name: 'Exportar ficha' }).click();
    await expect(dialogo(page).getByRole('alert')).toContainText('indisponível no momento');
    expect(pedidos).toBe(1);
    await expect(dialogo(page).getByRole('button', { name: 'Exportar ficha' })).toBeEnabled();
  });

  // R4-760-01/03: resposta 200 que termina normalmente, mas com o arquivo cortado, estragado ou que não é ZIP.
  for (const [caso, corpo] of [
    ['cortado', ZIP_SINTETICO.subarray(0, -30)], ['sem os últimos bytes', ZIP_SINTETICO.subarray(0, -1)], ['vazio', Buffer.alloc(0)], ['que não é ZIP', Buffer.from('PK-sintetico')],
    ['com um byte trocado no meio', Buffer.from(ZIP_SINTETICO).fill('X', 45, 46)]
  ]) {
    test(`arquivo ${caso} não é salvo nem anunciado como baixado`, async ({ page }) => {
      await preparar(page);
      let baixou = false;
      page.on('download', () => { baixou = true; });
      await page.route('**/api/auth/reautenticar', (r) => r.fulfill(json({ confirmado: true, expiraEmSegundos: 300 })));
      await page.route('**/api/pacientes/paciente-9/exportacao', (r) => r.fulfill({ status: 200, contentType: 'application/zip', body: corpo }));
      await abrirLixeira(page);
      await page.getByRole('button', { name: 'Exportar ficha de Ana Sintética' }).click();
      await dialogo(page).getByLabel('Confirme sua senha').fill('senha-sintetica');
      await dialogo(page).getByRole('button', { name: 'Exportar ficha' }).click();
      await expect(dialogo(page).getByRole('alert')).toContainText('nada foi salvo');
      await expect(dialogo(page).getByRole('button', { name: 'Exportar ficha' })).toBeEnabled();
      await expect(page.getByText('foi baixada')).toHaveCount(0);
      expect(baixou).toBe(false);
    });
  }

  test('cancelar durante a espera interrompe o pedido e não baixa nada', async ({ page }) => {
    await preparar(page);
    let baixou = false;
    page.on('download', () => { baixou = true; });
    await page.route('**/api/auth/reautenticar', (r) => r.fulfill(json({ confirmado: true, expiraEmSegundos: 300 })));
    await page.route('**/api/pacientes/paciente-9/exportacao', () => {});
    await abrirLixeira(page);
    await page.getByRole('button', { name: 'Exportar ficha de Ana Sintética' }).click();
    await dialogo(page).getByLabel('Confirme sua senha').fill('senha-sintetica');
    const saiu = page.waitForRequest('**/exportacao');
    const caiu = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/exportacao'));
    await dialogo(page).getByRole('button', { name: 'Exportar ficha' }).click();
    await saiu;
    await dialogo(page).getByRole('button', { name: 'Cancelar exportação' }).click();
    await caiu;
    await expect(dialogo(page)).toHaveCount(0);
    expect(baixou).toBe(false);
  });

  for (const [caso, sessao] of [
    ['colaborador', { papel: 'Collaborator' }],
    ['profissional sem permissão de gerenciar', { permissoes: PERMISSOES.filter((p) => p !== 'pacientes.gerenciar') }]
  ]) {
    test(`${caso} não vê o botão`, async ({ page }) => {
      await preparar(page, sessao);
      await abrirLixeira(page);
      await expect(page.getByText('Ana Sintética')).toBeVisible();
      await expect(page.getByRole('button', { name: /Exportar ficha/ })).toHaveCount(0);
    });
  }
});
