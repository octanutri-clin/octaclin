/**
 * Copia para a área de transferência e diz se deu certo. Fora de HTTPS, ou com a permissão negada, o navegador não copia: quem chama
 * mostra o texto na tela e avisa, em vez de dizer que copiou.
 */
export async function copiarParaAreaDeTransferencia(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}
