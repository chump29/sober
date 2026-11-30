# ![Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Frontend)](./public/sober.webp "Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Frontend)") Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Frontend)

### Sobriety tracker

---

![Bun](https://img.shields.io/badge/Bun-$_bun-informational?style=plastic&logo=bun "Bun") &nbsp;
![DiceBear](https://img.shields.io/badge/DiceBear-$_dicebear-informational?style=plastic&logo=dicebear "DiceBear") &nbsp;
![Faker](https://img.shields.io/badge/Faker-$_faker-informational?style=plastic&logo=faker "Faker") &nbsp;
![Lefthook](https://img.shields.io/badge/Lefthook-$_lefthook-informational?style=plastic&logo=lefthook "Lefthook") &nbsp;
![Mantine](https://img.shields.io/badge/Mantine-$_mantine-informational?style=plastic&logo=mantine "Mantine") &nbsp;
![React](https://img.shields.io/badge/React-$_react-informational?style=plastic&logo=react "React") &nbsp;
![SWR](https://img.shields.io/badge/SWR-$_swr-informational?style=plastic&logo=swr "SWR") &nbsp;
![Testing Library](https://img.shields.io/badge/Testing%20Library-$_testinglibrary-informational?style=plastic&logo=testinglibrary "Testing Library") &nbsp;
![Vite](https://img.shields.io/badge/Vite-$_vite-informational?style=plastic&logo=vite "Vite")

![Coverage](https://img.shields.io/badge/Coverage-$_coverage%25-success?style=plastic&logo=v8 "Coverage")

---

### 🏗️ Architecture

#### Docker Compose Flow:

```mermaid
flowchart LR
ui@{shape: rounded, label: "UI"}
port@{shape: rounded, label: "$_frontendPort"}
ui-->port
```

---

#### React Component Hierarchy:

```mermaid
flowchart TD
index(index.html)
main(src/main.tsx)
app(src/App.tsx)
home(src/pages/Home.tsx)
milestones(src/pages/Milestones.tsx)
settings(src/pages/Settings.tsx)
stats(src/pages/Stats.tsx)
banner(src/components/Banner.tsx)
coin(src/components/Coin.tsx)
logo(src/components/Logo.tsx)
substances(src/components/Substances.tsx)
app-->home-->coin
home-->substances
app-->logo
index-->main-->app-->banner
app-->milestones-->substances
app-->settings-->substances
app-->stats-->substances
app-->substances
port@{shape: comment, label: "&nbsp; Nginx exposes port 80"}
```
