'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useProtecaoAlteracoesNaoSalvas } from '@/lib/usar-protecao-alteracoes-nao-salvas';
import { obterSessao } from '@/lib/auth-api';
import { useRequisicaoCancelavel } from '@/lib/hooks';
import {
  ConfiguracoesPortalClienteApi,
  PapelUsuarioClienteCriavelApi,
  PerfilEmpresaClienteApi,
  PlanoSaasIdApi,
  RespostaConvitesUsuarioClienteApi,
  RespostaHistoricoConvitesUsuarioClienteApi,
  RespostaUsuariosClienteApi,
  ResumoPortalClienteApi,
  atualizarConfiguracoesCliente,
  atualizarPapelUsuarioCliente,
  atualizarPerfilEmpresaCliente,
  criarUsuarioCliente,
  desativarUsuarioCliente,
  listarConvitesUsuariosCliente,
  listarHistoricoConvitesUsuariosCliente,
  listarUsuariosCliente,
  obterConfiguracoesCliente,
  obterPerfilEmpresaCliente,
  obterResumoPortalCliente,
  reenviarConviteUsuarioCliente,
  revogarConviteUsuarioCliente,
  solicitarAjusteAssinaturaCliente
} from '@/lib/cliente-api';
import {
  AreaPortalCliente,
  areaDoEndereco,
  assinaturaBloqueada,
  formatarQuantidade,
  formularioConfiguracoesInicial,
  formularioDiferente,
  formularioPerfilEmpresaInicial,
  formularioUsuarioInicial,
  obterProximoPlano
} from './portal-cliente-dominio';
import { mensagemErro, mensagemErroAcao } from '@/lib/erros-interface';

export function usePortalCliente() {
  const [areaAtiva, definirAreaAtiva] = useState<AreaPortalCliente>('ativacao');
  const [resumo, setResumo] = useState<ResumoPortalClienteApi | null>(null);
  const [usuarios, setUsuarios] = useState<RespostaUsuariosClienteApi | null>(null);
  const [convites, setConvites] = useState<RespostaConvitesUsuarioClienteApi | null>(null);
  const [historicoConvites, setHistoricoConvites] = useState<RespostaHistoricoConvitesUsuarioClienteApi | null>(null);
  const [configuracoes, setConfiguracoes] = useState<ConfiguracoesPortalClienteApi | null>(null);
  const [perfilEmpresa, setPerfilEmpresa] = useState<PerfilEmpresaClienteApi | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroUsuarios, setErroUsuarios] = useState<string | null>(null);
  const [erroConfiguracoes, setErroConfiguracoes] = useState<string | null>(null);
  const [erroPerfilEmpresa, setErroPerfilEmpresa] = useState<string | null>(null);
  const [sucessoUsuarios, setSucessoUsuarios] = useState<string | null>(null);
  const [confirmacaoUsuario, setConfirmacaoUsuario] = useState<
    { tipo: 'desativar' | 'revogar'; id: string; email: string } | null
  >(null);
  const [sucessoAssinatura, setSucessoAssinatura] = useState<string | null>(null);
  const [erroAssinatura, setErroAssinatura] = useState<string | null>(null);
  const [sucessoConfiguracoes, setSucessoConfiguracoes] = useState<string | null>(null);
  const [sucessoPerfilEmpresa, setSucessoPerfilEmpresa] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(true);
  const [carregandoConvites, setCarregandoConvites] = useState(true);
  const [carregandoHistoricoConvites, setCarregandoHistoricoConvites] = useState(true);
  const [carregandoConfiguracoes, setCarregandoConfiguracoes] = useState(true);
  const [carregandoPerfilEmpresa, setCarregandoPerfilEmpresa] = useState(true);
  const [salvandoUsuario, setSalvandoUsuario] = useState(false);
  const [enviandoAssinatura, setEnviandoAssinatura] = useState<'upgrade' | 'revisao_limite' | null>(null);
  const [salvandoConfiguracoes, setSalvandoConfiguracoes] = useState(false);
  const [salvandoPerfilEmpresa, setSalvandoPerfilEmpresa] = useState(false);
  const [desativandoUsuarioId, setDesativandoUsuarioId] = useState<string | null>(null);
  const [ajustandoUsuarioId, setAjustandoUsuarioId] = useState<string | null>(null);
  const [papeisUsuarios, setPapeisUsuarios] = useState<Record<string, PapelUsuarioClienteCriavelApi>>({});
  const [nomesProfissionais, setNomesProfissionais] = useState<Record<string, string>>({});
  const [acaoConviteUsuarioId, setAcaoConviteUsuarioId] = useState<string | null>(null);
  const [formularioUsuario, setFormularioUsuario] = useState(formularioUsuarioInicial);
  const [formularioConfiguracoes, setFormularioConfiguracoes] = useState(formularioConfiguracoesInicial);
  const [formularioPerfilEmpresa, setFormularioPerfilEmpresa] = useState(formularioPerfilEmpresaInicial);
  const [permissoes, setPermissoes] = useState<string[]>([]);
  const [permissoesCarregadas, setPermissoesCarregadas] = useState(false);

  const iniciarRequisicaoUsuarios = useRequisicaoCancelavel();
  const iniciarRequisicaoConvites = useRequisicaoCancelavel();
  const iniciarRequisicaoHistoricoConvites = useRequisicaoCancelavel();
  const iniciarRequisicaoConfiguracoes = useRequisicaoCancelavel();
  const iniciarRequisicaoPerfilEmpresa = useRequisicaoCancelavel();

  useEffect(() => {
    let ativo = true;

    void obterSessao()
      .then((sessao) => {
        if (!ativo) return;
        const permitidas = sessao?.permissoes ?? [];
        setPermissoes(permitidas);
        const area = areaDoEndereco(new URL(window.location.href).searchParams.get('area'), {
          grupos: permitidas.includes('grupos_substituicoes.administrar'),
          financeiro: permitidas.includes('agenda.financeiro.ler')
        });
        if (area) definirAreaAtiva(area);
      })
      .catch(() => {
        if (ativo) setPermissoes([]);
      })
      .finally(() => {
        if (ativo) setPermissoesCarregadas(true);
      });

    return () => {
      ativo = false;
    };
  }, []);

  /** A área fica no endereço: recarregar a página volta para ela. */
  function setAreaAtiva(area: AreaPortalCliente) {
    definirAreaAtiva(area);
    const url = new URL(window.location.href);
    url.searchParams.set('area', area);
    window.history.replaceState(window.history.state, '', url);
  }

  const possuiPermissao = (permissao: string) => permissoes.includes(permissao);
  const podeLerUsuarios = possuiPermissao('cliente.usuarios.ler');
  const podeConvidarUsuarios = possuiPermissao('cliente.usuarios.convidar');
  const podeDesativarUsuarios = possuiPermissao('cliente.usuarios.desativar');
  const podeAjustarUsuarios = possuiPermissao('cliente.usuarios.gerenciar');
  const podeGerenciarConvites = possuiPermissao('cliente.convites.gerenciar');
  const podeGerenciarConfiguracoes = possuiPermissao('cliente.configuracoes.gerenciar');
  const podeAdministrarGrupos = possuiPermissao('grupos_substituicoes.administrar');
  const podeLerFinanceiro = possuiPermissao('agenda.financeiro.ler');

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro(null);

    void obterResumoPortalCliente()
      .then((dados) => {
        if (ativo) setResumo(dados);
      })
      .catch((erroAtual) => {
        if (ativo) setErro(mensagemErro(erroAtual, 'Falha ao carregar conta.'));
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, []);

  const carregarUsuarios = useCallback(async () => {
    const { signal, ehAtual } = iniciarRequisicaoUsuarios();
    setCarregandoUsuarios(true);
    setErroUsuarios(null);

    try {
      const dados = await listarUsuariosCliente({ signal });
      if (ehAtual()) setUsuarios(dados);
    } catch (erroAtual) {
      if (signal.aborted || !ehAtual()) return;
      setErroUsuarios(mensagemErro(erroAtual, 'Falha ao carregar usuários da conta.'));
    } finally {
      if (ehAtual()) setCarregandoUsuarios(false);
    }
  }, [iniciarRequisicaoUsuarios]);

  const carregarConvites = useCallback(async () => {
    const { signal, ehAtual } = iniciarRequisicaoConvites();
    setCarregandoConvites(true);
    setErroUsuarios(null);

    try {
      const dados = await listarConvitesUsuariosCliente({ signal });
      if (ehAtual()) setConvites(dados);
    } catch (erroAtual) {
      if (signal.aborted || !ehAtual()) return;
      setErroUsuarios(mensagemErro(erroAtual, 'Falha ao carregar convites administrativos.'));
    } finally {
      if (ehAtual()) setCarregandoConvites(false);
    }
  }, [iniciarRequisicaoConvites]);

  const carregarHistoricoConvites = useCallback(async () => {
    const { signal, ehAtual } = iniciarRequisicaoHistoricoConvites();
    setCarregandoHistoricoConvites(true);
    setErroUsuarios(null);

    try {
      const dados = await listarHistoricoConvitesUsuariosCliente({ signal });
      if (ehAtual()) setHistoricoConvites(dados);
    } catch (erroAtual) {
      if (signal.aborted || !ehAtual()) return;
      setErroUsuarios(mensagemErro(erroAtual, 'Falha ao carregar histórico de convites.'));
    } finally {
      if (ehAtual()) setCarregandoHistoricoConvites(false);
    }
  }, [iniciarRequisicaoHistoricoConvites]);

  const carregarConfiguracoes = useCallback(async () => {
    const { signal, ehAtual } = iniciarRequisicaoConfiguracoes();
    setCarregandoConfiguracoes(true);
    setErroConfiguracoes(null);

    try {
      const dados = await obterConfiguracoesCliente({ signal });
      if (!ehAtual()) return;
      setConfiguracoes(dados);
      setFormularioConfiguracoes({
        nome: dados.nome,
        timezone: dados.timezone,
        idioma: dados.idioma,
        slaRespostaPacienteHoras: dados.slaRespostaPacienteHoras,
        canaisPadrao: dados.canaisPadrao,
        marca: dados.marca
      });
    } catch (erroAtual) {
      if (signal.aborted || !ehAtual()) return;
      setErroConfiguracoes(mensagemErro(erroAtual, 'Falha ao carregar configurações da conta.'));
    } finally {
      if (ehAtual()) setCarregandoConfiguracoes(false);
    }
  }, [iniciarRequisicaoConfiguracoes]);

  const carregarPerfilEmpresa = useCallback(async () => {
    const { signal, ehAtual } = iniciarRequisicaoPerfilEmpresa();
    setCarregandoPerfilEmpresa(true);
    setErroPerfilEmpresa(null);

    try {
      const dados = await obterPerfilEmpresaCliente({ signal });
      if (!ehAtual()) return;
      setPerfilEmpresa(dados);
      setFormularioPerfilEmpresa({
        tipoPessoa: dados.tipoPessoa,
        documento: dados.documento,
        nomeLegal: dados.nomeLegal,
        nomeFantasia: dados.nomeFantasia,
        inscricaoEstadual: dados.inscricaoEstadual,
        inscricaoMunicipal: dados.inscricaoMunicipal,
        responsavel: dados.responsavel,
        endereco: dados.endereco,
        contatos: dados.contatos,
        fiscal: dados.fiscal
      });
    } catch (erroAtual) {
      if (signal.aborted || !ehAtual()) return;
      setErroPerfilEmpresa(mensagemErro(erroAtual, 'Falha ao carregar perfil fiscal.'));
    } finally {
      if (ehAtual()) setCarregandoPerfilEmpresa(false);
    }
  }, [iniciarRequisicaoPerfilEmpresa]);

  async function convidarUsuario(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvandoUsuario(true);
    setErroUsuarios(null);
    setSucessoUsuarios(null);

    try {
      await criarUsuarioCliente({
        email: formularioUsuario.email.trim(),
        role: formularioUsuario.role,
        ...(formularioUsuario.role === 'Professional'
          ? {
              nomeProfissional: formularioUsuario.nomeProfissional.trim(),
              registroProfissional: formularioUsuario.registroProfissional.trim() || undefined,
              especialidade: formularioUsuario.especialidade.trim() || undefined
            }
          : {})
      });
      setFormularioUsuario(formularioUsuarioInicial);
      await carregarUsuarios();
      await carregarConvites();
      await carregarHistoricoConvites();
      setSucessoUsuarios('Convite enviado por email.');
    } catch (erroAtual) {
      setErroUsuarios(mensagemErroAcao(erroAtual, 'Falha ao convidar usuário.'));
    } finally {
      setSalvandoUsuario(false);
    }
  }

  async function desativarUsuario(id: string) {
    setDesativandoUsuarioId(id);
    setErroUsuarios(null);
    setSucessoUsuarios(null);

    try {
      await desativarUsuarioCliente(id);
      await carregarUsuarios();
      await carregarConvites();
      await carregarHistoricoConvites();
      setSucessoUsuarios('Usuário desativado.');
      setConfirmacaoUsuario(null);
    } catch (erroAtual) {
      setErroUsuarios(mensagemErroAcao(erroAtual, 'Falha ao desativar usuário.'));
    } finally {
      setDesativandoUsuarioId(null);
    }
  }

  async function ajustarPapelUsuario(id: string, papelAtual: string) {
    const role = papeisUsuarios[id] ?? papelAtual;
    if (role !== 'Professional' && role !== 'Collaborator') return;
    setAjustandoUsuarioId(id);
    setErroUsuarios(null);
    setSucessoUsuarios(null);

    try {
      await atualizarPapelUsuarioCliente(id, {
        role,
        ...(role === 'Professional' ? { nomeProfissional: nomesProfissionais[id]?.trim() || undefined } : {})
      });
      await carregarUsuarios();
      setSucessoUsuarios('Permissões do usuário atualizadas. O novo acesso vale no próximo login.');
    } catch (erroAtual) {
      setErroUsuarios(mensagemErroAcao(erroAtual, 'Falha ao atualizar permissões do usuário.'));
    } finally {
      setAjustandoUsuarioId(null);
    }
  }

  async function reenviarConvite(usuarioId: string, email: string) {
    setAcaoConviteUsuarioId(usuarioId);
    setErroUsuarios(null);
    setSucessoUsuarios(null);

    try {
      await reenviarConviteUsuarioCliente(usuarioId);
      await carregarConvites();
      await carregarHistoricoConvites();
      setSucessoUsuarios(`Convite reenviado para ${email}.`);
    } catch (erroAtual) {
      setErroUsuarios(mensagemErroAcao(erroAtual, 'Falha ao reenviar convite.'));
    } finally {
      setAcaoConviteUsuarioId(null);
    }
  }

  async function revogarConvite(usuarioId: string, email: string) {
    setAcaoConviteUsuarioId(usuarioId);
    setErroUsuarios(null);
    setSucessoUsuarios(null);

    try {
      await revogarConviteUsuarioCliente(usuarioId);
      await carregarUsuarios();
      await carregarConvites();
      await carregarHistoricoConvites();
      setSucessoUsuarios(`Convite revogado para ${email}.`);
      setConfirmacaoUsuario(null);
    } catch (erroAtual) {
      setErroUsuarios(mensagemErroAcao(erroAtual, 'Falha ao revogar convite.'));
    } finally {
      setAcaoConviteUsuarioId(null);
    }
  }

  async function confirmarAcaoUsuario() {
    if (!confirmacaoUsuario) return;
    if (confirmacaoUsuario.tipo === 'desativar') {
      await desativarUsuario(confirmacaoUsuario.id);
    } else {
      await revogarConvite(confirmacaoUsuario.id, confirmacaoUsuario.email);
    }
  }

  async function solicitarAjusteAssinatura(acao: 'upgrade' | 'revisao_limite', planoDesejado?: PlanoSaasIdApi) {
    setEnviandoAssinatura(acao);
    setErroAssinatura(null);
    setSucessoAssinatura(null);

    try {
      await solicitarAjusteAssinaturaCliente({
        acao,
        ...(planoDesejado ? { planoDesejado } : {}),
        observacao: 'Solicitação feita pelo portal do cliente.'
      });
      setSucessoAssinatura(acao === 'upgrade' ? 'Solicitação de upgrade enviada.' : 'Solicitação de revisão enviada.');
    } catch (erroAtual) {
      setErroAssinatura(mensagemErroAcao(erroAtual, 'Falha ao registrar solicitação de assinatura.'));
    } finally {
      setEnviandoAssinatura(null);
    }
  }

  async function salvarConfiguracoes(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvandoConfiguracoes(true);
    setErroConfiguracoes(null);
    setSucessoConfiguracoes(null);

    try {
      const atualizadas = await atualizarConfiguracoesCliente({
        ...formularioConfiguracoes,
        nome: formularioConfiguracoes.nome.trim(),
        timezone: formularioConfiguracoes.timezone.trim(),
        marca: {
          ...formularioConfiguracoes.marca,
          nomeExibido: formularioConfiguracoes.marca.nomeExibido.trim(),
          emailRemetente: formularioConfiguracoes.marca.emailRemetente.trim(),
          corPrimaria: formularioConfiguracoes.marca.corPrimaria.trim()
        }
      });
      setConfiguracoes(atualizadas);
      setFormularioConfiguracoes({
        nome: atualizadas.nome,
        timezone: atualizadas.timezone,
        idioma: atualizadas.idioma,
        slaRespostaPacienteHoras: atualizadas.slaRespostaPacienteHoras,
        canaisPadrao: atualizadas.canaisPadrao,
        marca: atualizadas.marca
      });
      setSucessoConfiguracoes('Configurações salvas.');
    } catch (erroAtual) {
      setErroConfiguracoes(mensagemErroAcao(erroAtual, 'Falha ao salvar configurações.'));
    } finally {
      setSalvandoConfiguracoes(false);
    }
  }

  async function salvarPerfilEmpresa(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvandoPerfilEmpresa(true);
    setErroPerfilEmpresa(null);
    setSucessoPerfilEmpresa(null);

    try {
      const atualizado = await atualizarPerfilEmpresaCliente({
        ...formularioPerfilEmpresa,
        documento: formularioPerfilEmpresa.documento.trim(),
        nomeLegal: formularioPerfilEmpresa.nomeLegal.trim(),
        nomeFantasia: formularioPerfilEmpresa.nomeFantasia.trim(),
        inscricaoEstadual: formularioPerfilEmpresa.inscricaoEstadual.trim(),
        inscricaoMunicipal: formularioPerfilEmpresa.inscricaoMunicipal.trim(),
        responsavel: {
          nome: formularioPerfilEmpresa.responsavel.nome.trim(),
          email: formularioPerfilEmpresa.responsavel.email.trim(),
          telefone: formularioPerfilEmpresa.responsavel.telefone.trim(),
          cargo: formularioPerfilEmpresa.responsavel.cargo.trim()
        },
        endereco: {
          cep: formularioPerfilEmpresa.endereco.cep.trim(),
          logradouro: formularioPerfilEmpresa.endereco.logradouro.trim(),
          numero: formularioPerfilEmpresa.endereco.numero.trim(),
          complemento: formularioPerfilEmpresa.endereco.complemento.trim(),
          bairro: formularioPerfilEmpresa.endereco.bairro.trim(),
          cidade: formularioPerfilEmpresa.endereco.cidade.trim(),
          uf: formularioPerfilEmpresa.endereco.uf.trim().toUpperCase(),
          pais: formularioPerfilEmpresa.endereco.pais.trim().toUpperCase() || 'BR'
        },
        contatos: {
          emailFinanceiro: formularioPerfilEmpresa.contatos.emailFinanceiro.trim(),
          telefoneFinanceiro: formularioPerfilEmpresa.contatos.telefoneFinanceiro.trim(),
          whatsappAtendimento: formularioPerfilEmpresa.contatos.whatsappAtendimento.trim(),
          emailAtendimento: formularioPerfilEmpresa.contatos.emailAtendimento.trim()
        },
        fiscal: {
          prepararRecibos: formularioPerfilEmpresa.fiscal.prepararRecibos,
          observacoes: formularioPerfilEmpresa.fiscal.observacoes.trim()
        }
      });
      setPerfilEmpresa(atualizado);
      setFormularioPerfilEmpresa({
        tipoPessoa: atualizado.tipoPessoa,
        documento: atualizado.documento,
        nomeLegal: atualizado.nomeLegal,
        nomeFantasia: atualizado.nomeFantasia,
        inscricaoEstadual: atualizado.inscricaoEstadual,
        inscricaoMunicipal: atualizado.inscricaoMunicipal,
        responsavel: atualizado.responsavel,
        endereco: atualizado.endereco,
        contatos: atualizado.contatos,
        fiscal: atualizado.fiscal
      });
      setSucessoPerfilEmpresa('Perfil fiscal salvo.');
    } catch (erroAtual) {
      setErroPerfilEmpresa(mensagemErroAcao(erroAtual, 'Falha ao salvar perfil fiscal.'));
    } finally {
      setSalvandoPerfilEmpresa(false);
    }
  }

  useEffect(() => {
    if (!permissoesCarregadas) return;

    if (podeLerUsuarios) void carregarUsuarios();
    else setCarregandoUsuarios(false);

    if (podeGerenciarConvites) {
      void carregarConvites();
      void carregarHistoricoConvites();
    } else {
      setCarregandoConvites(false);
      setCarregandoHistoricoConvites(false);
    }

    if (podeGerenciarConfiguracoes) {
      void carregarConfiguracoes();
      void carregarPerfilEmpresa();
    } else {
      setCarregandoConfiguracoes(false);
      setCarregandoPerfilEmpresa(false);
    }
  }, [
    permissoesCarregadas,
    podeLerUsuarios,
    podeGerenciarConvites,
    podeGerenciarConfiguracoes,
    carregarUsuarios,
    carregarConvites,
    carregarHistoricoConvites,
    carregarConfiguracoes,
    carregarPerfilEmpresa
  ]);

  const indicadores = useMemo(
    () => [
      {
        rotulo: 'Unidade ativa',
        valor: resumo?.conta.nome ?? 'Carregando conta',
        detalhe: resumo ? 'Dados principais da clínica' : 'Atualizando dados da conta'
      },
      {
        rotulo: 'Plano atual',
        valor: resumo?.assinatura.plano ?? 'Carregando plano',
        detalhe: resumo ? `Situação ${resumo.assinatura.status}` : 'Validando assinatura'
      },
      {
        rotulo: 'Usuários ativos',
        valor: resumo
          ? formatarQuantidade(resumo.usuarios.totalAtivos, 'usuário ativo', 'usuários ativos')
          : 'Carregando usuários',
        detalhe: resumo
          ? `${formatarQuantidade(resumo.usuarios.clientes, 'cliente', 'clientes')} na conta`
          : 'Separando perfis'
      }
    ],
    [resumo]
  );
  const podeVerGestaoUsuarios = podeLerUsuarios || podeConvidarUsuarios || podeGerenciarConvites;
  const alertasAssinatura = resumo?.assinatura.alertas ?? [];
  const planoRecomendado = resumo ? obterProximoPlano(resumo.assinatura.planoId) : null;
  const bloqueioAssinatura = assinaturaBloqueada(resumo?.assinatura.status);
  const etapasAtivacao = [
    {
      rotulo: 'Dados da clínica',
      concluida: Boolean(resumo?.conta.nome),
      descricao: 'Confirme o nome e as preferências básicas da conta.',
      acao: 'Completar dados da clínica',
      area: 'preferencias' as const
    },
    {
      rotulo: 'Equipe com acesso',
      concluida: Boolean(usuarios?.itens.some((usuario) => usuario.role === 'Professional' && usuario.ativo)),
      descricao: 'Convide os profissionais que vão conduzir os atendimentos.',
      acao: 'Gerenciar equipe',
      area: 'equipe' as const
    },
    {
      rotulo: 'Comunicações definidas',
      concluida: Boolean(configuracoes && Object.values(configuracoes.canaisPadrao).some(Boolean)),
      descricao: 'Escolha os canais disponíveis para contato com os pacientes.',
      acao: 'Configurar comunicações',
      area: 'preferencias' as const
    },
    {
      rotulo: 'Dados fiscais',
      concluida: Boolean(perfilEmpresa?.nomeLegal),
      descricao: 'Preencha os dados fiscais usados pela conta.',
      acao: 'Completar dados fiscais',
      area: 'fiscal' as const
    }
  ];
  const etapasConcluidas = etapasAtivacao.filter((etapa) => etapa.concluida).length;

  // A troca de área mantém os dois formulários em memória; sair da página, não.
  useProtecaoAlteracoesNaoSalvas(
    formularioDiferente(formularioPerfilEmpresa, perfilEmpresa) || formularioDiferente(formularioConfiguracoes, configuracoes)
  );

  return {
    areaAtiva,
    setAreaAtiva,
    resumo,
    usuarios,
    convites,
    historicoConvites,
    configuracoes,
    perfilEmpresa,
    erro,
    erroUsuarios,
    erroConfiguracoes,
    erroPerfilEmpresa,
    sucessoUsuarios,
    sucessoAssinatura,
    erroAssinatura,
    sucessoConfiguracoes,
    sucessoPerfilEmpresa,
    carregando,
    carregandoUsuarios,
    carregandoConvites,
    carregandoHistoricoConvites,
    carregandoConfiguracoes,
    carregandoPerfilEmpresa,
    salvandoUsuario,
    enviandoAssinatura,
    salvandoConfiguracoes,
    salvandoPerfilEmpresa,
    desativandoUsuarioId,
    ajustandoUsuarioId,
    papeisUsuarios,
    setPapeisUsuarios,
    nomesProfissionais,
    setNomesProfissionais,
    acaoConviteUsuarioId,
    formularioUsuario,
    setFormularioUsuario,
    formularioConfiguracoes,
    setFormularioConfiguracoes,
    formularioPerfilEmpresa,
    setFormularioPerfilEmpresa,
    confirmacaoUsuario,
    setConfirmacaoUsuario,
    podeLerUsuarios,
    podeConvidarUsuarios,
    podeDesativarUsuarios,
    podeAjustarUsuarios,
    podeGerenciarConvites,
    podeGerenciarConfiguracoes,
    podeAdministrarGrupos,
    podeLerFinanceiro,
    podeVerGestaoUsuarios,
    indicadores,
    alertasAssinatura,
    planoRecomendado,
    bloqueioAssinatura,
    etapasAtivacao,
    etapasConcluidas,
    carregarUsuarios,
    carregarConfiguracoes,
    carregarPerfilEmpresa,
    convidarUsuario,
    ajustarPapelUsuario,
    reenviarConvite,
    confirmarAcaoUsuario,
    solicitarAjusteAssinatura,
    salvarConfiguracoes,
    salvarPerfilEmpresa
  };
}

export type PortalClienteController = ReturnType<typeof usePortalCliente>;
