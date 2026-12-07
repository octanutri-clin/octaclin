import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

export async function GET() {
  return encaminharPortal(() => requisitarBackendAutenticado('/portal/paciente/preferencias/receitas'));
}

export async function PUT(request: Request) {
  return encaminharPortal(async () => requisitarBackendAutenticado('/portal/paciente/preferencias/receitas', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: await request.text() }), { alteraDados: true });
}
