import type { Metadata } from 'next';
import { ConsoleShell } from '@/components/app/console-shell';
import { PainelIa } from '@/components/ia/painel-ia';

export const metadata: Metadata = { title: 'Sugestões assistidas | OctaClin' };

export default function IaPage() {
  return (
    <ConsoleShell titulo="Sugestões assistidas" subtitulo="Revisão humana obrigatória">
      <PainelIa />
    </ConsoleShell>
  );
}
