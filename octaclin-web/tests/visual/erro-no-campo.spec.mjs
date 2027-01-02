import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { pacienteId, preparar } from './fixtures-console-sintetico.mjs';

/** O campo fica marcado, com foco, e o motivo é lido junto com o nome dele. */
async function conferirErro(page, campo, motivo) {
  await expect(campo).toBeFocused();
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await expect(campo).toHaveAccessibleDescription(motivo);
  await expect(page.getByText(motivo, { exact: true })).toBeVisible();
  const [caixa, texto] = [await campo.boundingBox(), await page.getByText(motivo, { exact: true }).boundingBox()];
  expect(texto.y - (caixa.y + caixa.height)).toBeLessThan(24);
  expect(texto.y).toBeGreaterThanOrEqual(caixa.y);
  const { violations } = await new AxeBuilder({ page }).include('form').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((item) => item.id)).toEqual([]);
}

test.describe('Erro ao lado do campo', () => {
  test('agenda: consulta sem data aponta o campo e some ao corrigir', async ({ context, page }) => {
    const { gravacoes } = await preparar(context);
    await page.goto('/agenda');
    await page.getByRole('button', { name: 'Nova consulta' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nova consulta' });
    const data = dialogo.getByLabel('Data e hora');
    await data.fill('');
    await dialogo.locator('button[type="submit"]').click();
    await conferirErro(page, data, 'Informe data e hora da consulta.');
    expect(gravacoes.filter((item) => item.caminho.includes('/agenda/consultas'))).toEqual([]);
    await data.fill('2031-01-10T10:00');
    await expect(page.getByText('Informe data e hora da consulta.')).toHaveCount(0);
    await expect(data).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('exames: aponta o marcador sem unidade, e não o primeiro da lista', async ({ context, page }) => {
    const { gravacoes } = await preparar(context);
    await page.goto(`/pacientes/${pacienteId}?aba=exames_laboratoriais`);
    await page.getByRole('button', { name: 'Adicionar marcador' }).click();
    for (const [indice, nome] of [[0, 'Glicose'], [1, 'Ferritina']]) {
      await page.getByLabel('Marcador', { exact: true }).nth(indice).fill(nome);
      await page.getByLabel('Valor', { exact: true }).nth(indice).fill('90');
    }
    await page.getByLabel('Limite inferior', { exact: true }).nth(1).fill('10');
    await page.getByRole('button', { name: 'Registrar coleta' }).click();
    const unidade = page.getByLabel('Unidade', { exact: true }).nth(1);
    await conferirErro(page, unidade, 'Informe a unidade para comparar o resultado com a faixa.');
    await expect(page.getByLabel('Unidade', { exact: true }).first()).not.toHaveAttribute('aria-invalid', 'true');

    await unidade.fill('ng/mL');
    await page.getByLabel('Valor', { exact: true }).nth(1).fill('   ');
    await page.getByRole('button', { name: 'Registrar coleta' }).click();
    await conferirErro(page, page.getByLabel('Valor', { exact: true }).nth(1), 'Informe o valor do marcador.');
    expect(gravacoes.filter((item) => item.caminho.includes('exames'))).toEqual([]);
  });

  test('antropometria: protocolo sem sexo leva ao campo Sexo', async ({ context, page }) => {
    const { gravacoes } = await preparar(context);
    await page.goto(`/pacientes/${pacienteId}?aba=antropometria`);
    await page.getByRole('combobox', { name: 'Condição', exact: true }).selectOption('nao_gestante');
    await page.getByRole('checkbox', { name: /^Confirmo a condição/ }).check();
    const protocolo = page.getByRole('combobox', { name: /Protocolo/ }).first();
    await protocolo.selectOption({ index: 1 });
    await page.getByRole('button', { name: /Registrar avaliação|Salvar avaliação/ }).first().click();
    await conferirErro(page, page.getByRole('combobox', { name: 'Sexo', exact: true }), 'Informe o sexo: os protocolos de composição corporal usam equações diferentes por sexo.');
    expect(gravacoes.filter((item) => item.caminho.includes('avaliacoes'))).toEqual([]);
  });
});
