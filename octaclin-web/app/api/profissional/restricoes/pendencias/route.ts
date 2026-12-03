import { tratarListarPendenciasCarteira } from '@/lib/server/restricoes-pendencias-carteira-bff';

export async function POST(request: Request) {
  return tratarListarPendenciasCarteira(request);
}
