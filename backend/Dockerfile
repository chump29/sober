#!/usr/bin/env -S docker build . --tag sober-backend --file

ARG PYTHON_VERSION="3.15"

FROM ghcr.io/astral-sh/uv:python${PYTHON_VERSION}-alpine AS build

WORKDIR /backend

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=0

RUN --mount=type=cache,target=/root/.cache/uv \
    --mount=type=bind,source=uv.lock,target=uv.lock \
    --mount=type=bind,source=pyproject.toml,target=pyproject.toml \
    uv sync --frozen --no-dev --no-install-project

# -=-

FROM python:${PYTHON_VERSION}-alpine

LABEL org.opencontainers.image.authors="Chris Post <admin@postfmly.com>" \
    org.opencontainers.image.description="Sobriety tracker (Backend)" \
    org.opencontainers.image.licenses="GPL-3.0-only" \
    org.opencontainers.image.title="Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)" \
    org.opencontainers.image.url="https://github.com/chump29/sober"

# hadolint ignore=DL3018
RUN apk add --no-cache tzdata sqlite

WORKDIR /backend

COPY --from=build /backend/.venv /backend/.venv
COPY *.py pyproject.toml email.mjml alembic.ini /backend/
COPY alembic /backend/alembic

COPY --chmod=755 healthcheck.sh /usr/local/bin/healthcheck.sh

ENV PATH="/backend/.venv/bin:$PATH" \
    PRODUCTION=true \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TZ=Etc/GMT

HEALTHCHECK --interval=60s --timeout=5s --start-period=10s CMD ["/usr/local/bin/healthcheck.sh"]

EXPOSE 5560

CMD ["fastapi", "run", "api.py", "--app", "ROUTER", "--port", "5560", "--proxy-headers", "--forwarded-allow-ips", "127.0.0.1,172.16.0.0/12"]
