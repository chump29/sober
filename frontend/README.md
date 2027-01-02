# ![Sober Tracker (Frontend)](./public/sober-banner.svg)

> Frontend web client for **Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ**

[🔙 Back to Project Overview](../README.md)

---

<!-- * NOTE: Badges are dynamically-generated -->
<!-- BADGES:START -->
![License](https://img.shields.io/github/license/chump29/sober?style=plastic&color=blueviolet&label=License&logo=gplv3) &nbsp;
![Coverage](https://img.shields.io/badge/Coverage-99.58%25-success?style=plastic&logo=v8) &nbsp;
![CodeQL](https://github.com/chump29/sober/workflows/CodeQL/badge.svg) &nbsp;
![CVE Scan](https://img.shields.io/badge/CVE%20Scan-Pass-success?style=plastic&logo=owasp)

![Bun](https://img.shields.io/badge/Bun-1.5.0-informational?style=plastic&logo=bun) &nbsp;
![Biome](https://img.shields.io/badge/Biome-2.6.12-informational?style=plastic&logo=biome) &nbsp;
![Docker](https://img.shields.io/badge/Docker-29.10.2-informational?style=plastic&logo=docker) &nbsp;
![Mantine](https://img.shields.io/badge/Mantine-9.9.3-informational?style=plastic&logo=mantine) &nbsp;
![Nginx](https://img.shields.io/badge/Nginx-alpine-informational?style=plastic&logo=nginx) &nbsp;
![React](https://img.shields.io/badge/React-19.3.1-informational?style=plastic&logo=react) &nbsp;
![SWR](https://img.shields.io/badge/SWR-2.5.1-informational?style=plastic&logo=swr) &nbsp;
![TypeScript](https://img.shields.io/badge/TypeScript-7.1.2-informational?style=plastic&logo=typescript) &nbsp;
![Valibot](https://img.shields.io/badge/Valibot-1.6.0-informational?style=plastic) &nbsp;
![Vite](https://img.shields.io/badge/Vite-8.4.6-informational?style=plastic&logo=vite) &nbsp;
![Zustand](https://img.shields.io/badge/Zustand-5.1.1-informational?style=plastic)
<!-- BADGES:END -->

---

## Table of Contents

- [Background](#background)
- [Architecture](#architecture)
- [License](#license)

## Background

The **Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ** frontend is an installable Progressive Web App (PWA) built with **React**, **Vite**, and **Mantine**. It provides real-time sobriety counters, interactive Roman numeral milestone coins, fun cost-savings comparisons, a 5-minute guided box-breathing session with ambient audio, one-tap crisis support links, and offline read-only support backed by a REST API.

## Architecture

| Layer                         | Technology                             | Responsibility                                                        |
| :---------------------------- | :------------------------------------- | :-------------------------------------------------------------------- |
| **Runtime & Package Manager** | Bun                                    | Dependency management, script execution, and test runner              |
| **Build & CSS**               | Vite & Lightning CSS                   | Fast HMR development server, CSS bundling, and production builds      |
| **UI & Charts**               | Mantine, Mantine Charts & Tabler Icons | Component library, dark theme styling, data visualizations, and hooks |
| **Client State**              | Zustand                                | Lightweight global UI and display state                               |
| **Server State & Caching**    | SWR                                    | Stale-while-revalidate fetching, `localStorage` persistence & sync    |
| **PWA & Offline**             | Vite PWA & Workbox                     | Web App Manifest, Service Worker precaching, and network-only APIs    |
| **Schema Validation**         | Valibot                                | Runtime validation for forms, static JSON datasets, and API payloads  |
| **Testing**                   | Bun Test, Happy DOM & Testing Library  | Unit, component, and DOM integration tests                            |
| **Linting & Dead Code**       | Biome, Knip & CSpell                   | Code formatting, linting, unused code detection, and spell checking   |
| **Container & Serving**       | Docker & Nginx                         | Multi-arch (`amd64` / `arm64`) static asset serving and health checks |

## License

[GPL-3.0](../LICENSE) © postfmly
