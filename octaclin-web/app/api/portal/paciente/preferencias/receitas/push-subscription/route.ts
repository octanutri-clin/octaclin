import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

export async function POST(request: Request) {
  return encaminharPortal(async () => requisitarBackendAutenticado('/portal/paciente/preferencias/receitas/push-subscription', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: await request.text() }), { alteraDados: true });
}

export async function DELETE(request: Request) {
  return encaminharPortal(async () => requisitarBackendAutenticado('/portal/paciente/preferencias/receitas/push-subscription/revogar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: await request.text() }), { alteraDados: true });
}
