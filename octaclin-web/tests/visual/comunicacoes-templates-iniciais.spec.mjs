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

test('editor avisa que variáveis reservadas ao registro de envio saem vazias', async ({ page }) => {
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

  const aviso = page.getByRole('status').filter({ hasText: 'ficam vazias' });
  await expect(aviso).toHaveCount(0);

  await page.getByLabel('Assunto', { exact: true }).fill('Pedido {{ idExterno }}');
  await page.getByLabel('Corpo', { exact: true }).fill('Olá {{nome}}, situação: {{resultadoEnvio.status}}.');
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText('{{idExterno}}');
  await expect(aviso).toContainText('{{resultadoEnvio}}');
  await expect(aviso).toContainText('{{referencia}}');
  await expect(page.getByLabel('Corpo', { exact: true })).toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
  // R4-716-01: o campo que pode acionar o aviso também fica associado a ele, inclusive ao voltar o foco.
  await page.getByLabel('Assunto', { exact: true }).focus();
  await expect(page.getByLabel('Assunto', { exact: true })).toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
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
  await expect(page.getByLabel('Assunto', { exact: true })).not.toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
  // A região de status continua montada para anunciar o próximo aviso.
  await expect(page.locator('#template-aviso-reservadas-regiao')).toHaveAttribute('role', 'status');
});

// R4-716-01: em WhatsApp, os Parâmetros também podem acionar o aviso e ficam associados a ele. Dados sintéticos.
test('parâmetros do WhatsApp com variável reservada ficam associados ao aviso', async ({ page }) => {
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
  const templates = [{ id: 'template-2', canal: 'whatsapp', codigoExterno: 'modelo_sintetico_wa', nome: 'Lembrete sintético',
    conteudo: { corpo: 'Olá {{1}}.', idioma: 'pt_BR', parametros: ['nomePaciente'] }, aprovado: false }];
  await page.route('**/api/comunicacoes/templates', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(templates) }));

  await page.goto('/comunicacoes');
  await page.getByRole('tab', { name: 'Configurações' }).click();
  await page.getByLabel('Template para editar').selectOption('template-2');
  await page.getByRole('button', { name: 'Editar template' }).click();

  const parametros = page.getByLabel('Parametros do corpo', { exact: true });
  await expect(parametros).not.toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
  await parametros.fill('nomePaciente, idExterno');
  await expect(page.getByRole('status').filter({ hasText: 'ficam vazias' })).toContainText('{{idExterno}}');
  await parametros.focus();
  await expect(parametros).toHaveAttribute('aria-describedby', /template-aviso-reservadas/);
});
