export interface Aniversariante<T> { pessoa: T; dia: string; emDias: number; idade: number }

const UM_DIA = 86_400_000;

/** Quem faz aniversário de `hoje` (`AAAA-MM-DD`) até `dias` dias à frente. Nascido em 29/02 aparece em 28/02 nos anos sem esse dia. */
export function aniversariantesDosProximosDias<T extends { dataNascimento?: string }>(pessoas: readonly T[], hoje: string, dias = 7): Aniversariante<T>[] {
  const [anoHoje, mesHoje, diaHoje] = hoje.split('-').map(Number);
  const inicio = Date.UTC(anoHoje, mesHoje - 1, diaHoje);
  return pessoas.flatMap((pessoa) => {
    const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(pessoa.dataNascimento ?? '');
    if (!partes) return [];
    const [ano, mes, dia] = partes.slice(1).map(Number);
    for (const anoFesta of [anoHoje, anoHoje + 1]) {
      const ultimoDoMes = new Date(Date.UTC(anoFesta, mes, 0)).getUTCDate();
      const data = Date.UTC(anoFesta, mes - 1, Math.min(dia, ultimoDoMes));
      const emDias = (data - inicio) / UM_DIA;
      if (emDias >= 0 && emDias < dias && anoFesta > ano) {
        return [{ pessoa, dia: new Date(data).toISOString().slice(0, 10), emDias, idade: anoFesta - ano }];
      }
    }
    return [];
  }).sort((a, b) => a.emDias - b.emDias);
}
