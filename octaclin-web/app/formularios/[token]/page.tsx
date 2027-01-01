import type { Metadata } from 'next';
import { FormularioPacientePublico } from '@/components/formularios/formulario-paciente-publico';

export const metadata: Metadata = { title: 'Formulário | OctaClin' };

export default async function FormularioPublicoPage(props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  return <FormularioPacientePublico token={params.token} />;
}
