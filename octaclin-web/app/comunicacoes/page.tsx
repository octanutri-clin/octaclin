import type { Metadata } from 'next';
import { ConsoleShell } from '@/components/app/console-shell';
import { PainelComunicacoes } from '@/components/comunicacoes/painel-comunicacoes';

export const metadata: Metadata = { title: 'Comunicações | OctaClin' };

export default function ComunicacoesPage() {
  return (
    <ConsoleShell titulo="Comunicações" subtitulo="Conversas e relacionamento com pacientes">
      <PainelComunicacoes />
    </ConsoleShell>
  );
}
