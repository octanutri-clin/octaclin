import { expect, test } from '@playwright/test';

const tokenPrimeiroAcesso = 'tenant-1.token-primeiro-acesso';
const tokenExpirado = 'tenant-1.token-expirado';
const tokenInvalido = 'tenant-1.token-invalido';

const portalPaciente = {
  paciente: {
    id: 'paciente-1',
    nome: 'Ana Paula',
    statusAdesao: 'novo',
    ultimoCheckinEm: null
  },
  perfil: {
    contato: 'ana@example.com',
    email: 'ana@example.com',
    whatsapp: '',
    preferenciasContato: { email: true, whatsapp: true },
    dataNascimento: null,
    profissionalResponsavelId: 'profissional-1',
    ultimoCheckinEm: null
  },
  resumo: {
    consultasProximas: 0,
    formulariosPendentes: 0,
    formulariosRespondidos: 0,
    mensagensRecentes: 0
  },
  consultasProximas: [],
  formulariosPendentes: [],
  formulariosRespondidos: [],
  mensagensRecentes: [],
  lgpd: {
    versaoAtual: '2026-07',
    ultimoAceiteEm: '2026-07-22T12:00:00.000Z',
    documentosLegais: [
      {
        tipo: 'termos_uso',
        titulo: 'Termos de uso',
        versao: '2026-07',
        perfil: 'paciente',
        resumo: 'Regras de acesso e uso adequado do OctaClin.',
        obrigatorio: true,
        aceito: true,
        aceitoEm: '2026-07-22T12:00:00.000Z'
      },
      {
        tipo: 'politica_privacidade',
        titulo: 'Política de privacidade',
        versao: '2026-07',
        perfil: 'paciente',
        resumo: 'Como seus dados pessoais e de saude sao tratados.',
        obrigatorio: true,
        aceito: true,
        aceitoEm: '2026-07-22T12:00:00.000Z'
      },
      {
        tipo: 'consentimento_lgpd',
        titulo: 'Consentimento LGPD',
        versao: '2026-07',
        perfil: 'paciente',
        resumo: 'Autorizacao para tratamento de dados no acompanhamento clinico.',
        obrigatorio: true,
        aceito: true,
        aceitoEm: '2026-07-22T12:00:00.000Z'
      }
    ],
    consentimentos: [
      {
        id: 'consentimento-1',
        tipo: 'primeiro_acesso_paciente',
        versao: '2026-07',
        aceitoEm: '2026-07-22T12:00:00.000Z',
        metadados: { origem: 'primeiro_acesso' }
      }
    ],
    solicitacoes: []
  }
};

async function prepararOnboarding(page) {
  let payloadAtivacao = null;

  await page.route(`**/api/pacientes/convites-acesso/${encodeURIComponent(tokenPrimeiroAcesso)}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        pacienteId: 'paciente-1',
        nomePaciente: 'Ana Paula',
        email: 'ana@example.com',
        status: 'pendente',
        expiraEm: '2026-08-01T12:00:00.000Z'
      })
    });
  });

  await page.route('**/api/pacientes/convites-acesso/ativar', async (route) => {
    payloadAtivacao = route.request().postDataJSON();
    await page.context().addCookies([
      { name: 'octaclin_access_token', value: 'fake-access-token', domain: 'localhost', path: '/' },
      { name: 'octaclin_refresh_token', value: 'fake-refresh-token', domain: 'localhost', path: '/' },
      { name: 'octaclin_papel', value: 'Patient', domain: 'localhost', path: '/' },
      { name: 'octaclin_destino_inicial', value: encodeURIComponent('/portal'), domain: 'localhost', path: '/' }
    ]);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        pacienteId: 'paciente-1',
        usuarioId: 'usuario-1',
        tenantId: 'tenant-1',
        email: 'ana@example.com',
        destinoInicial: '/portal'
      })
    });
  });

  await page.route('**/api/portal/paciente', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(portalPaciente) });
  });

  return { payloadAtivacao: () => payloadAtivacao };
}

test.describe('primeiro acesso do paciente', () => {
  test('ativa convite e abre o portal do paciente sem login manual', async ({ page }) => {
    const onboarding = await prepararOnboarding(page);
    await page.goto(`/primeiro-acesso?token=${encodeURIComponent(tokenPrimeiroAcesso)}`);

    await expect(page.getByRole('heading', { name: 'Primeiro acesso' })).toBeVisible();
    await expect(page.getByText('Ana Paula')).toBeVisible();

    await page.locator('input[type="password"]').nth(0).fill('SenhaPaciente@123');
    await page.locator('input[type="password"]').nth(1).fill('SenhaPaciente@123');
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page.getByLabel('Aceito os Termos de uso do OctaClin')).toBeVisible();
    await expect(page.getByLabel('Aceito a Política de privacidade')).toBeVisible();
    await expect(page.getByLabel('Autorizo o tratamento dos meus dados de saúde')).toBeVisible();

    await page.getByLabel('Aceito os Termos de uso do OctaClin').check();
    await page.getByLabel('Aceito a Política de privacidade').check();
    await page.getByLabel('Autorizo o tratamento dos meus dados de saúde').check();
    await page.getByRole('button', { name: 'Ativar acesso' }).click();

    await expect.poll(() => onboarding.payloadAtivacao()).toEqual(
      expect.objectContaining({
        aceiteLgpd: true,
        aceiteTermosUso: true,
        aceitePoliticaPrivacidade: true,
        versaoLgpd: '2026-07',
        versaoTermosUso: '2026-07',
        versaoPoliticaPrivacidade: '2026-07'
      })
    );

    await expect(page).toHaveURL(/\/portal$/);
    await expect(page.getByRole('heading', { name: 'Portal do paciente' })).toBeVisible();
    await expect(page.getByText('Nenhuma ação pendente agora.')).toBeVisible();
  });

  test('orienta paciente quando o link esta sem token', async ({ page }) => {
    await page.goto('/primeiro-acesso');

    await expect(page.getByRole('heading', { name: 'Link de primeiro acesso indisponível' })).toBeVisible();
    await expect(page.getByText('Abra o link completo enviado pelo profissional ou solicite um novo acesso.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Solicitar novo acesso' })).toHaveAttribute('href', '/recuperar-senha');
    await expect(page.getByRole('link', { name: 'Ir para login' })).toHaveAttribute('href', '/login');
  });

  test('orienta paciente quando o convite expirou', async ({ page }) => {
    await page.route(`**/api/pacientes/convites-acesso/${encodeURIComponent(tokenExpirado)}`, async (route) => {
      await route.fulfill({
        status: 410,
        contentType: 'application/json',
        body: JSON.stringify({ mensagem: 'Convite expirado.' })
      });
    });

    await page.goto(`/primeiro-acesso?token=${encodeURIComponent(tokenExpirado)}`);

    await expect(page.getByRole('heading', { name: 'Convite expirado' })).toBeVisible();
    await expect(page.getByText('Solicite um novo acesso para proteger seus dados e concluir a ativação.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Solicitar novo acesso' })).toHaveAttribute('href', '/recuperar-senha');
  });

  test('orienta paciente quando o convite e invalido', async ({ page }) => {
    await page.route(`**/api/pacientes/convites-acesso/${encodeURIComponent(tokenInvalido)}`, async (route) => {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ mensagem: 'Convite não encontrado.' })
      });
    });

    await page.goto(`/primeiro-acesso?token=${encodeURIComponent(tokenInvalido)}`);

    await expect(page.getByRole('heading', { name: 'Convite não encontrado' })).toBeVisible();
    await expect(page.getByText('Confira se o link foi copiado inteiro ou peça um novo convite ao profissional.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir para login' })).toHaveAttribute('href', '/login');
  });

  test('sem internet ao abrir o convite, a mensagem fica em portugues', async ({ page }) => {
    await page.route(`**/api/pacientes/convites-acesso/${encodeURIComponent(tokenPrimeiroAcesso)}`, (route) => route.abort());
    await page.goto(`/primeiro-acesso?token=${encodeURIComponent(tokenPrimeiroAcesso)}`);

    await expect(page.getByRole('heading', { name: 'Não foi possível validar o convite' })).toBeVisible();
    await expect(page.getByText('Não conseguimos conferir o convite. Confira sua internet e tente novamente.')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/failed to fetch/i);
  });

  test('sem resposta ao ativar, orienta tentar entrar antes de repetir', async ({ page }) => {
    await prepararOnboarding(page);
    await page.goto(`/primeiro-acesso?token=${encodeURIComponent(tokenPrimeiroAcesso)}`);
    await page.locator('input[type="password"]').nth(0).fill('SenhaPaciente@123');
    await page.locator('input[type="password"]').nth(1).fill('SenhaPaciente@123');
    await page.getByRole('button', { name: 'Continuar' }).click();
    for (const aceite of ['Aceito os Termos de uso do OctaClin', 'Aceito a Política de privacidade', 'Autorizo o tratamento dos meus dados de saúde']) await page.getByLabel(aceite).check();
    await page.route('**/api/pacientes/convites-acesso/**', (route) => route.abort());
    await page.getByRole('button', { name: 'Ativar acesso' }).click();

    await expect(page.getByText('A conexão falhou e não sabemos se o acesso foi ativado. Tente entrar com a senha que você criou. Se não conseguir, abra este link de novo.')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/failed to fetch/i);
  });
});
