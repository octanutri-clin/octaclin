/**
 * Lista de pendências da carteira (FOOD06 P3-9). Pura: o BFF projeta a resposta do backend antes do navegador. O BFF não
 * decide autorização (concessão, titular e carteira são do backend, na transação); aqui só se fecha a forma. Allowlist:
 * id do paciente (para o link), nome, quantas informações e quantos pedidos (NUX-A3, P3-10) e a data da mais antiga. Nenhum conteúdo, tipo, gravidade ou autor.
 */
import { formatarDataProntuario } from "./textos-restricoes-prontuario";

/** Igual ao backend: acima disso, `maisPacientes`. */
export const LIMITE_PENDENCIAS_CARTEIRA = 50;

export interface PendenciaCarteiraTela { pacienteId: string; nome: string; informacoes: number; pedidos: number; maisAntigaEm: string }
export interface PendenciasCarteiraTela { pacientes: PendenciaCarteiraTela[]; maisPacientes: boolean }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
const contagem = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Falha fechado: um item fora do formato derruba a lista (503), em vez de sumir um paciente com pendência. */
export function projetarPendenciasCarteira(v: unknown): PendenciasCarteiraTela | null {
  if (!objeto(v) || !Array.isArray(v.pacientes) || typeof v.maisPacientes !== "boolean" || v.pacientes.length > LIMITE_PENDENCIAS_CARTEIRA) return null;
  const vistos = new Set<string>();
  const pacientes: PendenciaCarteiraTela[] = [];
  for (const p of v.pacientes) {
    if (!objeto(p) || typeof p.pacienteId !== "string" || !UUID.test(p.pacienteId) || typeof p.nome !== "string" || p.nome.trim() === "" ||
      !contagem(p.informacoes) || !contagem(p.pedidos) || p.informacoes + p.pedidos < 1 || typeof p.maisAntigaEm !== "string" || !ISO.test(p.maisAntigaEm) ||
      Number.isNaN(Date.parse(p.maisAntigaEm))) return null;
    const id = p.pacienteId.toLowerCase();
    if (vistos.has(id)) return null;
    vistos.add(id);
    pacientes.push({ pacienteId: p.pacienteId, nome: p.nome, informacoes: p.informacoes as number, pedidos: p.pedidos as number, maisAntigaEm: p.maisAntigaEm });
  }
  return { pacientes, maisPacientes: v.maisPacientes };
}

/**
 * NUX-A3 (P3-10): "1 informação · 1 pedido · o mais antigo chegou em 12/11/2026". Só informações: "a mais antiga"; um único
 * item: "chegou em". Sem zero ("0 pedidos" não aparece).
 */
export function descreverPendencia(informacoes: number, pedidos: number, maisAntigaEm: string): string {
  const data = formatarDataProntuario(maisAntigaEm);
  const partes = [
    informacoes > 0 ? (informacoes === 1 ? "1 informação" : `${informacoes} informações`) : null,
    pedidos > 0 ? (pedidos === 1 ? "1 pedido" : `${pedidos} pedidos`) : null,
  ].filter((p): p is string => p !== null);
  const quando = informacoes + pedidos === 1 ? `chegou em ${data}` : pedidos === 0 ? `a mais antiga chegou em ${data}` : `o mais antigo chegou em ${data}`;
  return [...partes, quando].join(" · ");
}
