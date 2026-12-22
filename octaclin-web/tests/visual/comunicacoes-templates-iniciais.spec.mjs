import { expect, test } from '@playwright/test';

test('clínica instala modelos iniciais, visualiza prévia e edita a própria cópia', async ({ page }) => {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Professional', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/comunicacoes'), domain: 'localhost', path: '/' }
  ]);
  await page.route('**/api/auth/session', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    autenticado: true, apiUrl: 'http://backend.test', tenantSlug: 'clinica-sintetica', email: 'operador@example.test',
    expiraEm: '2026-12-31T10:00:00.000Z', papel: 'Professional',
    permissoes: ['comunicacoes.mensagens.ler', 'comunicacoes.canais.gerenciar', 'comunicacoes.templates.gerenciar'],
    destinoInicial: '/comunicacoes'
  }) }));
  await page.route('**/api/comunicacoes/canais', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/api/comunicacoes/mensagens', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/api/comunicacoes/portal-paciente**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"pagina":0,"temMais":false}' }));
  await page.route('**/api/pacientes?**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"total":0}' }));
  await page.route('**/api/profissionais?**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"total":0}' }));

  let templates = [];
  let atualizacao;
  await page.route('**/api/comunicacoes/templates', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(templates) }));
  await page.route('**/api/comunicacoes/templates/iniciais', async (route) => {
    templates = [{ id: 'template-1', canal: 'email', codigoExterno: 'octaclin_inicial_boas_vindas', nome: 'Boas-vindas à clínica',
      conteudo: { assunto: 'Boas-vindas', corpo: 'Olá {{nome}}, acesso disponível.' }, aprovado: false }];
    await route.fulfill({ status: 201, contentType: 'application/json', body: '{"quantidadeCriada":1}' });
  });
  await page.route('**/api/comunicacoes/templates/template-1', async (route) => {
    atualizacao = route.request().postDataJSON();
    templates = [{ ...templates[0], ...atualizacao }];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(templates[0]) });
  });

  await page.goto('/comunicacoes');
  await page.getByRole('tab', { name: 'Configurações' }).click();
  await page.getByRole('button', { name: 'Adicionar modelos iniciais' }).click();
  await expect(page.getByText('1 modelo(s) inicial(is) adicionado(s).')).toBeVisible();
  await page.getByLabel('Template para editar').selectOption('template-1');
  await page.getByRole('button', { name: 'Editar template' }).click();
  await page.getByLabel('Corpo', { exact: true }).fill('Olá {{nome}}, texto revisado.');
  await expect(page.getByRole('region', { name: 'Prévia do template' })).toContainText('Olá Paciente exemplo, texto revisado.');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect.poll(() => atualizacao?.conteudo?.corpo).toBe('Olá {{nome}}, texto revisado.');
  await expect(page.getByText('Template atualizado.')).toBeVisible();
});

test('editor explica quais referências ficam vazias na prévia sem bloquear o salvamento', async ({ page }) => {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Professional', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/comunicacoes'), domain: 'localhost', path: '/' }
  ]);
  await page.route('**/api/auth/session', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    autenticado: true, apiUrl: 'http://backend.test', tenantSlug: 'clinica-sintetica', email: 'operador@example.test',
    expiraEm: '2026-12-31T10:00:00.000Z', papel: 'Professional',
    permissoes: ['comunicacoes.mensagens.ler', 'comunicacoes.canais.gerenciar', 'comunicacoes.templates.gerenciar'],
    destinoInicial: '/comunicacoes'
  }) }));
  await page.route('**/api/comunicacoes/canais', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/api/comunicacoes/mensagens', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/api/comunicacoes/portal-paciente**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"pagina":0,"temMais":false}' }));
  await page.route('**/api/pacientes?**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"total":0}' }));
  await page.route('**/api/profissionais?**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"total":0}' }));
  const templates = [{ id: 'template-1', canal: 'email', codigoExterno: 'modelo_sintetico', nome: 'Aviso sintético',
    conteudo: { assunto: 'Aviso', corpo: 'Olá {{nome}}.' }, aprovado: false }];
  let atualizacao;
  await page.route('**/api/comunicacoes/templates', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(templates) }));
  await page.route('**/api/comunicacoes/templates/template-1', async (route) => {
    atualizacao = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...templates[0], ...atualizacao }) });
  });

  await page.goto('/comunicacoes');
  await page.getByRole('tab', { name: 'Configurações' }).click();
  await page.getByLabel('Template para editar').selectOption('template-1');
  await page.getByRole('button', { name: 'Editar template' }).click();

  const aviso = page.getByRole('status').filter({ hasText: 'ficam vazias na prévia' });
  await expect(aviso).toHaveCount(0);

  await page.getByLabel('Assunto', { exact: true }).fill('Pedido {{ idExterno }}');
  await page.getByLabel('Corpo', { exact: true }).fill('Olá {{nome}}, situação: {{resultadoEnvio.status}}.');
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText('{{idExterno}}');
  await expect(aviso).toContainText('{{resultadoEnvio}}');
  await expect(aviso).toContainText('O sistema reserva os nomes idExterno e resultadoEnvio para registrar o envio.');
  await expect(aviso).toContainText('Se o disparo informar uma referência, use {{referencia}}.');
  await expect(page.getByLabel('Corpo', { exact: true })).toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
  const previa = page.getByRole('region', { name: 'Prévia do template' });
  await expect(previa).toContainText('Pedido');
  await expect(previa).not.toContainText('valor de exemplo');
  await expect(previa).toContainText('Olá Paciente exemplo, situação: .');

  await page.getByLabel('Assunto', { exact: true }).fill('Pedido {{referencia}}');
  await expect(aviso).toContainText('{{resultadoEnvio}}');
  await expect(aviso).not.toContainText('{{idExterno}}');

  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect.poll(() => atualizacao?.conteudo?.corpo).toBe('Olá {{nome}}, situação: {{resultadoEnvio.status}}.');

  await page.getByLabel('Corpo', { exact: true }).fill('Olá {{nome}}, referência {{referencia}}.');
  await expect(aviso).toHaveCount(0);
});

test('aviso de variáveis reservadas usa a mesma região de status e indica os campos', async ({ page }) => {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Professional', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/comunicacoes'), domain: 'localhost', path: '/' }
  ]);
  await page.route('**/api/auth/session', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    autenticado: true, apiUrl: 'http://backend.test', tenantSlug: 'clinica-sintetica', email: 'operador@example.test',
    expiraEm: '2026-12-31T10:00:00.000Z', papel: 'Professional',
    permissoes: ['comunicacoes.mensagens.ler', 'comunicacoes.canais.gerenciar', 'comunicacoes.templates.gerenciar'],
    destinoInicial: '/comunicacoes'
  }) }));
  await page.route('**/api/comunicacoes/canais', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/api/comunicacoes/mensagens', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/api/comunicacoes/portal-paciente**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"pagina":0,"temMais":false}' }));
  await page.route('**/api/pacientes?**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"total":0}' }));
  await page.route('**/api/profissionais?**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"itens":[],"total":0}' }));
  await page.route('**/api/comunicacoes/templates', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));

  await page.goto('/comunicacoes');
  await page.getByRole('tab', { name: 'Configurações' }).click();

  const aviso = page.getByRole('status').and(page.locator('#template-aviso-reservadas'));
  const assunto = page.getByLabel('Assunto', { exact: true });
  const corpo = page.getByLabel('Corpo', { exact: true });
  await expect(aviso).toBeEmpty();
  await expect(aviso).toHaveAttribute('aria-atomic', 'true');
  await expect(aviso).toHaveCSS('position', 'absolute');
  const regiaoInicial = await aviso.elementHandle();

  // E-mail: a variável só no assunto aponta o Assunto, e o Corpo não é descrito pelo aviso.
  await assunto.fill('Pedido {{idExterno}}');
  await corpo.fill('Olá {{nome}}.');
  await expect(aviso).toContainText('{{idExterno}} (Assunto)');
  expect(await aviso.evaluate((atual, inicial) => atual === inicial, regiaoInicial)).toBe(true);
  await expect(assunto).toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
  await expect(corpo).not.toHaveAttribute('aria-describedby', /template-aviso-reservadas/);

  // A mesma variável em dois campos lista os dois.
  await corpo.fill('Olá {{nome}}, pedido {{idExterno}}.');
  await expect(aviso).toContainText('{{idExterno}} (Assunto, Corpo)');
  await expect(corpo).toHaveAttribute('aria-describedby', /template-aviso-reservadas/);

  // WhatsApp: o assunto não conta e o parâmetro reservado aponta o campo de parâmetros.
  await page.locator('#template-canal').selectOption('whatsapp');
  await corpo.fill('Olá {{nome}}.');
  await expect(aviso).toBeEmpty();
  const parametros = page.locator('#template-parametros');
  await parametros.fill('nomePaciente, resultadoEnvio');
  await expect(aviso).toContainText('{{resultadoEnvio}} (Parâmetros do corpo)');
  await expect(aviso).not.toContainText('{{idExterno}}');
  await expect(parametros).toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
  await expect(assunto).not.toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
  await expect(parametros).toBeFocused();

  await parametros.fill('nomePaciente');
  await expect(aviso).toBeEmpty();
  await expect(aviso).toHaveCSS('position', 'absolute');
  expect(await aviso.evaluate((atual, inicial) => atual === inicial, regiaoInicial)).toBe(true);
  await expect(parametros).not.toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
  await expect(parametros).toBeFocused();
});
