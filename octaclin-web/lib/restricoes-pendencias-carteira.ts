/**
 * Lista de pendências da carteira (FOOD06 P3-9). Pura: o BFF projeta a resposta do backend antes do navegador. O BFF não
 * decide autorização (concessão, titular e carteira são do backend, na transação); aqui só se fecha a forma. Allowlist:
 * id do paciente (para o link), nome, quantidade e data da mais antiga. Nenhum conteúdo, tipo, gravidade ou autor.
 */
import { formatarDataProntuario } from "./textos-restricoes-prontuario";

/** Igual ao backend: acima disso, `maisPacientes`. */
export const LIMITE_PENDENCIAS_CARTEIRA = 50;

export interface PendenciaCarteiraTela { pacienteId: string; nome: string; quantidade: number; maisAntigaEm: string }
export interface PendenciasCarteiraTela { pacientes: PendenciaCarteiraTela[]; maisPacientes: boolean }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Falha fechado: um item fora do formato derruba a lista (503), em vez de sumir um paciente com pendência. */
export function projetarPendenciasCarteira(v: unknown): PendenciasCarteiraTela | null {
  if (!objeto(v) || !Array.isArray(v.pacientes) || typeof v.maisPacientes !== "boolean" || v.pacientes.length > LIMITE_PENDENCIAS_CARTEIRA) return null;
  const vistos = new Set<string>();
  const pacientes: PendenciaCarteiraTela[] = [];
  for (const p of v.pacientes) {
    if (!objeto(p) || typeof p.pacienteId !== "string" || !UUID.test(p.pacienteId) || typeof p.nome !== "string" || p.nome.trim() === "" ||
      !Number.isSafeInteger(p.quantidade) || (p.quantidade as number) < 1 || typeof p.maisAntigaEm !== "string" || !ISO.test(p.maisAntigaEm) ||
      Number.isNaN(Date.parse(p.maisAntigaEm))) return null;
    const id = p.pacienteId.toLowerCase();
    if (vistos.has(id)) return null;
    vistos.add(id);
    pacientes.push({ pacienteId: p.pacienteId, nome: p.nome, quantidade: p.quantidade as number, maisAntigaEm: p.maisAntigaEm });
  }
  return { pacientes, maisPacientes: v.maisPacientes };
}

/** "2 itens · o mais antigo chegou em 12/11/2026"; no singular, "1 item · chegou em 12/11/2026". */
export function descreverPendencia(quantidade: number, maisAntigaEm: string): string {
  const data = formatarDataProntuario(maisAntigaEm);
  return quantidade === 1 ? `1 item · chegou em ${data}` : `${quantidade} itens · o mais antigo chegou em ${data}`;
}
