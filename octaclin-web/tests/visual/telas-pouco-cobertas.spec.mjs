import { expect, test } from '@playwright/test';
import { instante, pacienteId, preparar, respostasPlano, urlPlano } from './fixtures-console-sintetico.mjs';

const chave = { id: 'chave-sintetica', nome: 'Chave sintética', prefixo: 'sintetico', escopos: ['pacientes:ler'], criadoEm: instante };
const base = '/api/profissional/integracoes';
const integracoes = {
  [`${base}/acesso`]: { escoposApi: ['pacientes:ler', 'agenda:ler'], eventosWebhook: [] },
  [`GET ${base}/chaves`]: [chave],
  [`GET ${base}/webhooks`]: [],
  [`GET ${base}/entregas`]: []
};

test.describe('Integrações do profissional', () => {
  test('oferece só o que a clínica liberou e mostra a credencial uma única vez', async ({ context, page }) => {
    const { gravacoes } = await preparar(context, { respostas: { ...integracoes, [`POST ${base}/chaves`]: { ...chave, valor: 'valor-sintetico-da-chave' } } });
    await page.goto('/integracoes');
    await expect(page.getByLabel('Consultar agenda')).toBeVisible();
    await expect(page.getByLabel('Cadastrar pacientes')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Webhooks de saída' })).toHaveCount(0);

    await page.getByLabel('Nome da chave').fill('Painel sintético');
    await page.getByRole('button', { name: 'Criar chave' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Chave de API criada' });
    await expect(dialogo.getByText('valor-sintetico-da-chave')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('valor-sintetico-da-chave')).toHaveCount(0);
    expect(gravacoes.filter((item) => item.caminho === `${base}/chaves`).map((item) => item.corpo)).toEqual([{ nome: 'Painel sintético', escopos: ['pacientes:ler'] }]);
  });

  test('sem nenhuma permissão marcada não cria chave', async ({ context, page }) => {
    await preparar(context, { respostas: integracoes });
    await page.goto('/integracoes');
    await page.getByLabel('Consultar pacientes').uncheck();
    await expect(page.getByRole('button', { name: 'Criar chave' })).toBeDisabled();
  });

  test('revogar pede confirmação e, sem ela, nada é enviado', async ({ context, page }) => {
    const { gravacoes } = await preparar(context, { respostas: integracoes });
    await page.goto('/integracoes');
    await page.getByRole('button', { name: 'Revogar' }).click();
    const dialogo = page.getByRole('alertdialog', { name: 'Revogar chave' });
    await expect(dialogo).toContainText('Chave sintética');
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toHaveCount(0);
    expect(gravacoes.filter((item) => item.caminho.startsWith(base))).toEqual([]);
  });

  test('falha ao carregar não parece clínica sem acesso e pode ser repetida', async ({ context, page }) => {
    const { falhas } = await preparar(context, { respostas: integracoes });
    falhas.add(`${base}/acesso`);
    await page.goto('/integracoes');
    await expect(page.getByRole('button', { name: 'Tentar novamente' }).first()).toBeVisible();
    await expect(page.getByText('ainda não concedeu acesso')).toHaveCount(0);
    falhas.clear();
    await page.getByRole('button', { name: 'Tentar novamente' }).first().click();
    await expect(page.getByText('Chave sintética')).toBeVisible();
  });
});

test.describe('Perfil no portal do paciente', () => {
  const perfil = { email: 'paciente@example.test', preferenciasContato: { email: true, whatsapp: false, canalPreferido: 'email', horarioPermitido: { inicio: '09:00', fim: '18:00', timezone: 'America/Sao_Paulo' } } };
  const paciente = { id: pacienteId, nome: 'Paciente Um Sintético', statusAdesao: 'aderente' };
  const portal = { paciente, perfil, resumo: { consultasProximas: 0, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0 }, consultasProximas: [], formulariosPendentes: [], formulariosRespondidos: [], mensagensRecentes: [], notificacoesPaciente: [], planoAlimentar: null, linhaDoTempo: [], lgpd: { versaoAtual: '1', documentosLegais: [], consentimentos: [], solicitacoes: [] } };

  test('salva nome e preferências, e a tela fica com o que o servidor devolveu', async ({ context, page }) => {
    const { gravacoes } = await preparar(context, { papel: 'Patient', respostas: {
      'GET /api/portal/paciente': portal,
      'PATCH /api/portal/paciente/perfil': { paciente: { ...paciente, nome: 'Nome Normalizado' }, perfil }
    } });
    await page.goto('/portal/perfil');
    await page.locator('#perfil').getByLabel('Nome').first().fill('  Nome Digitado ');
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await expect(page.getByText('Perfil atualizado.')).toBeVisible();
    await expect(page.locator('#perfil').getByLabel('Nome').first()).toHaveValue('Nome Normalizado');
    expect(gravacoes).toEqual([expect.objectContaining({ corpo: expect.objectContaining({ nome: 'Nome Digitado', prefereWhatsapp: false, horarioInicio: '09:00', horarioFim: '18:00' }) })]);
  });

  test('se o servidor falhar, o que foi digitado continua no campo', async ({ context, page }) => {
    const { falhas } = await preparar(context, { papel: 'Patient', respostas: { 'GET /api/portal/paciente': portal } });
    falhas.add('/api/portal/paciente/perfil');
    await page.goto('/portal/perfil');
    await page.locator('#perfil').getByLabel('Nome').first().fill('Nome Digitado');
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Falha ao atualizar perfil' })).toBeVisible();
    await expect(page.getByText('Internal server error')).toHaveCount(0);
    await expect(page.locator('#perfil').getByLabel('Nome').first()).toHaveValue('Nome Digitado');
  });
});

test('plano alimentar: a bolinha da chave fica dentro dela e não cobre o texto', async ({ context, page }) => {
  await preparar(context, { respostas: respostasPlano });
  await page.goto(urlPlano);
  const chave = page.getByRole('switch').first();
  await expect(chave).toContainText('Visível');
  const medidas = await chave.evaluate((no) => {
    const [trilho, texto] = no.children;
    const caixa = (elemento) => { const { left, right } = elemento.getBoundingClientRect(); return { left, right }; };
    return { trilho: caixa(trilho), bolinha: caixa(trilho.firstElementChild), texto: caixa(texto) };
  });
  expect(medidas.bolinha.left).toBeGreaterThanOrEqual(medidas.trilho.left);
  expect(medidas.bolinha.right).toBeLessThanOrEqual(medidas.trilho.right);
  expect(medidas.bolinha.right).toBeLessThan(medidas.texto.left);
});
