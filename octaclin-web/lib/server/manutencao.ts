/**
 * Manutenção do web. Com `OCTACLIN_MANUTENCAO_CHAVE` definida, toda página e rota responde 503, e o BFF manda a chave ao
 * backend, que está fechado do mesmo jeito. Quem tem a chave entra por `/manutencao` e testa antes de liberar.
 * Roda também no middleware (Edge): sem `node:crypto` nem `next/headers`.
 */
export const CABECALHO_MANUTENCAO = 'x-octaclin-manutencao';
export const COOKIE_MANUTENCAO = 'octaclin_manutencao';

export function chaveManutencao(valor = process.env.OCTACLIN_MANUTENCAO_CHAVE): string | undefined {
  const chave = valor?.trim();
  if (!chave) return undefined;
  if (chave.length < 32) throw new Error('OCTACLIN_MANUTENCAO_CHAVE precisa ter pelo menos 32 caracteres.');
  return chave;
}

export function cabecalhoManutencaoBff(): Record<string, string> {
  const chave = chaveManutencao();
  return chave ? { [CABECALHO_MANUTENCAO]: chave } : {};
}

/** Compara sem parar na primeira diferença. */
export function chaveConfere(recebida: string | undefined, chave: string): boolean {
  if (!recebida || recebida.length !== chave.length) return false;
  let diferenca = 0;
  for (let i = 0; i < chave.length; i += 1) diferenca |= recebida.charCodeAt(i) ^ chave.charCodeAt(i);
  return diferenca === 0;
}

/** A senha que o navegador pede em `/manutencao`; o nome de usuário é livre. */
export function senhaBasic(cabecalho: string | null): string | undefined {
  if (!cabecalho?.startsWith('Basic ')) return undefined;
  try {
    const credencial = atob(cabecalho.slice(6));
    return credencial.slice(credencial.indexOf(':') + 1);
  } catch {
    return undefined;
  }
}

export const PAGINA_MANUTENCAO = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>OctaClin em manutenção</title></head>
<body style="margin:0;padding:15vh 1.5rem;font:1.125rem/1.6 system-ui,sans-serif;text-align:center;color:#1f2937;background:#f9fafb">
<main><h1 style="font-size:1.5rem">O OctaClin está em manutenção</h1>
<p>Seus dados estão guardados. Tente de novo mais tarde.</p>
<p>Se você é paciente e precisa de algo agora, fale com a sua clínica.</p></main>
</body>
</html>`;
