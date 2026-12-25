# ![Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Backend)](../frontend/public/sober.png)

### Sobriety tracker <sup>_(Backend)_</sup>

---

![FastAPI](https://img.shields.io/badge/FastAPI-0.168.4-informational?style=plastic&logo=fastapi) &nbsp;
![Pydantic](https://img.shields.io/badge/Pydantic-2.14.4-informational?style=plastic&logo=pydantic) &nbsp;
![Pytest](https://img.shields.io/badge/Pytest-9.2.0-informational?style=plastic&logo=pytest) &nbsp;
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.1.10-informational?style=plastic&logo=sqlalchemy) &nbsp;
![SQLite](https://img.shields.io/badge/SQLite-3.55.0-informational?style=plastic&logo=sqlite) &nbsp;
![ty](https://img.shields.io/badge/ty-1.5.0-informational?style=plastic&logo=ty) &nbsp;
![Typer](https://img.shields.io/badge/Typer-0.29.5-informational?style=plastic&logo=typer) &nbsp;
![uv](https://img.shields.io/badge/uv-0.14.0-informational?style=plastic&logo=uv)

![Coverage](https://img.shields.io/badge/Coverage-100.00%25-success?style=plastic&logo=v8)

---

### 🏗️ Architecture

#### API Structure:

```mermaid
flowchart LR
api["`/api`"]
port@{shape: brace, label: "&nbsp; FastAPI exposes port 5560"}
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

### API Documentation<sup>1</sup>

|  📄 UI  |  🌐 URL  |
| :-----: | :------: |
| Swagger | `/docs`  |

###### <sup>1</sup> Only available when `PRODUCTION=false`

