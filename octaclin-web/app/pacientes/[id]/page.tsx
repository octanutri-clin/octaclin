import type { Metadata } from 'next';
import { ConsoleShell } from '@/components/app/console-shell';
import { ProntuarioPaciente } from '@/components/pacientes/prontuario-paciente';

export const metadata: Metadata = { title: 'Prontuário | OctaClin' };

interface PacienteProntuarioPageProps {
  params: Promise<{ id: string }>;
}

export default async function PacienteProntuarioPage(props: PacienteProntuarioPageProps) {
  const params = await props.params;
  return (
    <ConsoleShell titulo="Prontuário do paciente" subtitulo="Linha do tempo clínica">
      <ProntuarioPaciente pacienteId={params.id} />
    </ConsoleShell>
  );
}
