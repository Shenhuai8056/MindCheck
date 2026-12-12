# MindCheck 心理测评平台（动态版 · 自建后端）

一套可部署到自己云服务器的心理测评网站：**注册登录 → 在线作答 → 结果上传落服务端 → 管理员后台查看全部用户与测评结果**。网页、后续小程序 / 安卓 / Win 客户端都对接同一套后端接口。

- 后端：Node.js 原生 `http`，**零第三方依赖**，无需 `npm install`
- 前端：单文件原生 HTML / CSS / JS，由后端同源托管
- 数据持久化：`server/data/db.json`（文件数据库，可后续替换为 MySQL / SQLite）
- 内置 29 份常用量表：临床、精神专科、人格、情绪关系四类

---

## 一、目录结构

```
mindcheck/
├── package.json          # 项目元信息与启动脚本
├── server/
│   ├── index.js          # 后端服务（接口 + 静态页面托管）
│   └── data/
│       └── db.json       # 运行时自动生成的数据库（账号、测评记录）
└── web/
    └── index.html        # 前端页面（注册/登录/作答/结果/后台）
```

## 二、本地运行

要求 Node.js 版本 ≥ 18。

```bash
cd mindcheck
npm start                # 等价于 node server/index.js
# 或指定端口：PORT=8080 node server/index.js
```

启动后访问 `http://localhost:3000`。首次启动会自动创建管理员账号。

- **管理员账号**：`Charlie`
- **管理员密码**：`Charlie929`

## 三、部署到云服务器

### 1. 安装 Node.js（以 Linux 为例）

```bash
# 查看是否已安装
node -v
# 未安装可通过 NodeSource 或系统包管理器安装 18+ LTS
```

### 2. 上传项目

把整个 `mindcheck/` 目录上传到服务器，例如 `/var/www/mindcheck`。

### 3. 用 PM2 守护进程（断线/重启后自动拉起）

```bash
cd /var/www/mindcheck
npm i -g pm2                 # 安装进程守护（仅首次）
pm2 start server/index.js --name mindcheck
pm2 save                     # 保存进程列表
pm2 startup                  # 开机自启（按提示执行给出的命令）
```

常用命令：`pm2 logs mindcheck`（看日志）、`pm2 restart mindcheck`（重启）、`pm2 stop mindcheck`（停止）。

### 4. 端口与访问

- 服务默认监听 `3000` 端口，需在云服务器安全组 / 防火墙放行该端口。
- 直接访问：`http://服务器公网IP:3000`
- **建议配域名 + Nginx 反向代理 + HTTPS**（小程序正式上线要求 HTTPS 备案域名）：

```nginx
server {
    listen 80;
    server_name api.你的域名.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

再用 certbot 申请免费 HTTPS 证书。域名需完成 ICP 备案后才能用于微信小程序业务域名。

## 四、后端接口清单

前端通过 `http://<服务器地址>/api/...` 调用，鉴权在请求头携带 `Authorization: Bearer <token>`。

| 方法 | 路径 | 说明 | 权限 |
| --- | --- | --- | --- |
| POST | `/api/register` | 注册 `{username,password}`，返回 token 与用户 | 公开 |
| POST | `/api/login` | 登录 `{username,password}`，返回 token 与用户 | 公开 |
| GET  | `/api/me` | 获取当前登录用户 | 登录 |
| POST | `/api/records` | 提交测评结果并落库 | 登录 |
| GET  | `/api/records/mine` | 我的测评记录 | 登录 |
| GET  | `/api/records/:id` | 查看单条记录（本人或管理员） | 登录 |
| GET  | `/api/admin/users` | 全部用户及测评数 | 管理员 |
| GET  | `/api/admin/records` | 全部测评记录 | 管理员 |

数据字段：

- `users`：`id, username, pwd(scrypt 哈希加盐), role, createdAt`
- `results`：`id, userId, scaleId, total, mbti, level{label,color,advice}, dimScores, answers, createdAt`

## 五、多端对接

- **网页端**：由后端同源托管，直接访问即可。
- **微信小程序 / 安卓 / Win 客户端**：把登录、注册、提交记录、拉取记录改为请求上面的 `/api` 接口；客户端存储登录 token，后续请求带上即可。
- 若前端页面与后端分开部署，可在页面「设置」里填写后端 API 地址（留空为同源）。

## 六、更换数据库（可选）

当前用 `db.json` 文件持久化，适合初期与低并发。数据量上来后，可在 `server/index.js` 的数据层替换为：

- **SQLite**（`better-sqlite3`，单文件、免服务）
- **MySQL / PostgreSQL**（多实例、并发更强）

接口与前端无需改动，只需把 `loadDb / saveDb / 增删查` 改为对应数据库操作。

## 七、说明与免责

- 量表为自评简化版，用于初步筛查与自我了解，**不能替代精神科医师面诊诊断**。
- 高风险条目（如抑郁、自杀意念）结果页已附就医与求助提示；实际诊疗请以专业机构为准。
- 密码使用 scrypt 加盐哈希存储，服务端不下发密码字段；生产环境请再做好 HTTPS、接口限流与数据备份。
