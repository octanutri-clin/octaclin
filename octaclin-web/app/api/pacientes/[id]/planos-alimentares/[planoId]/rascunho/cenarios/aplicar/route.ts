import { executarProxyPlanoAlimentar } from '../../../../_proxy';

interface Params { params: Promise<{ id: string; planoId: string }> }
// Base do rascunho, até quatro operações M04 e o fingerprint (FOOD06 M12-3).
const LIMITE_CORPO_APLICAR = 16 * 1024;

// A permissão grossa é exigida antes de ler o corpo. Papel, tenant, carteira e
// vínculo são provados no backend, sob lock e com CAS de revisão. O proxy lê o
// corpo com limite. Ele ainda repassa o corpo de erro do backend (dívida R4
// P3-1 da M12-2); o cliente nunca o lê nem o mostra.
export async function POST(request: Request, props: Params) {
  const { id, planoId } = await props.params;
  return executarProxyPlanoAlimentar(
    `/pacientes/${encodeURIComponent(id)}/planos-alimentares/${encodeURIComponent(planoId)}/rascunho/cenarios/aplicar`,
    'planos_alimentares.gerenciar',
    { method: 'POST' },
    LIMITE_CORPO_APLICAR,
    request
  );
}
