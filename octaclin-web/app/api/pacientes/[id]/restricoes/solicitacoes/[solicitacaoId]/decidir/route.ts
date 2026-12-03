import { tratarDecidirSolicitacao } from '@/lib/server/restricoes-prontuario-bff';

export async function POST(request: Request, props: { params: Promise<{ id: string; solicitacaoId: string }> }) {
  const { id, solicitacaoId } = await props.params;
  return tratarDecidirSolicitacao(request, id, solicitacaoId);
}
