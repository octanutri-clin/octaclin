import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { FILHO, MAE, pedidosExemplo, prepararPortalRestricoes, resumoComItens } from './fixtures/food06-restricoes-portal.mjs';

// FOOD06 P3-11 (NUX-B2): sem ninguém para conferir o que chega pelo portal, o portal não oferece enviar. Dados sintéticos e
// BFF simulado. Quem decide `envioDisponivel` é o backend (unitário, HTTP e PostgreSQL); aqui se prova o que a tela mostra,
// esconde e mantém. Textos aprovados pelo proprietário em 2026-12-03.

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const area = (page) => page.getByRole('region', { name: 'Restrições alimentares' });
const AVISO_PROPRIO = 'No momento, não é possível enviar informações por esta área.';
const NOTA_PROPRIA = 'Ainda não foi conferido. Para ter certeza, confirme com quem faz seu acompanhamento.';
const semEnvio = { ...resumoComItens, envioDisponivel: false };

async function semViolacoes(page) {
  const { violations } = await new AxeBuilder({ page }).include('section[aria-label="Restrições alimentares"]').withTags(TAGS).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(',')}`)).toEqual([]);
}

test.describe('FOOD06 P3-11 — portal sem ninguém para conferir', () => {
  test('conta própria: sem informar nem pedir; aviso no lugar, com caminho e urgência; pendentes marcados; nada guardado', async ({ page }) => {
    const { pedidosAoBff } = await prepararPortalRestricoes(page, { resumo: () => semEnvio });
    await page.goto('/portal/restricoes');
    const regiao = area(page);
    await expect(regiao.getByText('Amendoim')).toBeVisible();
    await expect(regiao.getByRole('button', { name: 'Informar uma restrição' })).toHaveCount(0);
    await expect(regiao.getByRole('button', { name: /Pedir correção ou remoção/ })).toHaveCount(0);
    const aviso = regiao.getByRole('note', { name: 'Envio pelo portal' });
    await expect(aviso).toContainText(AVISO_PROPRIO);
    await expect(aviso).toContainText('Se for uma alergia ou reação nova, escreva o quanto antes, sem esperar a próxima conversa.');
    // PUX-B6: aviso estático, sem anúncio assertivo ao carregar.
    await expect(aviso).not.toHaveAttribute('aria-live', /.+/);
    await expect(aviso).toContainText('procure atendimento de urgência ou ligue 192 (SAMU)');
    await expect(aviso.getByRole('link', { name: 'Escrever para quem faz seu acompanhamento' })).toHaveAttribute('href', '/portal/mensagens');
    // PUX-A1/NUX-A1: o que já foi enviado e espera conferência diz que ainda não foi conferido.
    const pendente = regiao.getByRole('region', { name: 'Outras condições' }).getByRole('listitem');
    await expect(pendente).toContainText('Trigo');
    await expect(pendente).toContainText(NOTA_PROPRIA);
    // PUX-B3: nenhum pendente promete conferência ao lado da nota.
    await expect(pendente).not.toContainText('ainda será conferida');
    await expect(regiao.getByRole('region', { name: 'Alergias' }).getByRole('listitem')).not.toContainText(NOTA_PROPRIA);
    const pedidos = regiao.getByRole('region', { name: 'Seus pedidos' });
    const aberto = pedidos.getByRole('listitem').filter({ hasText: 'Você pediu uma correção' });
    await expect(aberto).toContainText(NOTA_PROPRIA);
    await expect(aberto).not.toContainText('continua valendo até');
    // Cancelar continua permitido.
    await expect(aberto.getByRole('button', { name: 'Cancelar pedido' })).toBeVisible();
    await expect(pedidos.getByRole('listitem').filter({ hasText: 'Removemos o registro.' })).not.toContainText(NOTA_PROPRIA);
    // O aviso substitui o aviso de limite de pedidos, que deixa de fazer sentido.
    await expect(regiao).not.toContainText('Já há muitos pedidos aguardando análise');
    const texto = await regiao.innerText();
    for (const proibido of [/CANARIO/, /permiss|concess|configura/i, /profissional|nutricionista/i, /restricoes\./])
      expect(texto).not.toMatch(proibido);
    expect(pedidosAoBff.filter((p) => /declarar|pedidos\/criar/.test(p.caminho))).toEqual([]);
    await semViolacoes(page);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(guardado).not.toMatch(/Amendoim|Trigo|restric|envio/i);
  });

  test('cancelar um pedido continua funcionando com o envio indisponível', async ({ page }) => {
    let cancelado = false;
    const { pedidosAoBff } = await prepararPortalRestricoes(page, {
      resumo: () => semEnvio,
      pedidos: () => (cancelado ? { itens: pedidosExemplo.itens.slice(1), maisAntigos: false } : pedidosExemplo),
      cancelar: (id) => { cancelado = true; return { id, tipo: 'correcao', chaveTexto: 'restricoes.solicitacao.cancelada', criadoEm: '2026-11-10T10:00:00.000Z', podeCancelar: false }; }
    });
    await page.goto('/portal/restricoes');
    const regiao = area(page);
    await regiao.getByRole('button', { name: 'Cancelar pedido' }).click();
    await page.locator('[role$="dialog"]').getByRole('button', { name: 'Sim, cancelar pedido' }).click();
    await expect(regiao.getByText('Pedido cancelado.')).toBeVisible();
    expect(pedidosAoBff.filter((p) => p.caminho.endsWith('/cancelar'))).toHaveLength(1);
    await expect(regiao.getByRole('note', { name: 'Envio pelo portal' })).toBeVisible();
  });

  test('responsável: o aviso e os botões seguem a pessoa selecionada, nos dois sentidos (NUX-A3, PUX-A4)', async ({ page }) => {
    await prepararPortalRestricoes(page, {
      pessoas: [
        { pacienteId: MAE, via: 'representante', nome: 'Helena Sintética' },
        { pacienteId: FILHO, via: 'representante', nome: 'Pedro Sintético' }
      ],
      resumo: (id) => ({ ...resumoComItens, envioDisponivel: id === MAE }),
      pedidos: () => ({ itens: [], maisAntigos: false })
    });
    await page.goto('/portal/restricoes');
    const regiao = area(page);
    for (const [nome, disponivel] of [['Pedro Sintético', false], ['Helena Sintética', true], ['Pedro Sintético', false]]) {
      await regiao.getByRole('radio', { name: new RegExp(nome) }).check();
      await expect(regiao.getByRole('heading', { name: `Restrições alimentares de ${nome}` })).toBeVisible();
      if (disponivel) {
        await expect(regiao.getByRole('button', { name: `Informar uma restrição de ${nome}` })).toBeVisible();
        await expect(regiao.getByRole('note', { name: 'Envio pelo portal' })).toHaveCount(0);
        await expect(regiao).not.toContainText('Ainda não foi conferido.');
      } else {
        const aviso = regiao.getByRole('note', { name: 'Envio pelo portal' });
        await expect(aviso).toContainText(`No momento, não é possível enviar informações sobre ${nome} por esta área.`);
        await expect(aviso).toContainText(`escreva para quem faz o acompanhamento de ${nome}`);
        await expect(regiao.getByRole('button', { name: /Informar uma restrição|Pedir correção ou remoção/ })).toHaveCount(0);
        await expect(regiao.getByText(`Ainda não foi conferido. Para ter certeza, confirme com quem faz o acompanhamento de ${nome}.`)).toBeVisible();
      }
    }
    await semViolacoes(page);
  });

  test('envio deixa de estar disponível no meio (409): o texto digitado continua na tela, com orientação, sem eco', async ({ page }) => {
    await prepararPortalRestricoes(page, { declarar: () => 409 });
    await page.goto('/portal/restricoes');
    const regiao = area(page);
    await regiao.getByRole('button', { name: 'Informar uma restrição' }).click();
    const formulario = regiao.getByRole('form', { name: 'Informar uma restrição' });
    await formulario.getByRole('radio', { name: /^Alergia/ }).check();
    await formulario.getByRole('textbox', { name: 'Qual alimento?' }).fill('Camarão');
    await formulario.getByRole('button', { name: 'Enviar informação' }).click();
    await expect(formulario.getByRole('alert')).toHaveText('Não foi possível enviar. O que você escreveu continua abaixo. Se quiser guardar, copie antes de atualizar a página, porque ao atualizar o texto some, e envie para quem faz seu acompanhamento. Depois, atualize a página para ver a situação atual.');
    await expect(formulario.getByRole('button', { name: 'Copiar o que escrevi' })).toBeVisible();
    await expect(formulario.getByRole('button', { name: 'Atualizar a página' })).toBeVisible();
    await expect(formulario.getByRole('textbox', { name: 'Qual alimento?' })).toHaveValue('Camarão');
    await expect(regiao).not.toContainText('CANARIO');
    const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(guardado).not.toMatch(/Camar/i);
  });
});
