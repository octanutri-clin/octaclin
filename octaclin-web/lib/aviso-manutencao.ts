export interface AvisoManutencaoProgramada {
  inicio: string;
  fim: string;
}

const FORMATO = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})\/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})$/;
const DURACAO_MAXIMA_MS = 24 * 60 * 60 * 1000;
const FUSO = 'America/Sao_Paulo';

/** `2027-01-10T22:00` no horário de Brasília. Data que não existe (31/02) não vira o dia seguinte. */
function instante(local: string): Date | undefined {
  const data = new Date(`${local}:00-03:00`);
  if (Number.isNaN(data.getTime())) return undefined;
  return new Date(data.getTime() - 3 * 60 * 60 * 1000).toISOString().startsWith(local) ? data : undefined;
}

/** Lê `inicio/fim`. Valor ausente, malformado ou já encerrado não mostra aviso: um erro de digitação não pode tirar o site do ar. */
export function lerAvisoManutencao(valor: string | undefined, agora = new Date()): AvisoManutencaoProgramada | undefined {
  const partes = FORMATO.exec(valor?.trim() ?? '');
  const inicio = partes && instante(partes[1]);
  const fim = partes && instante(partes[2]);
  if (!inicio || !fim || fim <= inicio || fim.getTime() - inicio.getTime() > DURACAO_MAXIMA_MS || fim <= agora) return undefined;
  return { inicio: inicio.toISOString(), fim: fim.toISOString() };
}

const dia = (iso: string) => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: FUSO }).format(new Date(iso));
const hora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: FUSO }).format(new Date(iso));

/** Última hora antes do início, ou já em andamento: o aviso não fica recolhido. */
export function manutencaoProxima({ inicio }: AvisoManutencaoProgramada, agora = new Date()): boolean {
  return new Date(inicio).getTime() - agora.getTime() <= 60 * 60 * 1000;
}

/** Uma linha, para a faixa recolhida. */
export function resumoAvisoManutencao({ inicio }: AvisoManutencaoProgramada): string {
  return `Manutenção: ${dia(inicio)}, às ${hora(inicio)}`;
}

export function textoAvisoManutencao({ inicio, fim }: AvisoManutencaoProgramada): string {
  const quando = dia(inicio) === dia(fim)
    ? `${dia(inicio)}, das ${hora(inicio)} às ${hora(fim)}`
    : `das ${hora(inicio)} de ${dia(inicio)} às ${hora(fim)} de ${dia(fim)}`;
  return `Manutenção programada: ${quando} (horário de Brasília). O OctaClin ficará fora do ar: salve antes o que estiver fazendo.`;
}
