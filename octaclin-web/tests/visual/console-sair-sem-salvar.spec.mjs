import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { pacienteId, preparar, respostasPlano, urlPlano } from './fixtures-console-sintetico.mjs';

const prontuario = (aba) => `/pacientes/${pacienteId}?aba=${aba}`;
const dialogoSaida = (page) => page.getByRole('alertdialog', { name: 'Sair sem salvar' });
const outraAba = (page) => page.getByRole('tab', { name: 'Resumo', exact: true }).first();

const abas = [
  { nome: 'antropometria', url: prontuario('antropometria'), campo: (page) => page.getByLabel('Peso (kg)', { exact: true }).first(), valor: '70' },
  {
    nome: 'pediatria', url: prontuario('antropometria'), campo: (page) => page.getByLabel('Peso original (kg)'), valor: '12.5',
    abrir: (page) => page.getByText('Registrar avaliação pediátrica').click()
  },
  {
    nome: 'gestação', url: prontuario('antropometria'), campo: (page) => page.getByLabel('Peso de referência (kg)'), valor: '62',
    abrir: (page) => page.getByRole('button', { name: 'Abrir gestação' }).click()
  },
  { nome: 'exames', url: prontuario('exames_laboratoriais'), campo: (page) => page.getByLabel('Laboratório', { exact: true }), valor: 'Laboratório sintético' },
  {
    nome: 'documentos', url: prontuario('documentos'), campo: (page) => page.getByLabel(/^Texto do relatório/), valor: 'Texto sintético',
    abrir: (page) => page.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('relatorio_alta')
  },
  { nome: 'condutas', url: prontuario('condutas_terapeuticas'), campo: (page) => page.getByLabel('Título', { exact: true }), valor: 'Conduta sintética' },
  { nome: 'fotos', url: prontuario('evolucao_fotografica'), campo: (page) => page.getByLabel('Evidência do aceite'), valor: 'Aceite sintético' },
  { nome: 'receitas', url: urlPlano, respostas: respostasPlano, campo: (page) => page.getByLabel('Nome', { exact: true }), valor: 'Receita sintética' },
  { nome: 'modelos de plano', url: urlPlano, respostas: respostasPlano, campo: (page) => page.getByLabel('Nome do novo modelo', { exact: true }), valor: 'Modelo sintético' }
];

async function mostrar(campo) {
  // As bibliotecas do plano ficam em blocos recolhidos.
  await campo.waitFor({ state: 'attached', timeout: 30_000 });
  await campo.evaluate((elemento) => { for (let pai = elemento.parentElement; pai; pai = pai.parentElement) if (pai.tagName === 'DETAILS') pai.open = true; });
}

test.describe('Sair sem salvar no prontuário', () => {
  for (const aba of abas) {
    test(`${aba.nome}: avisa antes de descartar o que foi digitado`, async ({ context, page }) => {
      await preparar(context, { respostas: aba.respostas });
      await page.goto(aba.url);
      await aba.abrir?.(page);
      const campo = aba.campo(page);
      await mostrar(campo);
      await campo.fill(aba.valor);

      await outraAba(page).click();
      const dialogo = dialogoSaida(page);
      await expect(dialogo).toContainText('ainda não foram salvos');
      await expect(dialogo.getByRole('button', { name: /^Salvar/ })).toHaveCount(0);
      await dialogo.getByRole('button', { name: 'Continuar editando' }).click();
      await expect(campo).toHaveValue(aba.valor);

      await outraAba(page).click();
      await dialogo.getByRole('button', { name: 'Sair sem salvar' }).click();
      await expect(outraAba(page)).toHaveAttribute('aria-selected', 'true');
      // O descarte leva o aviso junto: a próxima troca não pergunta de novo.
      await expect(dialogo).toHaveCount(0);
    });
  }

  test('sem nada digitado, trocar de aba e sair pelo menu não perguntam', async ({ context, page }) => {
    await preparar(context);
    await page.goto(prontuario('exames_laboratoriais'));
    await expect(page.getByLabel('Laboratório', { exact: true })).toBeVisible({ timeout: 30_000 });
    await outraAba(page).click();
    await expect(outraAba(page)).toHaveAttribute('aria-selected', 'true');
    await expect(dialogoSaida(page)).toHaveCount(0);
  });

  test('exame registrado não deixa aviso pendente', async ({ context, page }) => {
    await preparar(context);
    await page.goto(prontuario('exames_laboratoriais'));
    await page.getByLabel('Laboratório', { exact: true }).fill('Laboratório sintético');
    await page.getByLabel('Marcador', { exact: true }).first().fill('Glicose');
    await page.getByLabel('Valor', { exact: true }).first().fill('90');
    await page.getByRole('button', { name: 'Registrar coleta' }).click();
    await expect(page.getByLabel('Laboratório', { exact: true })).toHaveValue('');
    await outraAba(page).click();
    await expect(dialogoSaida(page)).toHaveCount(0);
  });
});

test.describe('Sair pelo menu com dados não salvos', () => {
  async function digitar(context, page) {
    await preparar(context);
    await page.goto(prontuario('exames_laboratoriais'));
    await page.getByLabel('Laboratório', { exact: true }).fill('Laboratório sintético');
  }

  test('o atalho do sistema espera a confirmação', async ({ context, page }) => {
    await digitar(context, page);
    const atalho = page.locator('a[href="/agenda#novo-agendamento"]').first();
    await atalho.click();
    const dialogo = dialogoSaida(page);
    await expect(dialogo).toBeVisible();
    const axe = await new AxeBuilder({ page }).include('[role="alertdialog"]').analyze();
    expect(axe.violations).toEqual([]);
    await dialogo.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(page.getByLabel('Laboratório', { exact: true })).toHaveValue('Laboratório sintético');
    await expect(page).toHaveURL(/exames_laboratoriais/);

    await atalho.click();
    await dialogo.getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(page).toHaveURL(/\/agenda/, { timeout: 30_000 });
  });

  test('a busca rápida também espera', async ({ context, page }) => {
    await digitar(context, page);
    await page.keyboard.press('Control+k');
    const busca = page.getByRole('dialog', { name: 'Buscar no OctaClin' });
    await busca.getByRole('searchbox').or(busca.getByRole('combobox')).first().fill('Agenda');
    await expect(busca.getByText('Agenda', { exact: true }).first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(dialogoSaida(page)).toBeVisible();
    await expect(page).toHaveURL(/exames_laboratoriais/);
  });
});
