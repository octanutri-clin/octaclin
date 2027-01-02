/**
 * Com um campo numérico em foco, rolar a página com o ponteiro sobre ele trocava o valor sem a pessoa perceber.
 * Tirar o foco no início do gesto impede a troca e deixa a página rolar normalmente.
 */
export function impedirTrocaPorRolagem(): () => void {
  const aoRolar = (evento: WheelEvent) => {
    const campo = evento.target;
    if (campo instanceof HTMLInputElement && campo.type === 'number' && campo === document.activeElement) campo.blur();
  };
  document.addEventListener('wheel', aoRolar, { capture: true, passive: true });
  return () => document.removeEventListener('wheel', aoRolar, { capture: true });
}
