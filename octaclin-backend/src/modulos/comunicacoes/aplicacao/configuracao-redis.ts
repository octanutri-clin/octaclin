function valorAmbienteDefinido(nome: string): boolean {
  return Boolean(process.env[nome]?.trim());
}

function valorOuIndefinido(valor?: string): string | undefined {
  const valorNormalizado = valor?.trim();
  return valorNormalizado && valorNormalizado.length > 0 ? valorNormalizado : undefined;
}

export function redisConfigurado(): boolean {
  return ['REDIS_URL', 'REDIS_HOST', 'REDIS_PORTA'].some(valorAmbienteDefinido);
}

/**
 * RESP2 fixado. O ioredis 6 conecta com RESP3 por padrao (`HELLO 3`), e em
 * RESP3 um script Lua que devolve `false` chega como booleano, nao como nulo; o
 * BullMQ roda dezenas de scripts Lua. Fixar RESP2 mantem o fio do ioredis 5.
 * Todo cliente Redis do backend sai daqui (filas, protecao contra abuso, state
 * OAuth, health check). Adotar RESP3 e decisao propria, com a prova
 * `test:fila:redis-real` nos dois protocolos.
 */
const PROTOCOLO_REDIS = 2 as const;

export function criarConexaoRedis() {
  if (process.env.REDIS_URL?.trim()) {
    const url = new URL(process.env.REDIS_URL);
    const porta = Number(url.port || 6379);

    return {
      protocol: PROTOCOLO_REDIS,
      host: url.hostname,
      port: porta,
      username: valorOuIndefinido(decodeURIComponent(url.username)),
      password: valorOuIndefinido(decodeURIComponent(url.password)),
      tls: url.protocol === 'rediss:' || process.env.REDIS_TLS === 'true' ? {} : undefined
    };
  }

  return {
    protocol: PROTOCOLO_REDIS,
    host: process.env.REDIS_HOST?.trim() || 'localhost',
    port: Number(process.env.REDIS_PORTA?.trim() || 6379),
    username: valorOuIndefinido(process.env.REDIS_USUARIO),
    password: valorOuIndefinido(process.env.REDIS_SENHA),
    tls: process.env.REDIS_TLS === 'true' ? {} : undefined
  };
}
