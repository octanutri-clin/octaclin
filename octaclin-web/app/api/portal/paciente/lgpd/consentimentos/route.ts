import { NextRequest } from 'next/server';
import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

export async function POST(request: NextRequest) {
  return encaminharPortal(async () => requisitarBackendAutenticado('/portal/paciente/lgpd/consentimentos', { method: 'POST', body: await request.text() }), { alteraDados: true });
}
