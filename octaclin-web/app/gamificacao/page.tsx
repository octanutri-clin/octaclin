import type { Metadata } from 'next';
import { ConsoleShell } from '@/components/app/console-shell';
import { PainelGamificacao } from '@/components/gamificacao/painel-gamificacao';

export const metadata: Metadata = { title: 'Metas e adesão | OctaClin' };

export default function GamificacaoPage() {
  return (
    <ConsoleShell titulo="Metas e adesão" subtitulo="Recurso opcional por paciente">
      <PainelGamificacao />
    </ConsoleShell>
  );
}
