import { NextRequest } from 'next/server';
import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

export async function PATCH(request: NextRequest) {
  return encaminharPortal(async () => requisitarBackendAutenticado('/portal/paciente/perfil', { method: 'PATCH', body: await request.text() }), { alteraDados: true });
}
