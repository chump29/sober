# ![Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)](../frontend/public/sober.webp "Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)") Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)

### Sobriety tracker

---

![FastAPI](https://img.shields.io/badge/FastAPI-$_fastapi-informational?style=plastic&logo=fastapi "FastAPI") &nbsp;
![Pydantic](https://img.shields.io/badge/Pydantic-$_pydantic-informational?style=plastic&logo=pydantic "Pydantic") &nbsp;
![Pytest](https://img.shields.io/badge/Pytest-$_pytest-informational?style=plastic&logo=pytest "Pytest") &nbsp;
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-$_sqlalchemy-informational?style=plastic&logo=sqlalchemy "SQLAlchemy") &nbsp;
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
version[["`/version`"]]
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
```

---

### API Documentation

|  📄 UI  |  🌐 URL  |
| :-----: | :------: |
| Swagger | `/docs`  |
|  ReDoc  | `/redoc` |
