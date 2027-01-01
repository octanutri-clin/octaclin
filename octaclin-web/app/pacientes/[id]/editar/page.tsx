import type { Metadata } from 'next';
import { ConsoleShell } from '@/components/app/console-shell';
import { FormularioPaciente } from '@/components/cadastros/formulario-paciente';

export const metadata: Metadata = { title: 'Editar paciente | OctaClin' };

interface EditarPacientePageProps { params: Promise<{ id: string }> }

export default async function EditarPacientePage({ params }: EditarPacientePageProps) {
  const { id } = await params;
  return <ConsoleShell titulo="Editar paciente" subtitulo="Dados cadastrais e acompanhamento"><FormularioPaciente pacienteId={id} /></ConsoleShell>;
}
