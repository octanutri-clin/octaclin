import { projetarPendenciasCarteira } from "../restricoes-pendencias-carteira";
import { exigirCorpoVazio, repassarRestricoes } from "./restricoes-bff-comum";

/**
 * BFF da lista de pendências da carteira (FOOD06 P3-9). Só a permissão grossa `pacientes.ler`, como a guarda do backend.
 * Papel, concessão `restricoes.confirmar`, titular e carteira são provados no backend, na transação. Corpo exato `{}`.
 */
export const tratarListarPendenciasCarteira = (request: Request) =>
  repassarRestricoes(request, { caminho: "/profissional/restricoes/pendencias/listar", permissao: "pacientes.ler",
    montarCorpo: exigirCorpoVazio, projetar: projetarPendenciasCarteira });
