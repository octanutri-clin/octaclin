import type { Metadata } from 'next';
import { ConsoleShell } from '@/components/app/console-shell';
import { PainelAutomacoes } from '@/components/automacoes/painel-automacoes';

export const metadata: Metadata = { title: 'Automações | OctaClin' };

export default function AutomacoesPage() {
  return (
    <ConsoleShell titulo="Automações" subtitulo="Quando acontecer, fazer com segurança">
      <PainelAutomacoes />
    </ConsoleShell>
  );
}
