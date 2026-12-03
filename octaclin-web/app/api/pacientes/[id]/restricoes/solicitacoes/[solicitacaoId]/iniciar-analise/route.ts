import { tratarIniciarAnaliseSolicitacao } from '@/lib/server/restricoes-prontuario-bff';

export async function POST(request: Request, props: { params: Promise<{ id: string; solicitacaoId: string }> }) {
  const { id, solicitacaoId } = await props.params;
  return tratarIniciarAnaliseSolicitacao(request, id, solicitacaoId);
}
