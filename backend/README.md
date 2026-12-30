# ![Sober Tracker (Backend)](../frontend/public/sober.png)

> Python REST API server for **Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ**

[🔙 Back to Project Overview](../README.md)

---

<!-- * NOTE: Badges are dynamically-generated -->
<!-- BADGES:START -->
![License](https://img.shields.io/github/license/chump29/sober?style=plastic&color=blueviolet&label=License&logo=gplv3) &nbsp;
![Coverage](https://img.shields.io/badge/Coverage-100.00%25-success?style=plastic&logo=pytest) &nbsp;
![CodeQL](https://github.com/chump29/sober/workflows/CodeQL/badge.svg) &nbsp;
![CVE Scan](https://img.shields.io/badge/CVE%20Scan-Pass-success?style=plastic&logo=owasp)

![Alembic](https://img.shields.io/badge/Alembic-1.20.1-informational?style=plastic) &nbsp;
![Docker](https://img.shields.io/badge/Docker-29.10.2-informational?style=plastic&logo=docker) &nbsp;
![FastAPI](https://img.shields.io/badge/FastAPI-0.170.4-informational?style=plastic&logo=fastapi) &nbsp;
![Pydantic](https://img.shields.io/badge/Pydantic-2.14.4-informational?style=plastic&logo=pydantic) &nbsp;
![Python](https://img.shields.io/badge/Python-3.15.3-informational?style=plastic&logo=python) &nbsp;
![Ruff](https://img.shields.io/badge/Ruff-0.17.8-informational?style=plastic&logo=ruff) &nbsp;
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.1.10-informational?style=plastic&logo=sqlalchemy) &nbsp;
![SQLite](https://img.shields.io/badge/SQLite-3.55.0-informational?style=plastic&logo=sqlite) &nbsp;
![ty](https://img.shields.io/badge/ty-1.5.0-informational?style=plastic&logo=ty) &nbsp;
![uv](https://img.shields.io/badge/uv-0.14.0-informational?style=plastic&logo=uv) &nbsp;
![Uvicorn](https://img.shields.io/badge/Uvicorn-0.58.0-informational?style=plastic)
<!-- BADGES:END -->

---

## Table of Contents

- [Background](#background)
- [Architecture](#architecture)
- [API Endpoints](#api-endpoints)
- [License](#license)

## Background

The **Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ** backend is an asynchronous REST API built with **FastAPI**, **SQLAlchemy**, and **SQLite**. It handles JWT authentication, Argon2 password hashing, email-based one-time passcode (OTP) recovery, multi-substance streak tracking, rate limiting, and in-memory LRU caching.

## Architecture

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| **Runtime & Package Manager** | Python & uv | Dependency management, virtual environments, and script execution |
| **Web Framework & Server** | FastAPI & Uvicorn | Async REST API routing, OpenAPI docs, and ASGI serving |
| **Validation & Settings** | Pydantic, pydantic-settings & nh3 | Request/response DTO validation, environment configuration, and HTML sanitization |
| **Database & Migrations** | SQLAlchemy, aiosqlite & Alembic | Async ORM persistence, SQLite storage, and schema migrations |
| **Auth & Cryptography** | PyJWT & Argon2 (`argon2-cffi`) | Stateless JWT bearer authentication and password/OTP hashing |
| **Email & Templates** | aiosmtplib & MJML | Asynchronous transactional OTP emails with responsive templates |
| **Security & Caching** | fastapi-guard, secure & cachetools | IP allowlisting, rate limiting, security headers (CSP/COEP), and thread-safe LRU caching |
| **Testing & Type Checking** | pytest, pytest-cov, ty & Ruff | Unit/integration test suites, type checking, linting, and formatting |
| **Containerization** | Docker | Multi-arch (`amd64` / `arm64`) production container builds |

## API Endpoints

```mermaid
flowchart LR
subgraph Root[" "]
  direction TB
  api["`/api`"]
  version[["`/version`"]]
end
substances[["`/substances`"]]
add[["`/add`"]]
delete[["`/delete/*{substance_id}*`"]]
reset_substance[["`/reset/*{substance_id}*`"]]
update_substance[["`/update/*{substance_id}*`"]]
update_substance_streak[["`/streak`"]]
auth["`/auth`"]
forgot[["`/forgot`"]]
login[["`/login`"]]
register[["`/register`"]]
reset_auth[["`/reset`"]]
user[["`/user`"]]
evict[["`/evict`"]]
update_user[["`/update`"]]
api-->substances
substances-->add
substances-->delete
substances-->reset_substance
substances-->update_substance
update_substance-->update_substance_streak
api-->auth
auth-->forgot
auth-->login
auth-->register
auth-->reset_auth
api-->user
user-->evict
user-->update_user
style Root fill:none,stroke:none
```

### Interactive Documentation<sup>1</sup>

| 📄 UI | 🌐 URL |
| :---: | :---: |
| Swagger | `/docs` |

###### <sup>1</sup> Only available when `PRODUCTION=false`

## License

[GPL-3.0](../LICENSE) © postfmly
