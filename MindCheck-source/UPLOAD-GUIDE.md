# 上传与上云 · 手把手教程

这份教程带你把项目传到 GitHub（代码 + 网页托管），并接上 Supabase（账号和测评结果实时上云）。按顺序做即可。

## 准备

1. 下载 `MindCheck-source.zip` 并解压，里面有：`index.html`（网页主文件）、`desktop/`（Win 端工程）、`mobile/`（安卓端工程）、`README.md`。
2. 电脑装好 Git；安卓/Win 安装包本教程第五步再说，先用网页跑通。

---

## 第一步：在 Supabase 建云端数据库

这一步只建库，不传代码。

1. 打开 https://supabase.com ，用邮箱或 GitHub 注册登录（免费版够初期用）。
2. 点 **New Project**：填项目名、选离你近的区域、设一个数据库密码，等待初始化完成。
3. 左侧 **SQL Editor → New query**，粘贴下面整段，点 **Run** 执行，建出两张表：

```sql
-- 用户表
create table users (
  id serial primary key,
  username text unique not null,
  pwd text not null,
  role text default 'user',
  created_at timestamptz default now()
);

-- 测评结果表
create table results (
  id serial primary key,
  user_id int not null,
  scale_id text not null,
  total int,
  mbti text,
  level jsonb,
  dim_scores jsonb,
  answers jsonb,
  created_at timestamptz default now()
);
```

4. 左侧 **Settings → API**，复制两个值：
   - **Project URL**：形如 `https://xxxx.supabase.co`
   - **anon / public key**：一长串公开匿名密钥

> 记住：Supabase 只存数据，前端代码不放这里；代码下一步传到 GitHub。

---

## 第二步：把密钥填进网页（二选一）

### 方式 A：写进代码（推荐，开箱即用）
打开 `index.html`，找到最上面这两行，把 URL 和 anon key 填进去：

```js
const CLOUD_DEFAULT = { url: "https://xxxx.supabase.co", anonKey: "你的anon公钥" };
```

这样部署后任何人打开页面都直连你的云端。

### 方式 B：网页里临时填（只在当前浏览器生效）
打开网页 → 进入「设置 / 云端存储设置」，粘贴 URL 与 anon key 保存。换设备或清缓存后要重填。

---

## 第三步：代码传到 GitHub 并开启网页托管

### 1. 在 GitHub 建仓库
1. 登录 github.com，右上角 **+ → New repository**。
2. 仓库名随意（如 `mindcheck`），选 Public 或 Private，**不要**勾选 “Add a README”，创建。

### 2. 本地推送
在解压后的项目目录打开终端，执行（把 `<你的用户名>`、`<仓库名>` 换成实际值）：

```bash
git init -b main
git add -A
git commit -m "MindCheck 心理测评平台"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

> 推送若要求登录密码：GitHub 已不支持账号密码，改用 **Personal Access Token** 当密码：GitHub → Settings → Developer settings → Personal access tokens 生成，勾选 `repo` 权限。

### 3. 开启 GitHub Pages
1. 仓库 **Settings → Pages**。
2. **Source** 选 `Deploy from a branch`，Branch 选 `main`、目录选 `/ (root)`，保存。
3. 等 1–2 分钟，得到对外地址：
   `https://<你的用户名>.github.io/<仓库名>/`
   这就是发给受测者的网页链接。以后每次 `git push`，Pages 自动更新。

---

## 第四步：验证数据真的上云了

1. 用上面的 Pages 地址打开网页，注册一个新账号，随便完成一份量表。
2. 回到 Supabase **Table Editor**：
   - `users` 表能看到刚注册的账号；
   - `results` 表能看到刚提交的测评记录（总分、分级、各维度得分、作答明细）。
3. 换另一台设备/浏览器登录同一账号，历史记录还在——说明走的是云端，不是本地。

### 把某个账号设为管理员
云端模式下，先在网页注册该账号，再到 Supabase SQL 执行（换成实际用户名）：

```sql
update users set role = 'admin' where username = '你的账号';
```

该账号登录即进入后台。本地演示模式的内置管理员是 `Charlie / Charlie929`。

---

## 第五步：Win 端与安卓端（可选）

- 两个安装包默认把前端打进本地包内，数据仍读写同一套 Supabase。
- 接好云端后，**重新打包一次** Win 包和 APK，包里才会带上云端配置；源码工程与构建命令见 `README.md` 第七·五节。
- 更省事的做法：让客户端直接加载你的线上网页地址，以后网页更新不用重新出安装包。

---

## 常见问题

- **注册/提交被拦截（RLS）**：原型阶段可在 Supabase 对 `users`、`results` 关闭行级安全（RLS），或加一条放开读写的策略；正式上线务必配好策略——用户只能读写自己的数据，管理员可读全部。
- **anon key 会随网页公开**：这是 BaaS 正常设计，靠 RLS 保证安全，不要把数据库主密钥（service_role key）写进前端。
- **免费版限制**：500MB 数据库、5 万月活、1GB 存储；项目一周不活动会被暂停，回去打开即可。
