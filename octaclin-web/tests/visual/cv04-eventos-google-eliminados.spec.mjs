import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const webUrl = process.env.E2E_WEB_URL ?? 'http://localhost:3000';
const permissoes = ['console.acessar', 'operacoes.auditoria.ler', 'operacoes.outbox.reprocessar'];
const json = (corpo, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
const evento = (n, motivo, extra = {}) => ({
  id: `0000000${n}-0000-4000-8000-000000000000`, versao: `179845869812100${n}`, motivo, fuso: 'America/Manaus', profissional: 'Dra. Sintética',
  consultaInicioEm: `2026-07-0${n}T15:00:00.000Z`, consultaFimEm: `2026-07-0${n}T16:00:00.000Z`, bloqueadoEm: '2026-12-20T15:00:00.000Z', ...extra
});

async function abrir(page, responder) {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', url: webUrl }, { name: 'octaclin_refresh_token', value: 'fake', url: webUrl },
    { name: 'octaclin_papel', value: 'SuperAdmin', url: webUrl }, { name: 'octaclin_destino_inicial', value: encodeURIComponent('/operacoes'), url: webUrl }
  ]);
  // As demais áreas não importam aqui: falham juntas e o painel continua navegável.
  await page.route('**/api/**', (r) => r.fulfill(json({ mensagem: 'Fora deste teste.' }, 503)));
  await page.route('**/api/auth/session', (r) => r.fulfill(json({ autenticado: true, papel: 'SuperAdmin', apiUrl: 'http://backend.test', tenantSlug: 'clinica-sintetica', email: 'admin@example.com', expiraEm: '2030-01-01T00:00:00.000Z', permissoes, destinoInicial: '/operacoes' })));
  await page.route('**/api/notificacoes**', (r) => r.fulfill(json({ naoLidas: 0, itens: [] })));
  await page.route('**/api/operacoes/lgpd/eventos-google?*', (r) => r.fulfill(responder(Number(new URL(r.request().url()).searchParams.get('pagina')))));
  await page.goto('/operacoes');
  await page.getByRole('tab', { name: 'LGPD' }).click();
  return page.getByRole('region', { name: 'Eventos do Google de fichas eliminadas' });
}
const dialogo = (page) => page.getByRole('dialog', { name: 'O evento não está mais no Google?' });

const lista = (itens, extra = {}) => json({ aguardando: 0, total: itens.length, pagina: 1, totalPaginas: 1, itens, ...extra });

test.describe('CV-04 3c - eventos do Google de fichas eliminadas', () => {
  test('mostra a data, a agenda e o que fazer; só confirma depois de perguntar', async ({ page }) => {
    let itens = [evento(1, 'google_desconectado'), evento(2, 'conexao_trocada'), evento(3, 'ficha_nao_eliminada', { profissional: null }), evento(4, 'sem_conexao'), evento(5, 'conta_desconhecida')];
    const confirmados = [];
    const secao = await abrir(page, () => lista(itens, { aguardando: 2 }));
    await page.route('**/api/operacoes/lgpd/eventos-google/*/encerrar', (r) => {
      confirmados.push([new URL(r.request().url()).pathname.split('/').at(-2), r.request().postDataJSON()]);
      itens = itens.slice(1);
      return r.fulfill(json({ encerrado: true }));
    });

    await expect(secao.getByRole('listitem')).toHaveCount(5);
    await expect(secao).toContainText('2 eventos estão na fila');
    await expect(secao.getByRole('listitem').nth(0)).toContainText('Agenda de Dra. Sintética');
    await expect(secao.getByRole('listitem').nth(0).getByText(/^Sem apagar desde/)).toHaveText('Sem apagar desde 20/12/2026');
    await expect(secao.getByRole('listitem').nth(0)).toContainText('reconectar na tela Agenda: o OctaClin tenta apagar de novo');
    // R4-780-05: o fuso da consulta, com nome, e não o do navegador (15:00 UTC é 11:00 em Manaus).
    await expect(secao.getByRole('listitem').nth(0)).toContainText(/Consulta de 01\/07\/2026, 11:00 \(Horário .*Amazonas\)/);
    await expect(secao.getByRole('listitem').nth(1)).toContainText('nas tentativas de criar este evento');
    await expect(secao.getByRole('listitem').nth(1)).toContainText('todas as agendas que já usou, mesmo em outras contas');
    // Ficha que não está eliminada: nunca oferece encerrar.
    await expect(secao.getByRole('listitem').nth(2)).toContainText('fale com o suporte');
    await expect(secao.getByRole('listitem').nth(2).getByRole('button')).toHaveCount(0);

    await expect(secao.getByRole('listitem').nth(3)).toContainText('nunca usou o Google Agenda, não há o que apagar');
    await expect(secao.getByRole('listitem').nth(4)).toContainText('Uma conta do Google pode ter várias agendas');
    await expect(secao.getByRole('listitem').nth(4)).toContainText('Se não der para conferir todas, deixe o evento nesta lista');

    await secao.getByRole('button', { name: /Já conferi no Google: consulta de 01\/07\/2026/ }).click();
    await expect(dialogo(page)).toContainText('agenda de Dra. Sintética');
    await expect(dialogo(page)).toContainText(/01\/07\/2026, 11:00 \(Horário .*Amazonas\)/);
    await expect(dialogo(page)).toContainText('o nome do paciente pode continuar visível no Google');
    await expect(dialogo(page)).toContainText('não dá para desfazer');
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
    expect(confirmados).toEqual([]);

    await secao.getByRole('button', { name: /consulta de 01\/07\/2026/ }).click();
    const axe = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
    expect(axe.violations).toEqual([]);
    await dialogo(page).getByRole('button', { name: 'Confirmo, não existe mais' }).click();
    await expect(dialogo(page)).toHaveCount(0);
    await expect(secao.getByRole('status')).toContainText('retirado da lista');
    await expect(secao.getByRole('listitem')).toHaveCount(4);
    await expect(secao.getByRole('heading')).toBeFocused();
    expect(confirmados).toEqual([[evento(1).id, { versao: evento(1).versao }]]);

    await secao.getByRole('button', { name: /consulta de 04\/07\/2026/ }).click();
    await expect(dialogo(page)).toContainText('nunca usou o Google Agenda, ou se alguém procurou em todas as agendas usadas na época');
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
    await secao.getByRole('button', { name: /consulta de 02\/07\/2026/ }).click();
    await expect(dialogo(page)).toContainText('procurou em todas as agendas do Google já usadas com o OctaClin');
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
    await secao.getByRole('button', { name: /consulta de 05\/07\/2026/ }).click();
    await expect(dialogo(page)).toContainText('procurou em todas as agendas do Google já usadas com o OctaClin');
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
  });

  test('evento que voltou para a fila: explica e atualiza a lista', async ({ page }) => {
    let itens = [evento(1, 'google_desconectado')];
    const secao = await abrir(page, () => lista(itens, { aguardando: itens.length ? 0 : 1 }));
    await page.route('**/api/operacoes/lgpd/eventos-google/*/encerrar', (r) => {
      itens = [];
      return r.fulfill(json({ message: 'O OctaClin voltou a tentar apagar este evento. Atualize a lista.' }, 409));
    });
    await secao.getByRole('button', { name: /Já conferi/ }).click();
    await dialogo(page).getByRole('button', { name: 'Confirmo, não existe mais' }).click();
    await expect(secao.getByRole('alert')).toContainText('voltou a tentar apagar este evento');
    await expect(secao.getByRole('listitem')).toHaveCount(0);
    await expect(secao).toContainText('1 evento está na fila');
  });

  test('falha ao carregar não vira lista vazia, e dá para tentar de novo', async ({ page }) => {
    let falha = true;
    const secao = await abrir(page, () => (falha ? json({ mensagem: 'QueryFailedError' }, 500) : lista([])));
    await expect(secao.getByRole('alert')).toContainText('Não foi possível carregar os eventos do Google');
    await expect(secao).not.toContainText('Nenhum evento');
    await expect(secao).not.toContainText('QueryFailedError');
    falha = false;
    await secao.getByRole('button', { name: 'Atualizar eventos do Google' }).click();
    await expect(secao).toContainText('Nenhum evento do Google precisa de você.');
    await expect(secao.getByRole('alert')).toHaveCount(0);
  });

  test('R4-780-03: motivo que mudou depois da leitura: não encerra, explica e mostra o motivo novo', async ({ page }) => {
    let itens = [evento(1, 'google_desconectado')];
    const secao = await abrir(page, () => lista(itens));
    await page.route('**/api/operacoes/lgpd/eventos-google/*/encerrar', (r) => {
      itens = [evento(1, 'conexao_trocada', { versao: '1798458698129999' })];
      return r.fulfill(json({ message: 'O OctaClin tentou de novo depois que você abriu a lista. Leia o item outra vez antes de confirmar.' }, 409));
    });
    await secao.getByRole('button', { name: /Já conferi/ }).click();
    await dialogo(page).getByRole('button', { name: 'Confirmo, não existe mais' }).click();
    await expect(secao.getByRole('alert')).toContainText('Leia o item outra vez');
    await expect(dialogo(page)).toHaveCount(0);
    await expect(secao.getByRole('listitem')).toContainText('nas tentativas de criar este evento');
  });

  test('R4-780-04: os itens que não dá para encerrar não escondem os próximos', async ({ page }) => {
    const paginas = [[evento(1, 'ficha_nao_eliminada')], [evento(2, 'google_desconectado')]];
    const pedidas = [];
    const secao = await abrir(page, (pagina) => { pedidas.push(pagina); return lista(paginas[pagina - 1], { total: 51, pagina, totalPaginas: 2 }); });
    const paginacao = secao.getByRole('navigation', { name: 'Páginas dos eventos do Google' });
    await expect(paginacao).toContainText('Página 1 de 2 | 51 eventos');
    await expect(paginacao.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    await paginacao.getByRole('button', { name: 'Próxima' }).click();
    await expect(secao.getByRole('listitem')).toContainText('Consulta de 02/07/2026');
    await expect(paginacao.getByRole('button', { name: 'Próxima' })).toBeDisabled();
    // Depois de encerrar, continua na mesma página.
    await page.route('**/api/operacoes/lgpd/eventos-google/*/encerrar', (r) => r.fulfill(json({ encerrado: true })));
    await secao.getByRole('button', { name: /Já conferi/ }).click();
    await dialogo(page).getByRole('button', { name: 'Confirmo, não existe mais' }).click();
    await expect(secao.getByRole('status')).toContainText('retirado da lista');
    expect(pedidas.at(-1)).toBe(2);
    await paginacao.getByRole('button', { name: 'Anterior' }).click();
    await expect(secao.getByRole('listitem')).toContainText('Consulta de 01/07/2026');
  });

  test('lista longa: sem violação de acessibilidade, sem rolagem lateral e com o total', async ({ page }) => {
    const itens = [1, 2, 3].map((n) => evento(n, n === 3 ? 'sem_conexao' : 'falha_google_calendar', { profissional: 'Dra. Sintética de Sobrenome Muito Comprido para Celular' }));
    const secao = await abrir(page, () => lista(itens, { total: 51, totalPaginas: 2 }));
    await expect(secao).toContainText('Página 1 de 2 | 51 eventos');
    const axe = await new AxeBuilder({ page }).include('section[aria-labelledby="eventos-google-titulo"]').analyze();
    expect(axe.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    if (process.env.FOTO) await secao.screenshot({ path: `${process.env.FOTO}-${test.info().project.name}.png` });
  });
});
