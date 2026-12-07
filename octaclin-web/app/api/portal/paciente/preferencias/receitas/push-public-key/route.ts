import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

export async function GET() {
  return encaminharPortal(() => requisitarBackendAutenticado('/portal/paciente/preferencias/receitas/push-public-key'));
}
