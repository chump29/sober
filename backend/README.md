# ![Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)](../frontend/public/sober.webp "Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)") Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)

### Sobriety tracker

---

![FastAPI](https://img.shields.io/badge/FastAPI->=0.166.0-informational?style=plastic&logo=fastapi "FastAPI") &nbsp;
![Peewee](https://img.shields.io/badge/Peewee->=4.5.3-informational?style=plastic "Peewee") &nbsp;
![Pydantic](https://img.shields.io/badge/Pydantic->=2.14.4-informational?style=plastic&logo=pydantic "Pydantic") &nbsp;
![SQLite](https://img.shields.io/badge/SQLite-3.54.1-informational?style=plastic&logo=sqlite "SQLite") &nbsp;
![ty](https://img.shields.io/badge/ty->=1.3.0-informational?style=plastic&logo=ty "ty") &nbsp;
![uv](https://img.shields.io/badge/uv-0.13.13-informational?style=plastic&logo=uv "uv")

![Coverage](https://img.shields.io/badge/Coverage-96.32%25-success?style=plastic "Coverage")

---

### 🏗️ Architecture

#### API Structure:

```mermaid
flowchart LR
api["`/api`"]
port@{shape: brace, label: "&nbsp; FastAPI exposes port 5560"}
substances[["`/substances`"]]
add[["`/add`"]]
delete[["`/delete/*{pk}*`"]]
update_substance[["`/update`"]]
auth["`/auth`"]
forgot[["`/forgot`"]]
login[["`/login`"]]
register[["`/register`"]]
reset[["`/reset`"]]
user[["`/user`"]]
evict[["`/evict`"]]
update_user[["`/update`"]]
version[["`/version`"]]
api-->substances
substances-->add
substances-->delete
substances-->update_substance
api-->auth
auth-->forgot
auth-->login
auth-->register
auth-->reset
api-->user
user-->evict
user-->update_user
```

---

### API Documentation

|  📄 UI  |  🌐 URL  |
| :-----: | :------: |
| Swagger | `/docs`  |
|  ReDoc  | `/redoc` |
