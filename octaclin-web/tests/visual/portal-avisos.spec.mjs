import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Só dados sintéticos. Cobre o aviso de sessão encerrada com retorno à mesma tela, o contador da conversa e a
// atualização do plano depois de uma troca que não foi confirmada.
const portal = {
  paciente: { id: 'paciente-1', nome: 'Paciente Sintético', statusAdesao: 'aderente' },
  perfil: { preferenciasContato: { email: true, whatsapp: false } },
  resumo: {
    consultasProximas: 0, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0, tarefasPendentes: 0,
    materiaisDisponiveis: 0, checkinsRecentes: 0, notificacoesPendentes: 0, notificacoesHistorico: 0
  },
  evolucaoPeso: [], progresso: { metricas: [], marcos: [] }, consultasProximas: [], formulariosPendentes: [], formulariosRespondidos: [],
  mensagensRecentes: [], notificacoesPaciente: [], tarefasAcompanhamento: [], materiaisDisponiveis: [], diariosRecentes: [],
  lgpd: { consentimentos: [], solicitacoes: [] }
};
const SESSAO = 'Sua sessão terminou. Entre novamente.';
const json = (status, corpo) => ({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
const em = (caminho) => (url) => url.pathname === caminho;

async function preparar(page) {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Patient', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/portal'), domain: 'localhost', path: '/' }
  ]);
  await page.route(em('/api/portal/paciente'), (rota) => rota.fulfill(json(200, portal)));
  await page.route(em('/api/portal/paciente/conversa'), (rota) => rota.fulfill(json(200, null)));
}

function planoSintetico(escolha, substituicoes = [{ id: 'alt-1', descricao: 'Alternativa sintética', quantidade: 1, unidade: 'porção', porcaoGramas: 90, preferida: false }]) {
  return {
    id: 'plano-1', titulo: 'Plano sintético', numeroVersao: 1, publicadoEm: '2026-10-10T12:00:00.000Z', apresentacaoEstado: 'configurada',
    preferenciasApresentacao: { horario: true, macros: true, medidasCaseiras: true, orientacoes: true, substituicoesExpandidas: true, modoCompacto: false },
    refeicoes: [{ id: 'refeicao-1', nome: 'Lanche', itens: [{
      id: 'item-1', descricao: 'Principal sintético', quantidade: 1, unidade: 'porção', porcaoGramas: 100, substituicoesVisiveisInicialmente: 2,
      ...(escolha ? { escolhaAtualSubstituicaoId: escolha } : {}), substituicoes
    }] }]
  };
}

/** Abre o plano, faz a troca (que falha com `falha`) e devolve o controle das próximas leituras do plano. */
async function trocarComFalha(page, falha) {
  const leitura = { responder: (rota) => rota.fulfill(json(200, planoSintetico())), total: 0 };
  await preparar(page);
  await page.route(em('/api/portal/paciente/planos-alimentares'), (rota) => rota.fulfill(json(200, {
    itens: [{ id: 'plano-1', titulo: 'Plano sintético', numeroVersao: 1, publicadoEm: '2026-10-10T12:00:00.000Z' }], total: 1, pagina: 1, limite: 10
  })));
  await page.route(em('/api/portal/paciente/planos-alimentares/plano-1'), (rota) => { leitura.total += 1; return leitura.responder(rota); });
  await page.route(em('/api/portal/paciente/plano-alimentar/itens/item-1/escolha'), falha);
  await page.goto('/portal/plano');
  await page.getByRole('radio', { name: /Alternativa sintética/ }).click();
  await page.getByRole('button', { name: 'Confirmar troca' }).click();
  await expect(page.locator('[role$="dialog"]')).toHaveCount(0);
  return leitura;
}

async function semRolagemLateral(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test.describe('avisos do portal do paciente', () => {
  test('sessão encerrada ao enviar mensagem oferece Entrar e volta para a mesma tela', async ({ page }) => {
    await preparar(page);
    await page.route(em('/api/portal/paciente/conversa/mensagens'), (rota) => rota.fulfill(json(401, { mensagem: SESSAO })));
    await page.goto('/portal/mensagens');
    await page.getByLabel('Nova mensagem').fill('Texto sintético que ainda não foi enviado.');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    const aviso = page.getByRole('alert').filter({ hasText: SESSAO });
    await expect(aviso).toBeVisible();
    await expect(aviso).toBeFocused();
    await expect(aviso).toContainText('Se você escreveu algo que ainda não enviou, copie o texto antes de entrar.');
    await expect(page.getByLabel('Nova mensagem')).toHaveValue('Texto sintético que ainda não foi enviado.');
    await semRolagemLateral(page);
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);

    await page.context().clearCookies();
    await aviso.getByRole('link', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/login\?redirect=%2Fportal%2Fmensagens$/);
    expect(page.url()).not.toContain('sint');
  });

  test('sessão encerrada ao abrir o portal oferece Entrar no lugar de Tentar novamente', async ({ page }) => {
    await preparar(page);
    await page.route(em('/api/portal/paciente'), (rota) => rota.fulfill(json(401, { mensagem: SESSAO })));
    await page.goto('/portal/plano');
    await expect(page.getByRole('heading', { name: 'Sua sessão terminou' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tentar novamente' })).toHaveCount(0);
    await page.context().clearCookies();
    await page.getByRole('link', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/login\?redirect=%2Fportal%2Fplano$/);
  });

  test('sessão encerrada ao carregar a conversa oferece Entrar sem tirar o foco de onde a pessoa está', async ({ page }) => {
    await preparar(page);
    let liberar;
    const espera = new Promise((resolver) => { liberar = resolver; });
    await page.route(em('/api/portal/paciente/conversa'), async (rota) => { await espera; await rota.fulfill(json(401, { mensagem: SESSAO })); });
    await page.goto('/portal/mensagens');
    await page.getByLabel('Nova mensagem').focus();
    liberar();
    await expect(page.getByRole('alert').filter({ hasText: SESSAO }).getByRole('link', { name: 'Entrar' })).toBeVisible();
    await expect(page.getByLabel('Nova mensagem')).toBeFocused();
  });

  test('outras falhas não oferecem Entrar', async ({ page }) => {
    await preparar(page);
    await page.route(em('/api/portal/paciente/conversa/mensagens'), (rota) => rota.fulfill(json(429, { mensagem: 'Muitas tentativas seguidas.' })));
    await page.goto('/portal/mensagens');
    await page.getByLabel('Nova mensagem').fill('Texto sintético.');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Muitas tentativas seguidas.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Entrar' })).toHaveCount(0);
  });

  test('a lista de planos com sessão encerrada também oferece Entrar', async ({ page }) => {
    await preparar(page);
    await page.route(em('/api/portal/paciente/planos-alimentares'), (rota) => rota.fulfill(json(401, { mensagem: SESSAO })));
    await page.goto('/portal/plano');
    await expect(page.getByRole('alert').filter({ hasText: SESSAO }).getByRole('link', { name: 'Entrar' })).toBeVisible();
  });

  for (const [area, caminho, api] of [
    ['receitas', '/portal/receitas', '/api/portal/paciente/receitas'],
    ['restrições', '/portal/restricoes', '/api/portal/paciente/restricoes']
  ]) {
    test(`a área de ${area} com sessão encerrada também oferece Entrar`, async ({ page }) => {
      await preparar(page);
      await page.route((url) => url.pathname.startsWith(api), (rota) => rota.fulfill(json(401, { mensagem: SESSAO })));
      await page.goto(caminho);
      await expect(page.getByText(SESSAO)).toBeVisible();
      await expect(page.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', caminho);
    });
  }

  test('a conversa mostra quantos caracteres foram usados e avisa no limite', async ({ page }) => {
    await preparar(page);
    await page.goto('/portal/mensagens');
    const campo = page.getByLabel('Nova mensagem');
    await expect(page.getByText('0 de 5.000 caracteres')).toBeVisible();
    await campo.fill('abc');
    await expect(page.getByText('3 de 5.000 caracteres')).toBeVisible();
    await expect(campo).toHaveAccessibleDescription(/3 de 5\.000 caracteres/);
    await expect(page.getByText(/chegou ao limite/)).toHaveCount(0);

    await campo.fill('a'.repeat(4999));
    await campo.press('End');
    await page.keyboard.type('bcd');
    await expect(page.getByText('5.000 de 5.000 caracteres')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Você chegou ao limite. Se colou um texto maior, o final ficou de fora.' })).toBeVisible();
    await semRolagemLateral(page);
  });

  test('depois da troca sem resposta, Atualizar plano confirma que ela foi registrada', async ({ page }) => {
    const leitura = await trocarComFalha(page, (rota) => rota.abort('internetdisconnected'));
    await expect(page.getByRole('status').filter({ hasText: 'Não conseguimos confirmar se sua troca foi registrada.' })).toContainText('toque em “Atualizar plano”');
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
    leitura.responder = (rota) => rota.fulfill(json(200, planoSintetico('alt-1')));
    await page.getByRole('button', { name: 'Atualizar plano' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Plano atualizado. Sua troca está registrada.' })).toBeVisible();
    await expect(page.getByRole('radio', { name: /Alternativa sintética/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('button', { name: 'Atualizar plano' })).toHaveCount(0);
    expect(leitura.total).toBe(2);
  });

  test('Atualizar plano diz quando a troca não foi registrada e deixa escolher de novo', async ({ page }) => {
    const leitura = await trocarComFalha(page, (rota) => rota.fulfill(json(503, { mensagem: 'Não conseguimos confirmar se sua troca foi registrada.' })));
    await page.getByRole('button', { name: 'Atualizar plano' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Plano atualizado. Sua troca não aparece registrada. Se ainda quiser, escolha de novo.' })).toBeVisible();
    await expect(page.getByRole('radio', { name: /Principal sintético/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: /Alternativa sintética/ })).toBeEnabled();
    expect(leitura.total).toBe(2);
  });

  test('Atualizar plano sem internet mantém o plano na tela e o botão', async ({ page }) => {
    const leitura = await trocarComFalha(page, (rota) => rota.abort('internetdisconnected'));
    leitura.responder = (rota) => rota.abort('internetdisconnected');
    await page.getByRole('button', { name: 'Atualizar plano' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Ainda não conseguimos atualizar o plano. Confira a internet e tente de novo.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Atualizar plano' })).toBeVisible();
    await expect(page.getByRole('radio', { name: /Principal sintético/ })).toBeVisible();
  });

  test('opção retirada do plano some depois de Atualizar plano', async ({ page }) => {
    const leitura = await trocarComFalha(page, (rota) => rota.fulfill(json(404, { mensagem: 'Sua troca não foi registrada.' })));
    const outra = [{ id: 'alt-2', descricao: 'Outra opção', quantidade: 1, unidade: 'porção', porcaoGramas: 80, preferida: false }];
    leitura.responder = (rota) => rota.fulfill(json(200, planoSintetico(undefined, outra)));
    await page.getByRole('button', { name: 'Atualizar plano' }).click();
    await expect(page.getByRole('radio', { name: /Outra opção/ })).toBeVisible();
    await expect(page.getByRole('radio', { name: /Alternativa sintética/ })).toHaveCount(0);
  });

  test('alimento que perdeu as trocas avisa que o plano mudou', async ({ page }) => {
    const leitura = await trocarComFalha(page, (rota) => rota.fulfill(json(403, { mensagem: 'Sua troca não foi registrada.' })));
    leitura.responder = (rota) => rota.fulfill(json(200, planoSintetico(undefined, [])));
    await page.getByRole('button', { name: 'Atualizar plano' }).click();
    const mudou = page.getByRole('status').filter({ hasText: 'Seu plano mudou desde que você abriu esta tela.' });
    await expect(mudou).toBeVisible();
    await expect(mudou).toBeFocused();
    await expect(page.getByRole('radio')).toHaveCount(0);
  });

  test('troca com sessão encerrada oferece Entrar e não Atualizar plano', async ({ page }) => {
    await trocarComFalha(page, (rota) => rota.fulfill(json(401, { mensagem: 'Sua sessão terminou e a troca não foi registrada.' })));
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Atualizar plano' })).toHaveCount(0);
  });

  test('plano retirado durante a atualização volta para a lista com o motivo', async ({ page }) => {
    const leitura = await trocarComFalha(page, (rota) => rota.fulfill(json(404, { mensagem: 'Sua troca não foi registrada.' })));
    leitura.responder = (rota) => rota.fulfill(json(404, { mensagem: 'Este plano não está mais disponível.' }));
    await page.getByRole('button', { name: 'Atualizar plano' }).click();
    await expect(page.getByText('Este plano deixou de estar disponível.')).toBeVisible();
    await expect(page.getByRole('radio', { name: /Alternativa sintética/ })).toHaveCount(0);
  });
});
