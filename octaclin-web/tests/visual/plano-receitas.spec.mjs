import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { prepararPrevia } from './fixtures/food06-previa.mjs';
import { instante, pacienteId, preparar } from './fixtures-console-sintetico.mjs';

// Tudo aqui é sintético.
const AGORA = new Date(2027, 0, 4, 10, 0);
const semViolacoesAxe = async (page, seletor) => expect((await new AxeBuilder({ page }).include(seletor).analyze()).violations.map((violacao) => violacao.id)).toEqual([]);

test.describe('Editor do plano', () => {
  const desfazer = (page) => page.getByRole('button', { name: 'Desfazer a última alteração' });
  const refazer = (page) => page.getByRole('button', { name: 'Refazer a alteração desfeita' });
  const refeicoes = (page) => page.getByTestId('refeicao-editor');

  test('desfaz e refaz uma refeição removida e um texto digitado', async ({ page }) => {
    await prepararPrevia(page);
    await expect(desfazer(page)).toBeDisabled();
    const objetivo = page.getByRole('textbox', { name: 'Objetivo clínico', exact: true });
    const original = await objetivo.inputValue();
    await page.getByRole('button', { name: 'Adicionar refeição' }).click();
    await expect(refeicoes(page)).toHaveCount(2);
    await objetivo.press('End');
    await objetivo.pressSequentially(' abc');
    await desfazer(page).click();
    await expect(objetivo).toHaveValue(original);
    await expect(refeicoes(page)).toHaveCount(2);
    await desfazer(page).click();
    await expect(refeicoes(page)).toHaveCount(1);
    await expect(desfazer(page)).toBeDisabled();
    await refazer(page).click();
    await refazer(page).click();
    await expect(refeicoes(page)).toHaveCount(2);
    await expect(objetivo).toHaveValue(`${original} abc`);
    await expect(refazer(page)).toBeDisabled();
  });

  test('o que foi desfeito é o que fica salvo', async ({ page }) => {
    const { saves } = await prepararPrevia(page);
    await page.getByRole('textbox', { name: 'Objetivo clínico', exact: true }).fill('Objetivo novo sintético');
    await page.getByRole('button', { name: 'Adicionar refeição' }).click();
    await desfazer(page).click();
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await expect.poll(() => saves.length).toBeGreaterThan(0);
    expect(saves.at(-1).documento.refeicoes).toHaveLength(1);
  });

  test('o índice leva até a refeição e a abre', async ({ page }) => {
    await prepararPrevia(page);
    const indice = page.getByRole('button', { name: 'Refeições', exact: true }).last();
    await page.getByRole('button', { name: 'Adicionar refeição' }).click();
    await page.getByRole('button', { name: 'Recolher todas' }).click();
    await indice.click();
    await semViolacoesAxe(page, '[role="menu"]');
    const segunda = refeicoes(page).nth(1);
    await page.getByRole('menuitem', { name: /^2\./ }).click();
    await expect(segunda).toBeFocused();
    await expect(segunda.getByRole('button', { name: /^Recolher refeição/ })).toBeVisible();
    await expect(segunda).toBeInViewport();
  });

  test('o alimento escolhido aparece como usado há pouco e some ao recarregar', async ({ page }) => {
    await prepararPrevia(page);
    const alimento = (id, nome) => ({ id, nome, disponivelParaCalculo: true, fonte: { codigo: 'sintetica', nome: 'Fonte sintética', versao: '1' }, nutrientesPor100g: { energiaKcal: 100, proteinasG: 1, carboidratosG: 1, gordurasG: 1 } });
    await page.route((url) => url.pathname.endsWith('/planos-alimentares/alimentos'), (rota) => rota.fulfill({ json: { itens: [alimento('10000000-0000-4000-8000-000000000001', 'Arroz sintético'), alimento('10000000-0000-4000-8000-000000000002', 'Feijão sintético')], fontes: [], total: 2, pagina: 1, limite: 50 } }));
    const busca = page.getByLabel('Buscar no catálogo').first();
    await busca.fill('sint');
    const resultados = page.getByRole('list', { name: 'Resultados da busca de alimentos' });
    await resultados.getByRole('button', { name: /^Feijão/ }).click();
    const recentes = page.getByRole('group', { name: 'Usados há pouco neste plano' });
    await expect(recentes.getByRole('button')).toHaveText(['Feijão sintético · Fonte sintética 1']);
    await busca.fill('sint');
    await expect(recentes).toHaveCount(0);
    await expect(resultados.getByRole('listitem').first()).toContainText('usado há pouco');
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/Feijão/);
  });

  test('desfazer devolve o cenário removido, com o nome e a alteração', async ({ page }) => {
    await prepararPrevia(page);
    await page.getByRole('button', { name: 'Simular alteração de Alimento sintético', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Simular alteração alimentar', exact: true });
    await modal.getByLabel('Peso proposto (g)', { exact: true }).fill('150');
    await modal.getByLabel('Quantidade proposta', { exact: true }).fill('1,5');
    await modal.getByRole('button', { name: 'Adicionar como cenário', exact: true }).click();
    await modal.getByRole('button', { name: 'Cancelar', exact: true }).click();
    const painel = page.getByRole('region', { name: 'Comparar cenários', exact: true });
    const mais = painel.getByRole('button', { name: 'Mais ações do Cenário 1' });
    if (await mais.isVisible()) await mais.click();
    await painel.getByRole('button', { name: 'Remover Cenário 1', exact: true }).click();
    await expect(painel).toHaveCount(0);
    await page.getByRole('button', { name: 'Desfazer a remoção do Cenário 1' }).click();
    await expect(painel).toContainText('100 g → 150 g');
    await expect(page.getByRole('button', { name: 'Desfazer a remoção do Cenário 1' })).toHaveCount(0);
  });
});

test.describe('Portal do paciente', () => {
  const portal = {
    paciente: { id: pacienteId, nome: 'Paciente Um Sintético', statusAdesao: 'aderente' }, perfil: { profissionalResponsavelId: 'cdn-prof-a', preferenciasContato: {} },
    resumo: { consultasProximas: 0, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0 }, consultasProximas: [], formulariosPendentes: [], formulariosRespondidos: [],
    mensagensRecentes: [], notificacoesPaciente: [], planoAlimentar: null, linhaDoTempo: [], lgpd: { versaoAtual: '1', documentosLegais: [], consentimentos: [], solicitacoes: [] }
  };

  test('imprime a versão resumida, com a troca escolhida e sem orientações', async ({ context, page }) => {
    const item = (id, descricao, extra = {}) => ({ id, descricao, quantidade: 1, unidade: 'porção', porcaoGramas: 100, nutrientes: {}, substituicoes: [], ...extra });
    const plano = {
      id: 'plano-pr', titulo: 'Plano sintético', numeroVersao: 1, publicadoEm: instante, orientacoes: 'Orientação geral sintética',
      refeicoes: [{ id: 'r1', nome: 'Almoço sintético', horarioLocal: '12:00', orientacoes: 'Orientação da refeição', itens: [item('i1', 'Arroz'), item('i2', 'Frango', { escolhaAtualSubstituicaoId: 's1', substituicoes: [item('s1', 'Peixe')] })] }]
    };
    await page.addInitScript(() => {
      window.__impressoes = [];
      window.print = () => {
        window.__impressoes.push([...document.querySelectorAll('[data-food06-exportacao]')].map((folha) => folha.textContent));
        window.dispatchEvent(new Event('afterprint'));
      };
    });
    await page.clock.setFixedTime(AGORA);
    await preparar(context, { papel: 'Patient', respostas: {
      'GET /api/portal/paciente': portal,
      'GET /api/portal/paciente/planos-alimentares': { itens: [{ id: plano.id, titulo: plano.titulo, numeroVersao: 1, publicadoEm: instante }], total: 1, pagina: 1, limite: 10 },
      [`GET /api/portal/paciente/planos-alimentares/${plano.id}`]: plano
    } });
    await page.goto('/portal/plano');
    await page.getByRole('button', { name: 'Imprimir resumido' }).click();
    await expect.poll(() => page.evaluate(() => window.__impressoes.length)).toBe(1);
    const [[folha]] = await page.evaluate(() => window.__impressoes);
    expect(folha).toContain('Almoço sintético · 12:00');
    expect(folha).toContain('Peixe: 1 porção (100 g) (troca escolhida)');
    expect(folha).not.toMatch(/Frango|Orientação/);
    await expect(page.locator('[data-food06-exportacao]')).toHaveCount(0);
  });

  test('modo cozinha: passos marcáveis, cronômetro que continua ao fechar e nada guardado', async ({ context, page }) => {
    await page.addInitScript(() => {
      window.__travas = 0;
      Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__travas += 1; return { release: async () => { window.__travas -= 1; } }; } } });
    });
    await page.clock.install({ time: AGORA });
    await preparar(context, { papel: 'Patient', respostas: {
      'GET /api/portal/paciente': portal,
      'GET /api/portal/paciente/receitas': [{ id: 'envio-pr', nome: 'Bolo sintético', enviadoEm: instante }],
      'GET /api/portal/paciente/receitas/envio-pr': { id: 'envio-pr', receita: { nome: 'Bolo sintético', versao: 1, conteudo: { instrucoes: '1. Misture tudo.\n2. Asse por 2 minutos.', itens: [{ descricao: 'Farinha', quantidade: 200, unidade: 'g', porcaoGramas: 200 }] } } },
      'GET /api/portal/paciente/preferencias/receitas': { email: false, whatsapp: false, push: false }
    } });
    await page.goto('/portal/receitas');
    await page.getByRole('button', { name: 'Abrir receita' }).click();
    await page.getByRole('button', { name: 'Modo cozinha' }).click();
    const modo = page.getByRole('dialog', { name: 'Modo cozinha: Bolo sintético' });
    await expect(modo).toContainText('A tela fica acesa');
    await modo.getByRole('checkbox', { name: 'Farinha: 200 g' }).check();
    await modo.getByRole('checkbox', { name: /Misture tudo/ }).check();
    await modo.getByRole('textbox', { name: 'Minutos' }).fill('0');
    await expect(modo.getByRole('button', { name: 'Iniciar' })).toBeDisabled();
    await modo.getByRole('textbox', { name: 'Minutos' }).fill('2');
    await semViolacoesAxe(page, '[role="dialog"]');
    await modo.getByRole('button', { name: 'Iniciar' }).click();
    await page.clock.runFor(30_000);
    await expect(modo.getByRole('timer')).toHaveText('01:30');
    await modo.getByRole('button', { name: 'Pausar' }).click();
    await page.clock.runFor(60_000);
    await expect(modo.getByRole('timer')).toHaveText('01:30');
    await modo.getByRole('button', { name: 'Continuar' }).click();
    await modo.getByRole('button', { name: 'Fechar' }).click();
    expect(await page.evaluate(() => window.__travas)).toBe(0);
    await page.clock.runFor(30_000);
    await expect(page.getByText('Cronômetro: 01:00')).toBeVisible();
    await page.clock.runFor(61_000);
    await expect(page.getByRole('alert').filter({ hasText: 'O tempo acabou.' })).toBeVisible();
    await page.getByRole('button', { name: 'Modo cozinha' }).click();
    await expect(modo.getByRole('checkbox', { name: /Misture tudo/ })).toBeChecked();
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/Bolo|Farinha|Misture/);
  });
});
