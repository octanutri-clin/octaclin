# PR 50 — Containers e runtime.
#
# Base fixada por digest imutavel (indice OCI multi-arch linux/amd64+arm64),
# resolvido em 2027-01-01 no Docker Hub oficial
# (library/node:26.15.1-alpine3.24). A tag humana permanece para legibilidade;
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
FROM node:26.15.1-alpine3.24@sha256:dd6f241b9c59c6b93629e3b597f4581a834bce342b9834a68cd6cb264abe113f AS base
RUN apk add --no-cache --upgrade zlib=1.4-r0 'libssl3>=3.5.9-r1' 'libcrypto3>=3.5.9-r1' 'busybox>=1.37.0-r32' 'busybox-binsh>=1.37.0-r32' 'ssl_client>=1.37.0-r32'

# O Node 26 nao traz mais o Corepack. Ele entra aqui, em versao exata e conferido por SHA-512, so nos estagios de build:
# o runtime sai da `base`. E ele que confere o hash do pnpm declarado em `packageManager`.
FROM base AS ferramentas
RUN wget -qO /tmp/corepack.tgz https://registry.npmjs.org/corepack/-/corepack-0.37.0.tgz \
  && echo "514c0655b4f1ef3deda2b51d2625ee957ca16d4e53d4a0a95da984e6897408ea0ed7bf9bae97f6ea3cb97a166f1b42e8e2d8f6291235fdcee8424858196ad38b  /tmp/corepack.tgz" | sha512sum -c - \
  && npm install --global --ignore-scripts --no-audit --no-fund /tmp/corepack.tgz \
  && rm /tmp/corepack.tgz \
  && corepack enable && corepack prepare pnpm@11.29.1 --activate

FROM ferramentas AS deps
WORKDIR /app
# Sem glob: o lockfile e obrigatorio. `pnpm-lock.yaml*` deixava o build seguir
# sem lockfile quando o arquivo faltava. pnpm-workspace.yaml carrega overrides de
# seguranca, allowBuilds e demais politicas de supply chain do PR 49.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM ferramentas AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Dependencias de producao resolvidas aqui, ainda no modo congelado. O estagio
# final so recebe artefatos: sem corepack, sem pnpm, sem instalacao no runtime.
FROM ferramentas AS deps-prod
WORKDIR /app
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
