'use client';

import { useState } from 'react';
import { Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { calcularAguaMl, calcularImc, kcalEmKj, lerNumero, medidaEmMl, ML_POR_MEDIDA, type Medida } from '@/lib/calculadoras-rapidas';

const numero = (valor: number, casas: number) => valor.toLocaleString('pt-BR', { maximumFractionDigits: casas });

function CampoNumero({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (valor: string) => void }) {
  return (
    <label className="grid gap-1">
      <Rotulo>{rotulo}</Rotulo>
      <Campo inputMode="decimal" autoComplete="off" value={valor} onChange={(evento) => aoMudar(evento.target.value)} />
    </label>
  );
}

function Resultado({ texto, conta }: { texto?: string; conta: string }) {
  return (
    <div>
      <p role="status" className="text-base font-semibold text-tinta">{texto ?? 'Preencha os campos'}</p>
      <p className="text-xs text-texto-suave">{conta}</p>
    </div>
  );
}

/** Contas de apoio na consulta. Nada é salvo nem entra no prontuário. */
export function CalculadorasRapidas({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const [peso, setPeso] = useState('');
  const [altura, setAltura] = useState('');
  const [mlPorKg, setMlPorKg] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [medida, setMedida] = useState<Medida>('colher de sopa');
  const [kcal, setKcal] = useState('');

  const imc = calcularImc(lerNumero(peso), lerNumero(altura));
  const agua = calcularAguaMl(lerNumero(peso), lerNumero(mlPorKg));
  const ml = medidaEmMl(lerNumero(quantidade), medida);
  const kj = kcalEmKj(lerNumero(kcal));

  return (
    <Modal aberto={aberto} aoFechar={aoFechar} titulo="Calculadoras rápidas" descricao="Nada do que você digita aqui é salvo.">
      <div className="grid gap-5">
        <section className="grid gap-3" aria-label="IMC e água">
          <h3 className="text-sm font-semibold text-tinta">IMC e água</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <CampoNumero rotulo="Peso (kg)" valor={peso} aoMudar={setPeso} />
            <CampoNumero rotulo="Altura (cm)" valor={altura} aoMudar={setAltura} />
            <CampoNumero rotulo="Água (ml por kg)" valor={mlPorKg} aoMudar={setMlPorKg} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Resultado texto={imc === undefined ? undefined : `IMC ${numero(imc, 1)} kg/m²`} conta="Peso dividido pela altura ao quadrado" />
            <Resultado texto={agua === undefined ? undefined : `${numero(agua, 0)} ml por dia`} conta="Peso vezes os ml por kg que você escolheu" />
          </div>
        </section>
        <section className="grid gap-3 border-t border-linha pt-4" aria-label="Medidas caseiras">
          <h3 className="text-sm font-semibold text-tinta">Medidas caseiras</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoNumero rotulo="Quantidade" valor={quantidade} aoMudar={setQuantidade} />
            <label className="grid gap-1">
              <Rotulo>Medida</Rotulo>
              <Selecao value={medida} onChange={(evento) => setMedida(evento.target.value as Medida)}>
                {Object.entries(ML_POR_MEDIDA).map(([nome, volume]) => <option key={nome} value={nome}>{nome} ({volume} ml)</option>)}
              </Selecao>
            </label>
          </div>
          <Resultado texto={ml === undefined ? undefined : `${numero(ml, 1)} ml`} conta="Volume, não peso: o peso depende do alimento" />
        </section>
        <section className="grid gap-3 border-t border-linha pt-4" aria-label="Energia">
          <h3 className="text-sm font-semibold text-tinta">Energia</h3>
          <CampoNumero rotulo="Calorias (kcal)" valor={kcal} aoMudar={setKcal} />
          <Resultado texto={kj === undefined ? undefined : `${numero(kj, 0)} kJ`} conta="1 kcal = 4,184 kJ" />
        </section>
      </div>
    </Modal>
  );
}
