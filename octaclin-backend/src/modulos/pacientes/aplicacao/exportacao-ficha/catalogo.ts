/**
 * CV-03, decisão 3 (2026-12-24): o que sai na exportação completa da ficha.
 *
 * Lista fechada, coluna por coluna. Tabela nova com `paciente_id`, ou coluna nova em tabela já listada, reprova em
 * `catalogo.spec.ts` até alguém decidir se ela sai. Assim, nada fica esquecido e nenhum segredo sai por engano.
 */
export interface TabelaExportada {
  tabela: string;
  titulo: string;
  /** Vão para o PDF e para o arquivo de dados. */
  pdf: string;
  /** Vão só para o arquivo de dados: ids de ligação, controles e cálculos longos. */
  dados?: string;
  /** Não saem: segredo, hash, controle interno ou dado de outra pessoa. */
  fora?: string;
  /** Das que não saem, as que a coleta lê para conferir a linha ou decidir o que sai do conteúdo. */
  apoio?: string;
  /** Coluna que aponta a linha-mãe. Padrão: `paciente_id`. */
  ligacao?: string;
  ordem?: string;
  /** Administrador, ou profissional com a autorização da tela (`autorizarRestricaoClinica`). Sem ela, a cópia avisa que não levou. */
  exigeAutorizacaoRestricoes?: true;
  filhas?: Record<string, TabelaExportada>;
}

export const colunasDe = (lista?: string): string[] => (lista ? lista.split(' ') : []);

/**
 * Colunas cifradas que guardam estrutura, e não texto livre. A que não está aqui sai exatamente como foi escrita, mesmo
 * que o texto pareça JSON (R4-759-02). As das restrições têm codec próprio.
 * - `estrutura`: montada pelo sistema; perde os controles de formato (`_*` e `schemaVersao`).
 * - `valores`: montada com o que a pessoa preencheu; nenhuma chave some. Contato antigo é texto e sai como texto.
 * - `envelope`: `{ escopo, dados }` do piloto de comunidade; sai só `dados`, que é texto livre.
 * - `analise`: registro protegido; sai só o conteúdo da análise, depois da mesma conferência de vínculo que a tela faz.
 * - `mensagem`: sem as marcas internas; aviso de consulta sai sem o link da sala (`projetarMensagem`).
 */
export type Formato = 'estrutura' | 'valores' | 'envelope' | 'analise' | 'mensagem';
export const FORMATOS: Record<string, Formato> = {
  'pacientes.contato_criptografado': 'valores',
  'pacientes_perfis.identificacao_criptografada': 'estrutura',
  'pacientes_perfis.contato_criptografado': 'estrutura',
  'pacientes_perfis.operacao_criptografada': 'estrutura',
  'pacientes_perfis.fiscal_criptografado': 'estrutura',
  'avaliacoes_antropometricas.medidas_criptografadas': 'estrutura',
  'avaliacoes_antropometricas.resultado_criptografado': 'estrutura',
  'marcadores_exames_laboratoriais.resultado_criptografado': 'estrutura',
  'documentos_emitidos.cabecalho_criptografado': 'estrutura',
  'plano_alimentar_versoes.calculo_snapshot_criptografado': 'estrutura',
  'plano_alimentar_versoes.totais_snapshot_criptografado': 'estrutura',
  'plano_alimentar_versoes.alimentos_personalizados_snapshot_criptografado': 'estrutura',
  'plano_alimentar_versoes.medidas_caseiras_snapshot_criptografado': 'estrutura',
  'plano_alimentar_itens.composicao_snapshot_criptografada': 'estrutura',
  'plano_alimentar_substituicoes.composicao_snapshot_criptografada': 'estrutura',
  'registros_analises_factuais.conteudo_criptografado': 'analise',
  'referencias_gestacao.contexto_criptografado': 'estrutura',
  'logs_diario_rapido.valor_criptografado': 'valores',
  'agenda_solicitacoes.contato_criptografado': 'valores',
  'mensagens_notificacao.conteudo_criptografado': 'mensagem',
  'compartilhamentos_receita_nutricional.snapshot_criptografado': 'estrutura',
  'acompanhantes.contato_criptografado': 'valores',
  'posts_comunidade.conteudo_criptografado': 'envelope',
  'comentarios_comunidade.conteudo_criptografado': 'envelope'
};

export const SECOES: Record<string, TabelaExportada> = {
  cadastro: {
    tabela: 'pacientes', titulo: 'Cadastro', ligacao: 'id',
    pdf: 'nome_criptografado contato_criptografado data_nascimento referencia_externa profissional_responsavel_id criado_em arquivado_em',
    dados: 'id status_ciclo_vida deletion_requested_at retention_reason retention_until legal_basis atualizado_em',
    fora: 'usuario_id busca_hashes perfil_filtros_hashes status_adesao score_risco ultimo_checkin_em deleted_at anexos_conferidos_em'
  },
  perfil: {
    tabela: 'pacientes_perfis', titulo: 'Dados complementares', ordem: 'paciente_id',
    pdf: 'identificacao_criptografada contato_criptografado operacao_criptografada fiscal_criptografado',
    dados: 'criado_em atualizado_em', fora: 'paciente_id'
  },
  evolucoes: {
    tabela: 'evolucoes_clinicas', titulo: 'Evoluções clínicas',
    pdf: 'criado_em titulo titulo_criptografado autor_usuario_id conteudo_criptografado',
    dados: 'id tipo visibilidade consulta_id atualizado_em', fora: 'paciente_id'
  },
  avaliacoes: {
    tabela: 'avaliacoes_antropometricas', titulo: 'Avaliações antropométricas', ordem: 'avaliada_em, id',
    pdf: 'avaliada_em autor_usuario_id protocolo sexo idade_anos medidas_criptografadas resultado_criptografado formula_aplicada observacoes_criptografadas excluida_em',
    dados: 'id gestacao_id gestacao_referencia_numero metricas_compartilhadas_portal consulta_id criado_em atualizado_em',
    fora: 'paciente_id chave_criacao'
  },
  exames: {
    tabela: 'coletas_exames_laboratoriais', titulo: 'Exames laboratoriais',
    pdf: 'coletada_em recebida_em laboratorio_criptografado autor_usuario_id observacoes_criptografadas excluida_em',
    dados: 'id consulta_id criado_em', fora: 'paciente_id',
    filhas: {
      resultados: {
        tabela: 'marcadores_exames_laboratoriais', titulo: 'Resultados', ligacao: 'coleta_id', ordem: 'ordem_exibicao, criado_em, id',
        pdf: 'resultado_criptografado excluido_em', dados: 'id catalogo_marcador_id ordem_exibicao criado_em', fora: 'coleta_id'
      }
    }
  },
  documentos: {
    tabela: 'documentos_emitidos', titulo: 'Documentos emitidos', ordem: 'emitido_em, id',
    pdf: 'emitido_em titulo tipo autor_usuario_id cabecalho_criptografado corpo_criptografado cancelado_em motivo_cancelamento motivo_cancelamento_criptografado enviado_em',
    dados: 'id profissional_id consulta_id criado_em', fora: 'paciente_id chave_emissao'
  },
  condutas: {
    tabela: 'condutas_terapeuticas', titulo: 'Condutas terapêuticas',
    pdf: 'criado_em tipo profissional_id arquivada_em', dados: 'id atualizado_em', fora: 'paciente_id',
    filhas: {
      versoes: {
        tabela: 'condutas_terapeuticas_versoes', titulo: 'Versões', ligacao: 'conduta_terapeutica_id', ordem: 'numero',
        pdf: 'numero titulo_criptografado conteudo_criptografado validade_inicio validade_fim criado_por_usuario_id publicada_em descartada_em',
        dados: 'id revisada_em revisada_por_usuario_id consulta_id criado_em atualizado_em', fora: 'conduta_terapeutica_id'
      }
    }
  },
  planos: {
    tabela: 'planos_alimentares', titulo: 'Planos alimentares',
    pdf: 'titulo_criptografado criado_em profissional_id arquivado_em',
    dados: 'id criado_por_usuario_id versao_publicada_atual_id ativo_para_paciente atualizado_em',
    fora: 'paciente_id ativacao_definida ativacao_revisao',
    filhas: {
      versoes: {
        tabela: 'plano_alimentar_versoes', titulo: 'Versões', ligacao: 'plano_id', ordem: 'numero',
        pdf: 'numero criado_por_usuario_id objetivos_criptografados observacoes_criptografadas publicada_em descartada_em',
        dados: 'id avaliacao_antropometrica_id formula_codigo formula_versao motor_calculo_versao calculo_snapshot_criptografado totais_snapshot_criptografado '
          + 'alimentos_personalizados_snapshot_criptografado medidas_caseiras_snapshot_criptografado revisada_em revisada_por_usuario_id criado_em atualizado_em',
        fora: 'plano_id apresentacao_snapshot_criptografado apresentacao_revisao rascunho_revisao edicao_protegida edicao_snapshot_criptografado '
          + 'edicao_materializada_revisao identidades_refeicoes_criptografadas hash_conteudo',
        filhas: {
          refeicoes: {
            tabela: 'plano_alimentar_refeicoes', titulo: 'Refeições', ligacao: 'versao_id', ordem: 'ordem',
            pdf: 'nome_criptografado horario_local orientacoes_criptografadas', dados: 'id ordem', fora: 'versao_id criado_em atualizado_em',
            filhas: {
              itens: {
                tabela: 'plano_alimentar_itens', titulo: 'Itens', ligacao: 'refeicao_id', ordem: 'ordem',
                pdf: 'descricao_criptografada quantidade unidade', dados: 'id ordem porcao_gramas composicao_snapshot_criptografada motor_calculo_versao',
                fora: 'refeicao_id alimento_composicao_id substituicoes_visiveis_inicialmente criado_em atualizado_em',
                filhas: {
                  substituicoes: {
                    tabela: 'plano_alimentar_substituicoes', titulo: 'Substituições', ligacao: 'item_id', ordem: 'ordem',
                    pdf: 'descricao_criptografada quantidade unidade', dados: 'id ordem porcao_gramas composicao_snapshot_criptografada motor_calculo_versao liberada_para_paciente preferida',
                    fora: 'item_id alimento_composicao_id criado_em atualizado_em'
                  }
                }
              }
            }
          },
          escolhas: {
            tabela: 'plano_alimentar_escolhas_paciente', titulo: 'Escolhas do paciente', ligacao: 'versao_id',
            pdf: '', dados: 'id item_id substituicao_id escolhido_por_usuario_id criado_em', fora: 'versao_id'
          }
        }
      }
    }
  },
  analises: {
    tabela: 'registros_analises_factuais', titulo: 'Análises registradas',
    pdf: 'criado_em profissional_id conteudo_criptografado', dados: 'id usuario_id', fora: 'paciente_id chave_idempotencia', apoio: 'tenant_id paciente_id chave_idempotencia'
  },
  restricoes: {
    tabela: 'restricoes_pacientes', exigeAutorizacaoRestricoes: true, titulo: 'Restrições alimentares',
    pdf: 'criado_em origem estado confirmacao confirmado_por_usuario_id confirmado_em conteudo_criptografado',
    dados: 'id revisao autor_usuario_id atualizado_em', fora: 'paciente_id chave_criacao'
  },
  revisoesRestricoes: {
    tabela: 'restricoes_pacientes_revisoes', exigeAutorizacaoRestricoes: true, titulo: 'Histórico das restrições', ordem: 'restricao_id, numero',
    pdf: 'criado_em evento autor_usuario_id motivo_inativacao conteudo_criptografado justificativa_criptografada',
    dados: 'id restricao_id numero confirmacao_dois_passos', fora: 'paciente_id'
  },
  avaliacoesRestricoes: {
    tabela: 'avaliacoes_restricoes_pacientes', exigeAutorizacaoRestricoes: true, titulo: 'Avaliação das restrições',
    pdf: 'situacao confirmado_por_usuario_id confirmado_em vence_em', dados: 'id revisao criado_em atualizado_em', fora: 'paciente_id'
  },
  revisoesAvaliacoesRestricoes: {
    tabela: 'avaliacoes_restricoes_revisoes', exigeAutorizacaoRestricoes: true, titulo: 'Histórico da avaliação das restrições', ordem: 'avaliacao_id, numero',
    pdf: 'criado_em situacao autor_usuario_id vence_em', dados: 'id avaliacao_id numero', fora: 'paciente_id'
  },
  solicitacoesRestricoes: {
    tabela: 'solicitacoes_restricoes_pacientes', exigeAutorizacaoRestricoes: true, titulo: 'Pedidos do paciente sobre restrições',
    pdf: 'criado_em tipo estado conteudo_criptografado explicacao_paciente_criptografada justificativa_interna_criptografada desfecho_criptografado decidido_por_usuario_id decidido_em',
    dados: 'id restricao_id autor_usuario_id revisao atualizado_em', fora: 'paciente_id chave_criacao'
  },
  reconfirmacoes: {
    tabela: 'reconfirmacoes_restricoes', exigeAutorizacaoRestricoes: true, titulo: 'Reconfirmações das restrições', ordem: 'atestado_em, id',
    pdf: 'atestado_em atestado_por_usuario_id meio resultado_criptografado vence_em',
    dados: 'id avaliacao_id revisao_avaliacao restricao_id revisao_restricao criado_em', fora: 'paciente_id chave_idempotencia'
  },
  gestacoes: {
    tabela: 'gestacoes_pacientes', titulo: 'Gestações',
    pdf: 'criado_em status autor_usuario_id', dados: 'id versao compartilhada compartilhada_em atualizado_em',
    fora: 'paciente_id chave_criacao criacao_criptografada geracao_compartilhamento compartilhada_por_usuario_id'
  },
  referenciasGestacao: {
    tabela: 'referencias_gestacao', titulo: 'Referências das gestações', ordem: 'gestacao_id, numero',
    pdf: 'criado_em autor_usuario_id contexto_criptografado', dados: 'id gestacao_id numero', fora: 'paciente_id'
  },
  questionarios: {
    tabela: 'envios_questionario', titulo: 'Questionários', ordem: 'enviado_em nulls last, id',
    pdf: 'questionario_id status enviado_em respondido_em revisado_em revisado_por_usuario_id',
    dados: 'id agendamento_id expira_em snapshot_estrutura respostas_rascunho rascunho_atualizado_em', fora: 'paciente_id rascunho_versao'
  },
  respostas: {
    tabela: 'respostas_checkin', titulo: 'Respostas dos questionários',
    pdf: 'finalizado_em score_final', dados: 'id envio_questionario_id criado_em', fora: 'paciente_id',
    filhas: {
      valores: {
        tabela: 'resposta_valores', titulo: 'Respostas', ligacao: 'resposta_checkin_id', ordem: 'id',
        pdf: 'pergunta_id valor', dados: 'id score_ponderado', fora: 'resposta_checkin_id'
      }
    }
  },
  diario: {
    tabela: 'logs_diario_rapido', titulo: 'Diário do paciente', ordem: 'registrado_em, id',
    pdf: 'registrado_em tipo valor valor_criptografado revisado_em revisado_por_usuario_id', dados: 'id', fora: 'paciente_id'
  },
  evolucoesFotograficas: {
    tabela: 'evolucoes_fotograficas', titulo: 'Evolução fotográfica', ordem: 'capturada_em, id',
    pdf: 'capturada_em autor_usuario_id protocolo_criptografado observacoes_criptografadas excluida_em',
    dados: 'id consentimento_id criado_em', fora: 'paciente_id',
    filhas: {
      arquivos: {
        tabela: 'evolucoes_fotograficas_arquivos', titulo: 'Arquivos', ligacao: 'evolucao_fotografica_id',
        pdf: '', dados: 'id arquivo_midia_id criado_em', fora: 'evolucao_fotografica_id'
      }
    }
  },
  consultas: {
    tabela: 'agenda_consultas', titulo: 'Consultas', ordem: 'inicio_em, id',
    pdf: 'inicio_em fim_em titulo status modalidade local profissional_id observacoes motivo_cancelamento_criptografado valor_centavos forma_pagamento status_pagamento pago_em',
    dados: 'id timezone pacote_id recorrencia_id criado_em atualizado_em',
    fora: 'paciente_id link_teleconsulta referencia_externa google_calendar_id google_event_id google_event_html_link google_resumo google_resumo_seq google_escrita_seq google_escritas_respondidas google_destinos google_destinos_seq google_vinculo_registrado google_visto_ativo '
      + 'notificacoes followup_politica_id followup_versao payload'
  },
  recorrencias: {
    tabela: 'agenda_recorrencias', titulo: 'Séries de consultas', ordem: 'inicio_primeira_ocorrencia, id',
    pdf: '', dados: 'id profissional_id frequencia inicio_primeira_ocorrencia duracao_minutos criterio_termino total_ocorrencias termina_em criado_em atualizado_em', fora: 'paciente_id'
  },
  solicitacoesAgenda: {
    tabela: 'agenda_solicitacoes', titulo: 'Pedidos de horário',
    pdf: 'criado_em inicio_em status nome_criptografado contato_criptografado observacao_criptografada decidida_em',
    dados: 'id profissional_id fim_em expira_em decidida_por_usuario_id consulta_id atualizado_em', fora: 'paciente_id'
  },
  pacotes: {
    tabela: 'pacotes_sessao', titulo: 'Pacotes de sessões',
    pdf: 'titulo criado_em profissional_id sessoes_contratadas valor_total_centavos forma_pagamento status_pagamento pago_em validade_em cancelado_em',
    dados: 'id atualizado_em', fora: 'paciente_id'
  },
  conversas: {
    tabela: 'conversas_portal_paciente', titulo: 'Conversas no portal',
    pdf: 'criado_em status', dados: 'id profissional_responsavel_id ultima_mensagem_em prazo_resposta_em atualizado_em', fora: 'paciente_id',
    filhas: {
      mensagens: {
        tabela: 'mensagens_portal_paciente', titulo: 'Mensagens', ligacao: 'conversa_id',
        pdf: 'criado_em autor_usuario_id conteudo_criptografado', dados: 'id autor_tipo', fora: 'conversa_id'
      }
    }
  },
  mensagens: {
    tabela: 'mensagens_notificacao', titulo: 'Mensagens enviadas pela clínica',
    pdf: 'criado_em categoria status enviado_em conteudo_criptografado', dados: 'id status_entrega_whatsapp status_entrega_atualizado_em',
    fora: 'paciente_id canal_id template_id payload erro chave_idempotencia aviso_consulta_id chave_aviso_logico reenvio_explicito tentativa_externa_em',
    apoio: 'payload'
  },
  materiais: {
    tabela: 'envios_material_paciente', titulo: 'Materiais enviados',
    pdf: 'material_id enviado_em visualizado_em observacao_criptografada', dados: 'id status enviado_por_usuario_id criado_em atualizado_em',
    fora: 'paciente_id proximo_lembrete_em'
  },
  receitas: {
    tabela: 'compartilhamentos_receita_nutricional', titulo: 'Receitas compartilhadas',
    pdf: 'enviado_em status snapshot_criptografado', dados: 'id receita_id versao_origem enviado_por_usuario_id agendado_para visualizado_em retirado_em criado_em atualizado_em',
    fora: 'paciente_id idempotencia'
  },
  consentimentosFotos: {
    tabela: 'consentimentos_evolucao_fotografica', titulo: 'Consentimento para fotos', ordem: 'consentido_em, id',
    pdf: 'consentido_em versao retencao_ate registrado_por_usuario_id evidencia_criptografada revogado_em', dados: 'id criado_em', fora: 'paciente_id'
  },
  consentimentosGestacao: {
    tabela: 'consentimentos_gestacao', titulo: 'Consentimento para dados da gestação', ordem: 'aceito_em, id',
    pdf: 'aceito_em termo_versao revogado_em', dados: 'id gestacao_id versao', fora: 'paciente_id usuario_id geracao'
  },
  preferenciasReceitas: {
    tabela: 'preferencias_compartilhamento_receita', titulo: 'Preferências de envio de receitas', ordem: 'paciente_id',
    pdf: '', dados: 'email_ativo email_consentido_em email_revogado_em whatsapp_ativo whatsapp_consentido_em whatsapp_revogado_em push_ativo push_consentido_em push_revogado_em criado_em atualizado_em',
    fora: 'paciente_id'
  },
  acompanhantes: {
    tabela: 'acompanhantes', titulo: 'Acompanhantes',
    pdf: 'nome_criptografado contato_criptografado ativo criado_em', dados: 'id', fora: 'paciente_id pin_hash'
  },
  publicacoes: {
    tabela: 'posts_comunidade', titulo: 'Publicações na comunidade',
    pdf: 'criado_em conteudo conteudo_criptografado retirado_em', dados: 'id status',
    fora: 'circulo_id paciente_id modelo_versao versao_piloto geracao_membro autor_usuario_id eliminar_em'
  },
  comentarios: {
    tabela: 'comentarios_comunidade', titulo: 'Comentários na comunidade',
    pdf: 'criado_em conteudo_criptografado retirado_em', dados: 'id estado',
    fora: 'circulo_id post_id paciente_id autor_usuario_id geracao_membro versao eliminar_em'
  },
  anexos: {
    tabela: 'arquivos_midia', titulo: 'Anexos',
    pdf: 'criado_em categoria nome_original_criptografado status', dados: 'id tipo mime_type tamanho_bytes hash_conteudo confirmado_em excluido_em',
    fora: 'paciente_id bucket chave_objeto metadados'
  }
};

/** Tabelas com `paciente_id` que não entram, cada uma com o motivo. */
export const TABELAS_FORA: Record<string, string> = {
  acompanhamento_tarefas: 'lembrete interno da equipe, sem guarda própria (D3)',
  prioridades_acompanhamento_paciente: 'pontuação calculada para organizar a fila da equipe (D3)',
  prioridades_acompanhamento_historico: 'histórico da mesma pontuação (D3)',
  ai_sentiment_analysis: 'estimativa automática, sem valor clínico (D3)',
  food_recognition_cache: 'estimativa automática a partir de foto (D3)',
  agendamentos_questionario: 'configuração de envio; os envios e as respostas saem',
  execucoes_regra: 'registro técnico de automação',
  sincronizacoes_mobile: 'registro técnico do aplicativo',
  notificacoes: 'aviso interno do sino da equipe (D4)',
  subscriptions_push_paciente: 'endereço técnico do aparelho; permitiria enviar avisos a ele',
  convites_paciente_acesso: 'convite de acesso, com segredo de entrada (D8)',
  consentimentos_conquistas: 'controle do piloto de conquistas (D5)',
  paciente_badges: 'controle do piloto de conquistas (D5)',
  participacoes_desafio: 'controle do piloto de desafios (D5)',
  membros_circulo: 'controle do piloto de comunidade (D5)',
  vinculos_representacao_paciente: 'controle de quem acessa o portal; identifica outra pessoa',
  eventos_timeline: 'tabela da fundação que nenhum código usa',
  anotacoes_voz: 'tabela da fundação que nenhum código usa',
  metricas_temporais: 'tabela da fundação que nenhum código usa',
  comandos_ia318: 'controle técnico de repetição do rascunho por IA',
  proveniencias_ia318: 'registro técnico de como o rascunho por IA foi gerado; a evolução confirmada sai',
  curtidas_comunidade: 'reação a publicação de outra pessoa (D7)',
  denuncias_comunidade: 'moderação; envolve outra pessoa (D7)'
};
