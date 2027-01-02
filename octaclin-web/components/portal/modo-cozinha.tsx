'use client';

import { useEffect, useRef, useState } from 'react';
import { ChefHat, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Campo } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { minutosValidos, passosDaReceita, relogio } from '@/lib/modo-cozinha';

interface IngredienteCozinha { nome: string; quantidade: string }

/** Três bipes curtos. Sem som disponível, o aviso na tela e a vibração continuam valendo. */
function tocarAlarme(contexto: AudioContext | null) {
  navigator.vibrate?.([300, 150, 300, 150, 300]);
  if (!contexto) return;
  for (let bipe = 0; bipe < 3; bipe += 1) {
    const inicio = contexto.currentTime + bipe * 0.5;
    const oscilador = contexto.createOscillator();
    const volume = contexto.createGain();
    oscilador.frequency.value = 880;
    volume.gain.setValueAtTime(0.25, inicio);
    oscilador.connect(volume).connect(contexto.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + 0.3);
  }
}

/** O fim é uma hora marcada, não uma contagem: a tela pode dormir e o tempo continua certo quando ela volta. */
function useCronometro() {
  const [estado, setEstado] = useState<{ restanteMs: number; fimEm: number | null; acabou: boolean }>({ restanteMs: 0, fimEm: null, acabou: false });
  const audioRef = useRef<AudioContext | null>(null);
  const { fimEm } = estado;

  useEffect(() => {
    if (fimEm === null) return;
    const conferir = () => {
      const restanteMs = fimEm - Date.now();
      if (restanteMs > 0) { setEstado((atual) => atual.fimEm === fimEm ? { ...atual, restanteMs } : atual); return; }
      window.clearInterval(intervalo);
      setEstado({ restanteMs: 0, fimEm: null, acabou: true });
      tocarAlarme(audioRef.current);
    };
    const intervalo = window.setInterval(conferir, 250);
    document.addEventListener('visibilitychange', conferir);
    return () => { window.clearInterval(intervalo); document.removeEventListener('visibilitychange', conferir); };
  }, [fimEm]);

  useEffect(() => () => { void audioRef.current?.close().catch(() => undefined); }, []);

  return {
    ...estado,
    iniciar(ms: number) {
      // O navegador só libera som criado a partir de um toque.
      try { audioRef.current ??= new AudioContext(); void audioRef.current.resume(); } catch { audioRef.current = null; }
      setEstado({ restanteMs: ms, fimEm: Date.now() + ms, acabou: false });
    },
    pausar: () => setEstado((atual) => ({ ...atual, restanteMs: atual.fimEm === null ? atual.restanteMs : Math.max(0, atual.fimEm - Date.now()), fimEm: null })),
    zerar: () => setEstado({ restanteMs: 0, fimEm: null, acabou: false })
  };
}

/** Mantém a tela acesa enquanto o modo cozinha está aberto. Devolve se o aparelho aceitou. */
function useTelaAcesa(ativa: boolean) {
  const [acesa, setAcesa] = useState(false);
  useEffect(() => {
    if (!ativa || !navigator.wakeLock) return;
    let trava: WakeLockSentinel | null = null;
    let encerrado = false;
    const pedir = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const nova = await navigator.wakeLock.request('screen');
        if (encerrado) { void nova.release(); return; }
        trava = nova;
        setAcesa(true);
      } catch { setAcesa(false); }
    };
    void pedir();
    // O navegador solta a trava quando a aba sai da frente: pede de novo na volta.
    document.addEventListener('visibilitychange', pedir);
    return () => { encerrado = true; document.removeEventListener('visibilitychange', pedir); void trava?.release(); setAcesa(false); };
  }, [ativa]);
  return acesa;
}

function ItemMarcavel({ marcado, aoMarcar, children }: { marcado: boolean; aoMarcar: () => void; children: React.ReactNode }) {
  return <label className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-md border border-linha p-3 text-lg leading-snug ${marcado ? 'bg-superficie text-texto-suave line-through' : 'text-tinta'}`}>
    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={marcado} onChange={aoMarcar} />
    <span className="min-w-0 break-words">{children}</span>
  </label>;
}

/**
 * Receita em letra grande, com passos marcáveis, tela acesa e cronômetro. Nada é gravado: as marcas e o tempo somem ao fechar a receita.
 * Fechar o diálogo não para o cronômetro, que continua à vista no botão.
 */
export function ModoCozinha({ nome, ingredientes, instrucoes }: { nome: string; ingredientes: IngredienteCozinha[]; instrucoes?: string }) {
  const [aberto, setAberto] = useState(false);
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [minutos, setMinutos] = useState('10');
  const cronometro = useCronometro();
  const telaAcesa = useTelaAcesa(aberto);
  const passos = passosDaReceita(instrucoes);
  const minutosLidos = minutosValidos(minutos);
  const correndo = cronometro.fimEm !== null;
  const pausado = !correndo && cronometro.restanteMs > 0;

  const marcar = (chave: string) => setMarcados((atuais) => {
    const proximos = new Set(atuais);
    if (!proximos.delete(chave)) proximos.add(chave);
    return proximos;
  });
  const avisoFim = cronometro.acabou ? <p role="alert" className="rounded-md border border-alerta-borda bg-alerta-suave p-3 text-base font-semibold text-alerta-forte">O tempo acabou.</p> : null;

  return <div className="grid gap-2">
    <div className="flex flex-wrap items-center gap-3">
      <Botao type="button" variante="secundario" onClick={() => setAberto(true)}><ChefHat size={16} aria-hidden="true" /> Modo cozinha</Botao>
      {!aberto && (correndo || pausado) ? <p className="flex items-center gap-1 text-sm font-semibold tabular-nums text-tinta"><Timer size={16} aria-hidden="true" /> Cronômetro: {relogio(cronometro.restanteMs)}{pausado ? ' (pausado)' : ''}</p> : null}
    </div>
    {!aberto ? avisoFim : null}
    <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo={`Modo cozinha: ${nome}`} className="max-w-2xl">
      <div className="grid gap-6">
        <p className="text-sm text-texto-suave">{telaAcesa ? 'A tela fica acesa enquanto este modo estiver aberto.' : 'Este aparelho não permite manter a tela acesa por aqui.'} As marcas não são guardadas.</p>
        <section aria-label="Cronômetro" className="grid gap-3 rounded-md border border-linha bg-superficie p-3">
          <h3 className="flex items-center gap-2 text-base font-semibold text-tinta"><Timer size={18} aria-hidden="true" /> Cronômetro</h3>
          {correndo || pausado ? <>
            <p role="timer" className="text-4xl font-semibold tabular-nums text-tinta">{relogio(cronometro.restanteMs)}</p>
            <div className="flex flex-wrap gap-2">
              {correndo
                ? <Botao type="button" variante="secundario" onClick={cronometro.pausar}><Pause size={16} aria-hidden="true" /> Pausar</Botao>
                : <Botao type="button" variante="primario" onClick={() => cronometro.iniciar(cronometro.restanteMs)}><Play size={16} aria-hidden="true" /> Continuar</Botao>}
              <Botao type="button" variante="secundario" onClick={cronometro.zerar}><RotateCcw size={16} aria-hidden="true" /> Zerar</Botao>
            </div>
          </> : <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm font-medium text-tinta">Minutos
              <Campo className="w-24" inputMode="numeric" autoComplete="off" value={minutos} onChange={(evento) => setMinutos(evento.target.value)} aria-invalid={minutosLidos === null || undefined} aria-describedby={minutosLidos === null ? 'modo-cozinha-minutos-erro' : undefined} />
            </label>
            <Botao type="button" variante="primario" disabled={minutosLidos === null} onClick={() => cronometro.iniciar(minutosLidos! * 60_000)}><Play size={16} aria-hidden="true" /> Iniciar</Botao>
            {minutosLidos === null ? <p id="modo-cozinha-minutos-erro" className="w-full text-sm text-perigo">Digite de 1 a 300 minutos.</p> : null}
          </div>}
          {aberto ? avisoFim : null}
        </section>
        <section aria-label="Ingredientes" className="grid gap-2">
          <h3 className="text-base font-semibold text-tinta">Ingredientes</h3>
          <ul className="grid gap-2">{ingredientes.map((item, indice) => <li key={`${indice}-${item.nome}`}>
            <ItemMarcavel marcado={marcados.has(`i${indice}`)} aoMarcar={() => marcar(`i${indice}`)}>{item.nome}: {item.quantidade}</ItemMarcavel>
          </li>)}</ul>
        </section>
        <section aria-label="Modo de preparo" className="grid gap-2">
          <h3 className="text-base font-semibold text-tinta">Modo de preparo</h3>
          {passos.length ? <ol className="grid gap-2">{passos.map((passo, indice) => <li key={`${indice}-${passo}`}>
            <ItemMarcavel marcado={marcados.has(`p${indice}`)} aoMarcar={() => marcar(`p${indice}`)}><span className="font-semibold">{indice + 1}.</span> {passo}</ItemMarcavel>
          </li>)}</ol> : <p className="text-base text-texto-suave">Esta receita não tem modo de preparo escrito.</p>}
        </section>
      </div>
    </Modal>
  </div>;
}
