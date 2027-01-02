/** Partes puras dos horários livres. Trabalham no relógio de quem usa, como a agenda. */
export interface FaixaSemanal {
  /** 0 é domingo. */
  diaSemana: number;
  horaInicio: string;
  horaFim: string;
}

export interface Intervalo {
  inicio: Date;
  fim: Date;
}

const PASSO_MS = 10 * 60_000;

function noDia(dia: Date, hora: string) {
  const [horas, minutos] = hora.split(':').map(Number);
  return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), horas, minutos);
}

/** Espaços livres do dia dentro do expediente, de `agora` em diante, em que cabe uma consulta da duração pedida. */
export function espacosLivresDoDia(dia: Date, faixas: readonly FaixaSemanal[], ocupados: readonly Intervalo[], duracaoMinutos: number, agora: Date): Intervalo[] {
  const duracao = duracaoMinutos * 60_000;
  const ordenados = [...ocupados].sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  return faixas
    .filter((faixa) => faixa.diaSemana === dia.getDay())
    .map((faixa) => ({ inicio: noDia(dia, faixa.horaInicio).getTime(), fim: noDia(dia, faixa.horaFim).getTime() }))
    .sort((a, b) => a.inicio - b.inicio)
    .flatMap(({ inicio, fim }) => {
      const livres: Intervalo[] = [];
      // Começo em minuto redondo: ninguém marca consulta às 14h07.
      let cursor = Math.max(inicio, Math.ceil(agora.getTime() / PASSO_MS) * PASSO_MS);
      const guardar = (ate: number) => {
        if (ate - cursor >= duracao) livres.push({ inicio: new Date(cursor), fim: new Date(ate) });
      };
      for (const ocupado of ordenados) {
        if (ocupado.fim.getTime() <= cursor || ocupado.inicio.getTime() >= fim) continue;
        guardar(ocupado.inicio.getTime());
        cursor = Math.max(cursor, ocupado.fim.getTime());
      }
      guardar(fim);
      return livres;
    });
}

/** Quantas consultas da duração pedida cabem nos espaços. */
export function contarVagas(espacos: readonly Intervalo[], duracaoMinutos: number): number {
  return espacos.reduce((total, { inicio, fim }) => total + Math.floor((fim.getTime() - inicio.getTime()) / (duracaoMinutos * 60_000)), 0);
}

export function proximoHorarioLivre(faixas: readonly FaixaSemanal[], ocupados: readonly Intervalo[], duracaoMinutos: number, agora: Date, dias: number): Date | undefined {
  for (let indice = 0; indice < dias; indice += 1) {
    const dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + indice);
    const [primeiro] = espacosLivresDoDia(dia, faixas, ocupados, duracaoMinutos, agora);
    if (primeiro) return primeiro.inicio;
  }
  return undefined;
}
