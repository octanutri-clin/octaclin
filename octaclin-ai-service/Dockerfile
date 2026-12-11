# PR 50 — Containers e runtime.
#
# Base fixada por digest imutavel (indice OCI multi-arch linux/amd64+arm64),
# no Docker Hub oficial (library/python, linha 3.15). A tag humana permanece para
# legibilidade; o digest e a ancora real. Atualizacao do
# digest segue o processo em docs/governance/RELATORIO_SEGURANCA_PR50_2026-09-01.md:
# novo digest -> scan -> build -> harness de runtime -> SBOM -> review -> merge.
#
# requirements.txt continua sendo a lista de dependencias diretas; o lock traz o
# grafo transitivo resolvido em versoes exatas e verificado por hash. Regenerar:
#   uv pip compile requirements.txt --generate-hashes --universal \
#     --python-version 3.12 --output-file requirements.lock.txt
# Base compartilhada: o zlib1g corrigido entra aqui, antes dos estagios de aplicacao, para o
# estagio final nao executar gerenciador de pacotes (regra de `validar-dockerfiles-runtime.spec.mjs`).
# SQ-2026-004: a base 3.15.2 traz zlib1g 1:1.3.dfsg+really1.3.1-1+b1, anterior a correcao
# 1:1.3.dfsg+really1.3.1-1+deb13u1 (trixie-security). Atualiza so o zlib1g e reprova o build
# se a versao final ficar abaixo da corrigida. Sem pin exato: quando a base ja trouxer a
# correcao (ou uma posterior) o passo vira no-op em vez de quebrar.
# SQ-2026-260 (2026-12-01): mesma regra para glibc (libc6, libc-bin), libzstd1 e shadow (passwd,
# login.defs), que ganharam correcao no Debian; cada um reprova o build abaixo da versao corrigida.
# SQ-2026-262 (2026-12-11): OpenSSL (libssl3t64, openssl, openssl-provider-legacy) 3.5.9-1~deb13u1 na base;
# trixie-security publica 3.5.10-1~deb13u1. Mesma regra.
FROM python:3.15.2-slim@sha256:08a4c22c92b79ec821a7ad49768480039ee5b7accac3955228e75366e30abc8e AS base
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --only-upgrade zlib1g libzstd1 libc6 libc-bin passwd login.defs libssl3t64 openssl openssl-provider-legacy \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' zlib1g)" ge '1:1.3.dfsg+really1.3.1-1+deb13u1' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' libzstd1)" ge '1.5.7+dfsg-1+deb13u1' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' libc6)" ge '2.41-12+deb13u5' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' libc-bin)" ge '2.41-12+deb13u5' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' passwd)" ge '1:4.17.4-2+deb13u1' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' login.defs)" ge '1:4.17.4-2+deb13u1' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' libssl3t64)" ge '3.5.10-1~deb13u1' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' openssl)" ge '3.5.10-1~deb13u1' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' openssl-provider-legacy)" ge '3.5.10-1~deb13u1' \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
COPY requirements.txt requirements.lock.txt ./
# Instala o grafo travado num prefixo isolado que o estagio final recebe pronto.
# Assim o runtime nao executa pip: sem gerenciador de pacotes no estagio final.
RUN pip install --no-cache-dir --require-hashes --prefix=/install -r requirements.lock.txt

FROM base AS runtime
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
RUN groupadd --system --gid 10001 octaclin \
    && useradd --system --uid 10001 --gid octaclin --home-dir /app --shell /usr/sbin/nologin octaclin
# ATENCAO: os caminhos abaixo carregam a versao menor do Python da base. Ao subir a
# base (ex.: 3.15 -> 3.16) atualize-os junto: `validar-dockerfiles-runtime.spec.mjs`
# e o harness do trivy.yml reprovam se divergirem da tag do FROM. Em 2026-11-09 isso
# ficou em 3.14 depois da #481 e o pip vendorizado voltou para a imagem.
# SQ-1C: o servico executa uvicorn diretamente e recebe as dependencias prontas
# do estagio de build. O pip da imagem oficial, inclusive seus componentes
# vendorizados, nao pertence ao grafo da aplicacao nem e necessario no runtime.
RUN rm -rf \
    /usr/local/bin/pip \
    /usr/local/bin/pip3 \
    /usr/local/bin/pip3.15 \
    /usr/local/lib/python3.15/site-packages/pip \
    /usr/local/lib/python3.15/site-packages/pip-*.dist-info
COPY --from=build /install /usr/local
COPY --chown=octaclin:octaclin app ./app
EXPOSE 8001
USER octaclin
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8001/health', timeout=3).read()"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]
