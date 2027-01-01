import type { Metadata } from 'next';
import { FormularioAgendamentoPublico } from '@/components/agenda/formulario-agendamento-publico';

export const metadata: Metadata = { title: 'Agendar consulta | OctaClin' };

export default async function AgendarPublicoPage(props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  return <FormularioAgendamentoPublico token={params.token} />;
}
