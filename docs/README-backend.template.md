# ![Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)](../frontend/public/sober.webp "Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)") Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)

### Sobriety tracker

---

![FastAPI](https://img.shields.io/badge/FastAPI-$_fastapi-informational?style=plastic&logo=fastapi "FastAPI") &nbsp;
![Peewee](https://img.shields.io/badge/Peewee-$_peewee-informational?style=plastic "Peewee") &nbsp;
![Pydantic](https://img.shields.io/badge/Pydantic-$_pydantic-informational?style=plastic&logo=pydantic "Pydantic") &nbsp;
![SQLite](https://img.shields.io/badge/SQLite-$_sqlite-informational?style=plastic&logo=sqlite "SQLite") &nbsp;
![ty](https://img.shields.io/badge/ty-$_ty-informational?style=plastic&logo=ty "ty") &nbsp;
![uv](https://img.shields.io/badge/uv-$_uv-informational?style=plastic&logo=uv "uv")

![Coverage](https://img.shields.io/badge/Coverage-$_coverage%25-success?style=plastic "Coverage")

---

### 🏗️ Architecture

#### API Structure:

```mermaid
flowchart LR
api["`/api`"]
port@{shape: brace, label: "&nbsp; FastAPI exposes port $_backendPort"}
substances[["`/substances`"]]
add[["`/add`"]]
delete[["`/delete/*{pk}*`"]]
update[["`/update`"]]
auth["`/auth`"]
forgot[["`/forgot`"]]
login[["`/login`"]]
register[["`/register`"]]
reset[["`/reset`"]]
user[["`/user`"]]
evict[["`/evict`"]]
version[["`/version`"]]
api-->substances
substances-->add
substances-->delete
substances-->update
api-->auth
auth-->forgot
auth-->login
auth-->register
auth-->reset
api-->user
user-->evict
```

---

### API Documentation

|  📄 UI  |  🌐 URL  |
| :-----: | :------: |
| Swagger | `/docs`  |
|  ReDoc  | `/redoc` |
