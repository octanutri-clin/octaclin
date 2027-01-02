// Gerado por scripts/gerar-guias.mjs a partir de docs/product. Não edite à mão.
export type BlocoGuia =
  | { tipo: 'titulo' | 'secao' | 'texto'; texto: string }
  | { tipo: 'imagem'; texto: string; arquivo: string; largura: number; altura: number }
  | { tipo: 'lista' | 'passos'; itens: string[] };

export const GUIA_CLINICA: BlocoGuia[] = [
  {
    "tipo": "titulo",
    "texto": "Guia rápido da clínica"
  },
  {
    "tipo": "texto",
    "texto": "O caminho de um atendimento no OctaClin, do cadastro ao retorno. As imagens usam dados fictícios. O menu de cada pessoa mostra só o que a função dela permite, então algum item daqui pode não aparecer para você."
  },
  {
    "tipo": "secao",
    "texto": "1. Comece por \"Hoje\""
  },
  {
    "tipo": "imagem",
    "texto": "Tela Hoje com a fila de prioridade e os próximos atendimentos",
    "arquivo": "clinica-hoje.png",
    "largura": 1180,
    "altura": 780
  },
  {
    "tipo": "texto",
    "texto": "\"Hoje\" reúne o que pede atenção: alertas, próximos atendimentos e pacientes sem retorno. Depois da consulta, toque em **Concluída** ou **Falta**. Isso atualiza a agenda e o acompanhamento."
  },
  {
    "tipo": "texto",
    "texto": "Na primeira vez, o guia de configuração mostra os passos iniciais. Dá para ocultar e voltar a ele quando quiser."
  },
  {
    "tipo": "secao",
    "texto": "2. Cadastre o paciente"
  },
  {
    "tipo": "imagem",
    "texto": "Formulário de novo paciente com identificação, contato e responsável",
    "arquivo": "clinica-novo-paciente.png",
    "largura": 1180,
    "altura": 780
  },
  {
    "tipo": "passos",
    "itens": [
      "Em **Pacientes**, toque em **Novo paciente**.",
      "Preencha o nome e, se tiver, o nascimento e um contato. O sistema avisa se já existe um cadastro parecido.",
      "Salve. Na lista, use **Convidar paciente** (o ícone de chave) para criar o acesso do paciente."
    ]
  },
  {
    "tipo": "secao",
    "texto": "3. Encontre quem você procura"
  },
  {
    "tipo": "imagem",
    "texto": "Lista de pacientes com busca, filtros e ações",
    "arquivo": "clinica-pacientes.png",
    "largura": 1180,
    "altura": 780
  },
  {
    "tipo": "texto",
    "texto": "A busca aceita nome ou contato, a partir de três letras. Os filtros combinam entre si, e **Salvar visão** guarda uma combinação para usar de novo."
  },
  {
    "tipo": "texto",
    "texto": "Um cadastro arquivado vai para a **Lixeira** e pode ser restaurado de lá."
  },
  {
    "tipo": "secao",
    "texto": "4. Marque a consulta"
  },
  {
    "tipo": "imagem",
    "texto": "Agenda da semana com duas consultas e um horário indisponível",
    "arquivo": "clinica-agenda.png",
    "largura": 1180,
    "altura": 780
  },
  {
    "tipo": "passos",
    "itens": [
      "Em **Agenda**, toque em **Nova consulta**.",
      "Escolha o paciente, o dia e o horário.",
      "Para remarcar ou cancelar, abra a consulta no calendário."
    ]
  },
  {
    "tipo": "texto",
    "texto": "**Bloquear horário** reserva um intervalo sem paciente. O Google Agenda é opcional: a agenda do OctaClin funciona sem ele."
  },
  {
    "tipo": "secao",
    "texto": "5. Use o prontuário"
  },
  {
    "tipo": "imagem",
    "texto": "Resumo do prontuário com a próxima ação e as áreas do paciente",
    "arquivo": "clinica-prontuario.png",
    "largura": 1180,
    "altura": 780
  },
  {
    "tipo": "texto",
    "texto": "O **Resumo** mostra a próxima ação e a próxima consulta. As outras áreas são **Atendimentos**, **Avaliações**, **Plano** e **Documentos**."
  },
  {
    "tipo": "lista",
    "itens": [
      "**Nova evolução** registra o atendimento.",
      "**Anexar** guarda um arquivo na ficha.",
      "**Exportar ficha** baixa a ficha completa depois de pedir a sua senha. Para entregar ao paciente, use só o PDF que vem dentro do arquivo."
    ]
  },
  {
    "tipo": "texto",
    "texto": "Se você sair de uma tela com algo por salvar, o sistema pergunta antes."
  },
  {
    "tipo": "secao",
    "texto": "6. Monte e publique o plano alimentar"
  },
  {
    "tipo": "imagem",
    "texto": "Lista de planos alimentares e o plano em edição",
    "arquivo": "clinica-plano.png",
    "largura": 1180,
    "altura": 787
  },
  {
    "tipo": "passos",
    "itens": [
      "No prontuário, abra **Plano** e depois **Plano alimentar**.",
      "Crie o plano e monte as refeições. O rascunho é salvo sozinho.",
      "Confira em **Prévia do paciente**.",
      "Toque em **Revisar** e depois em **Publicar**. O paciente só vê o que foi publicado e está marcado como **Visível**."
    ]
  },
  {
    "tipo": "texto",
    "texto": "Para testar uma mudança sem mexer no rascunho, adicione como cenário e compare."
  },
  {
    "tipo": "secao",
    "texto": "Se algo der errado"
  },
  {
    "tipo": "lista",
    "itens": [
      "**Sem internet:** a tela avisa e oferece **Tentar novamente**. Confira a conexão antes de tocar.",
      "**Sessão encerrada:** entre de novo. Copie antes o que estiver escrito e ainda não foi salvo.",
      "**Precisa de ajuda:** anote o horário e o código que aparece no aviso. Não envie nome, foto de tela nem dado de paciente."
    ]
  }
];

export const GUIA_PACIENTE: BlocoGuia[] = [
  {
    "tipo": "titulo",
    "texto": "Guia rápido do paciente"
  },
  {
    "tipo": "texto",
    "texto": "O portal do OctaClin é onde você vê o que combinou com a sua nutricionista. As imagens usam dados fictícios. O que aparece para você depende do que a clínica usa."
  },
  {
    "tipo": "secao",
    "texto": "1. Início"
  },
  {
    "tipo": "imagem",
    "texto": "Início do portal com a próxima ação e a próxima consulta",
    "arquivo": "paciente-inicio.png",
    "largura": 520,
    "altura": 962
  },
  {
    "tipo": "texto",
    "texto": "Mostra o que fazer agora: a próxima tarefa, a próxima consulta e o plano em andamento. Os botões de baixo levam às outras telas."
  },
  {
    "tipo": "secao",
    "texto": "2. Plano"
  },
  {
    "tipo": "imagem",
    "texto": "Plano alimentar com uma refeição e as trocas liberadas",
    "arquivo": "paciente-plano.png",
    "largura": 520,
    "altura": 962
  },
  {
    "tipo": "texto",
    "texto": "O seu plano alimentar, refeição por refeição. Em **Trocas liberadas** você escolhe outra opção já aprovada. **Imprimir ou salvar PDF** guarda uma cópia."
  },
  {
    "tipo": "secao",
    "texto": "3. Registro de hábitos"
  },
  {
    "tipo": "imagem",
    "texto": "Registro de hábitos com o progresso compartilhado",
    "arquivo": "paciente-habitos.png",
    "largura": 520,
    "altura": 962
  },
  {
    "tipo": "texto",
    "texto": "Conte como foi o dia: humor, quanto seguiu o plano e o que sentiu. Sem internet, o registro fica guardado no aparelho e é enviado quando a conexão voltar."
  },
  {
    "tipo": "secao",
    "texto": "4. Agenda"
  },
  {
    "tipo": "imagem",
    "texto": "Próxima consulta com o botão Desmarcar",
    "arquivo": "paciente-agenda.png",
    "largura": 520,
    "altura": 962
  },
  {
    "tipo": "texto",
    "texto": "Suas próximas consultas. **Desmarcar** pede uma confirmação antes, porque o horário fica livre para outra pessoa."
  },
  {
    "tipo": "secao",
    "texto": "5. Mais"
  },
  {
    "tipo": "imagem",
    "texto": "Menu Mais com formulários, mensagens, perfil e privacidade",
    "arquivo": "paciente-mais.png",
    "largura": 520,
    "altura": 962
  },
  {
    "tipo": "lista",
    "itens": [
      "**Formulários:** perguntas que a clínica enviou.",
      "**Mensagens:** conversa com a equipe. A resposta não é imediata.",
      "**Perfil:** seus contatos e como prefere receber avisos.",
      "**Privacidade:** os documentos que você aceitou e os pedidos sobre os seus dados."
    ]
  },
  {
    "tipo": "secao",
    "texto": "Importante"
  },
  {
    "tipo": "lista",
    "itens": [
      "**Em uma emergência, ligue 192 (SAMU).** O portal não é canal de urgência.",
      "Se aparecer \"Sua sessão terminou\", toque em **Entrar**. Copie antes o que você escreveu e ainda não enviou.",
      "Não passe a sua senha para ninguém. A clínica não precisa dela."
    ]
  }
];
