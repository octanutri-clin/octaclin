# PR 50 — Containers e runtime.
#
# Base fixada por digest imutavel (indice OCI multi-arch linux/amd64+arm64),
# resolvido em 2026-11-08 no Docker Hub oficial
# (library/node:22.23.4-alpine3.24). A tag humana permanece para legibilidade;
# o digest e a ancora real. Atualizacao do
# digest segue o processo em docs/governance/RELATORIO_SEGURANCA_PR50_2026-09-01.md
# (Dependabot/humano -> scan -> build -> harness -> SBOM -> review -> merge).
#
# pnpm fixado em versao exata: `corepack enable` sozinho resolveria a versao a
# partir do ambiente, e build sensivel nao deve baixar package manager implicito.
# A versao precisa continuar igual a de package.json e do CI; o gate
# `pnpm test:versao-pnpm` falha se divergirem.
# A base compartilhada corrige zlib tambem nos estagios de build. O runtime
# herda o artefato pronto e continua sem instalacao de pacotes no estagio final.
# SQ-2026-259: a base ainda traz libssl3/libcrypto3 3.5.9-r0; o Alpine v3.24/main publica a
# correcao (3.5.9-r1 em diante). Versao minima, sem pin exato: falha o build sem a correcao.
# SQ-2026-261 (2026-12-11): busybox, busybox-binsh e ssl_client 1.37.0-r31 na base; o Alpine v3.24/main
# publica 1.37.0-r32 (CVE-2026-140044). Mesma regra: versao minima, falha o build sem a correcao.
FROM node:22.23.5-alpine3.24@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS base
RUN apk add --no-cache --upgrade zlib=1.4-r0 'libssl3>=3.5.9-r1' 'libcrypto3>=3.5.9-r1' 'busybox>=1.37.0-r32' 'busybox-binsh>=1.37.0-r32' 'ssl_client>=1.37.0-r32'

FROM base AS deps
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate
# Sem glob: o lockfile e obrigatorio. `pnpm-lock.yaml*` deixava o build seguir
# sem lockfile quando o arquivo faltava. pnpm-workspace.yaml carrega overrides de
# seguranca, allowBuilds e demais politicas de supply chain do PR 49.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Dependencias de producao resolvidas aqui, ainda no modo congelado. O estagio
# final so recebe artefatos: sem corepack, sem pnpm, sem instalacao no runtime.
FROM base AS deps-prod
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production
# SQ-1B: o backend inicia diretamente por Node e nao instala pacotes no
# runtime. Remover o npm/Corepack herdado da base elimina ferramentas e
# dependencias globais sem tocar nos modulos de producao copiados abaixo.
RUN rm -rf \
  /usr/local/lib/node_modules/npm \
  /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm \
  /usr/local/bin/npx \
  /usr/local/bin/pnpm \
  /usr/local/bin/pnpx \
  /usr/local/bin/corepack
COPY --chown=node:node package.json ./
COPY --chown=node:node --from=deps-prod /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
EXPOSE 3000
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node", "-e", "const porta=process.env.PORT||process.env.PORTA_HTTP||'3000';fetch('http://127.0.0.1:'+porta+'/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
