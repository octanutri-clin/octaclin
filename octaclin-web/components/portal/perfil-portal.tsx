'use client';

import { FormEvent, type Dispatch, type SetStateAction } from 'react';
import { Save, UserRound } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoTitulo } from '@/components/ui/cartao';
import { CanalPreferidoComunicacaoPaciente, type PortalPacienteApi } from '@/lib/portal-api';
import { type FormularioPerfilPaciente, classeCampo, formatarDataHora, rotuloStatus, type SecaoPortal } from './apoio-portal-paciente';

interface PerfilPortalProps {
  secao: SecaoPortal;
  salvarPerfil: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  formularioPerfil: FormularioPerfilPaciente;
  setFormularioPerfil: Dispatch<SetStateAction<FormularioPerfilPaciente>>;
  portal: PortalPacienteApi;
  salvandoPerfil: boolean;
}

/** Dados de contato e preferências de aviso. */
export function PerfilPortal({
  secao,
  salvarPerfil,
  formularioPerfil,
  setFormularioPerfil,
  portal,
  salvandoPerfil
}: PerfilPortalProps) {
  return (
    <Cartao id="perfil" className={secao === 'perfil' ? 'scroll-mt-4' : 'hidden'}>
      <CartaoCabecalho>
        <CartaoTitulo icone={<UserRound className="h-4 w-4" />}>Meu perfil</CartaoTitulo>
      </CartaoCabecalho>
      <form onSubmit={salvarPerfil} className="grid gap-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Nome
            <input
              className={classeCampo}
              value={formularioPerfil.nome}
              onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, nome: evento.target.value }))}
              maxLength={180}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Nascimento
            <input
              type="date"
              className={classeCampo}
              value={formularioPerfil.dataNascimento}
              onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, dataNascimento: evento.target.value }))}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            E-mail
            <input
              type="email"
              className={classeCampo}
              value={formularioPerfil.email}
              onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, email: evento.target.value }))}
              maxLength={180}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            WhatsApp
            <input
              className={classeCampo}
              value={formularioPerfil.whatsapp}
              onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, whatsapp: evento.target.value }))}
              maxLength={30}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="inline-flex items-center gap-2 rounded-md border border-linha bg-superficie px-3 py-2 text-sm font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primaria"
              checked={formularioPerfil.prefereEmail}
              onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, prefereEmail: evento.target.checked }))}
            />
            Receber e-mail
          </label>
          <label className="inline-flex items-center gap-2 rounded-md border border-linha bg-superficie px-3 py-2 text-sm font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primaria"
              checked={formularioPerfil.prefereWhatsapp}
              onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, prefereWhatsapp: evento.target.checked }))}
            />
            Receber WhatsApp
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_120px]">
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Canal preferido
            <select
              className={classeCampo}
              value={formularioPerfil.canalPreferido}
              onChange={(evento) =>
                setFormularioPerfil((atual) => ({
                  ...atual,
                  canalPreferido: evento.target.value as CanalPreferidoComunicacaoPaciente
                }))
              }
            >
              <option value="qualquer">Qualquer canal</option>
              <option value="email">E-mail</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Início
            <input
              type="time"
              className={classeCampo}
              value={formularioPerfil.horarioInicio}
              onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, horarioInicio: evento.target.value }))}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Fim
            <input
              type="time"
              className={classeCampo}
              value={formularioPerfil.horarioFim}
              onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, horarioFim: evento.target.value }))}
            />
          </label>
        </div>
        <label className="grid gap-1 text-xs font-medium text-texto-suave sm:max-w-xs">
          Fuso horário
          <input
            className={classeCampo}
            value={formularioPerfil.timezoneComunicacao}
            onChange={(evento) => setFormularioPerfil((atual) => ({ ...atual, timezoneComunicacao: evento.target.value }))}
            maxLength={80}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-3">
          <div className="text-xs text-texto-suave">
            Último registro de hábitos {formatarDataHora(portal.perfil.ultimoCheckinEm)} - status {rotuloStatus(portal.paciente.statusAdesao)}
          </div>
          <Botao type="submit" variante="primario" disabled={salvandoPerfil}>
            <Save className="h-4 w-4" />
            {salvandoPerfil ? 'Salvando' : 'Salvar perfil'}
          </Botao>
        </div>
      </form>
    </Cartao>
  );
}
