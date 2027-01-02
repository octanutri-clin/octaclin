import { instalarGuardaHistorico } from './lib/proteger-alteracoes-nao-salvas.mjs';

// Roda antes de o Next iniciar: o aviso de alterações não salvas precisa ouvir o botão Voltar antes do roteador.
instalarGuardaHistorico(window);
