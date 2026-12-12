# MindCheck 心理测评平台 · 单文件 HTML + Supabase 云端 + GitHub 托管

一个 `index.html` 即可运行：账号密码注册登录、29 份量表在线作答、结果与各维度明细、管理员后台查看全部用户。数据可接入 **免费 Supabase 云端数据库**，也可在未配置时用浏览器本地存储演示。

## 〇、先分清两边各存什么（很重要）

| 平台 | 存什么 | 角色 |
| --- | --- | --- |
| **GitHub** | 前端代码（`index.html`、文档） | 代码仓库 + 静态页面托管（GitHub Pages），**不存**用户测评数据 |
| **Supabase** | 注册账号、测评结果、各维度得分、作答明细 | 云端数据库，用户作答后**实时写入**，后台从这里读取全部用户 |

两者对接方式：前端用 Supabase 的 `anon public key` 直接调其 REST 接口（`/rest/v1/...`）。GitHub 只负责把网页发出去，真正的用户数据都落在你自己的 Supabase 项目里。

> 注意：**Supabase 不传前端代码上去**。代码放 GitHub；Supabase 只是一个托管好的云端数据库，你在它控制台里建表、拿到网址和密钥填进网页，之后网页读写的就是这个云库。

## 一、文件说明

- `index.html`：前端单文件（页面、样式、题库、计分、云端/本地数据层全部内联）。
- `mindcheck/`：早期一版「自建 Node 后端 + db.json」参考工程，**当前主路线不使用**，仅留档。
- 未配置 Supabase 时，数据存在浏览器本地（localStorage），仅当前设备当前浏览器可见，清缓存会清除。

## 一·五、两套页面（角色分流）

登录后按角色进入不同页面，互不可见对方入口：

| 角色 | 落地页面 | 内容 |
| --- | --- | --- |
| **未登录访客** | 公开落地页 `#/welcome` | 欢迎语「这里是心理测试网站」+ 登录 / 注册两个入口按钮，未登录无法进入测评与后台 |
| **管理员**（内置账号 Charlie / Charlie929） | 管理后台 `#/admin` | 登录后直达后台，查看全部用户测评结果；导航含首页、测评库、管理后台、设置 |
| **受测用户**（注册的普通账号） | 简洁测评页 `#/assess` | 无 Hero 与底部介绍，仅「心理测评」标题 + 量表卡片列表，选量表直接作答；导航只有「测评 / 我的记录」 |

- 未登录访问测评、后台、记录等任何地址，都会被弹回公开落地页。
- 当前内置管理员 `Charlie / Charlie929` 仅用于本地兜底；正式对外部署时，管理员账密应放到后端或云端保管，前端不保存明文（见后文「后端方案」）。
- 普通用户直接访问后台、设置、完整首页等地址会被自动重定向回简洁测评页。
- 作答完成后进入结果页，可「再测一份」或查看「我的记录」；管理员在后台查看全部用户的测评结果。

---

## 二、第一步：开通 Supabase 云端数据库（数据实时上云）

### 1. 注册并创建项目
1. 打开 https://supabase.com ，用邮箱或 GitHub 注册（免费版：500MB 数据库、5 万月活、1GB 存储；一周不活动项目会暂停）。
2. 新建一个项目，选离你近的区域，设好数据库密码，等待初始化完成。

### 2. 建两张表
进入项目左侧 **SQL Editor → New query**，粘贴执行：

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

### 3. 拿到公开密钥
1. 项目左侧 **Settings → API**。
2. 复制 **Project URL**（形如 `https://xxxx.supabase.co`）和 **anon / public key**（一长串公开匿名密钥）。

### 4. 填进网页（二选一）
- **方式 A（推荐，开箱即用）**：打开 `index.html`，找到顶部 `CLOUD_DEFAULT`，把 URL 和 anon key 填进对应两行：
  ```js
  const CLOUD_DEFAULT = { url: "https://xxxx.supabase.co", anonKey: "你的anon公钥" };
  ```
  提交到 GitHub 后，任何人打开页面都直连你的云端。
- **方式 B（临时填，仅本机生效）**：打开网页 → 进入「设置 / 云端存储设置」，粘贴 URL 与 anon key 保存。该配置只存在当前浏览器本地。

### 5. 访问放开（原型阶段）
Supabase 默认行级安全（RLS）会拦截匿名直连。原型可在 **Authentication → Policies** 对 `users`、`results` 关闭 RLS，或新增放开读写的策略。

> ⚠️ 安全提醒：anon key 本就会随网页公开，**正式上线前务必配置 RLS 鉴权策略**（用户只能读写自己的数据、管理员可读全部），并做好 HTTPS 与定期备份。

---

## 三、第二步：推送到 GitHub 并开启 Pages 托管

### 1. 在 GitHub 建仓库
1. 登录 GitHub，右上角 **+ → New repository**。
2. 起名（如 `mindcheck`），选 **Public** 或 Private，**不要**勾选初始化 README（避免与本地冲突），创建。

### 2. 本地推送
在本目录（含 `index.html`）执行（把 `<你的用户名>`、`<仓库名>` 换成实际值）：

```bash
git init -b main
git add -A
git commit -m "MindCheck 心理测评平台单文件版"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

> 若推送要求登录，建议用 **Personal Access Token** 作为密码（GitHub 已不支持账号密码推送）：GitHub → Settings → Developer settings → Personal access tokens 生成，勾选 `repo` 权限。

### 3. 开启 GitHub Pages 静态托管
1. 仓库 **Settings → Pages**。
2. **Source** 选 `Deploy from a branch`，Branch 选 `main`、目录选 `/ (root)`，保存。
3. 等 1–2 分钟，访问：
   `https://<你的用户名>.github.io/<仓库名>/`
   这就是对外的网页地址。后续每次 `git push`，Pages 会自动更新。

### 4. 可选：绑自己的域名
在 Pages 里填自定义域名并完成 DNS 解析；注意 Supabase 前端直连不受影响。

### 5. 怎么把网页分享给受测者
- 托管上线后，把对外地址（豆包托管链接 / GitHub Pages 地址 / 自有域名）直接发给对方即可，对方用浏览器打开就是公开落地页，注册登录后作答。
- 不需要安装任何客户端；手机、电脑浏览器都能访问。
- 若发到微信里，注意 `github.io` 链接不能作为小程序业务域名；普通聊天里直接打开网页不受影响。

### 6. 更换浏览器左上角图标（favicon）
- 当前图标是写在 `index.html` 头部的一段内联 SVG（蓝紫渐变 + 字母 M）。
- 换成自己的图片：把图标文件（建议 `icon.png`，64×64 或 32×32）放到页面同目录，把头部那行 `<link rel="icon" ...>` 改为：
  ```html
  <link rel="icon" href="icon.png" type="image/png">
  ```
- 想保留内联写法，也可把自己的 SVG 内容替换掉 `data:image/svg+xml,...` 里的图形；改完刷新浏览器（必要时清缓存）即可看到新图标。

---

## 四、验证数据是否实时上云

1. 用 Pages 地址打开网页，注册一个新账号，随便完成一份量表。
2. 回到 Supabase 项目 **Table Editor**：
   - `users` 表能看到刚注册的账号；
   - `results` 表能看到刚提交的测评记录（总分、分级、各维度得分、作答明细）。
3. 云端模式下把某个账号设为管理员：先在网页注册该账号，再到 Supabase SQL 执行（把 `你的账号` 换成实际用户名）：
   ```sql
   update users set role = 'admin' where username = '你的账号';
   ```
   之后该账号登录即进入后台，可看到全部用户的测评结果。本地兜底模式则使用内置管理员 `Charlie / Charlie929`。
4. 换另一台设备/浏览器登录同一账号，历史记录仍在——说明数据走的是云端而非本地。

---

## 五、数据表字段对照

| 表 | 字段 | 含义 |
| --- | --- | --- |
| users | id | 用户编号 |
| users | username | 登录账号（唯一） |
| users | pwd | 密码 SHA-256 加盐哈希 |
| users | role | `admin` / `user` |
| users | created_at | 注册时间 |
| results | id | 记录编号 |
| results | user_id | 所属用户 id |
| results | scale_id | 量表标识 |
| results | total | 总分（MBTI 为空） |
| results | mbti | MBTI 类型 |
| results | level | 分级结论 `{label,color,advice}` |
| results | dim_scores | 各维度得分 |
| results | answers | 作答明细 |
| results | created_at | 提交时间 |

## 六、内置量表（29 份）

- 临床：PHQ-9、GAD-7、SAS、SDS、PSS-10
- 精神专科：HAMD、HAMA、Y-BOCS、PSQI、IES-R、EAT-26、AUDIT-C、MBI、YMRS、BSS、PANSS、STAXI、SCL-90、BDI-II、躯体化量表、MDQ、HCL-32
- 人格：大五人格、MBTI 简化版
- 情绪关系：UCLA 孤独感、Rosenberg 自尊、社交焦虑、亲密关系体验、主观幸福感

## 七、后续多端

网页、以后的微信小程序 / 安卓 / Win 客户端都对接同一套 Supabase 接口：注册登录后保存返回的用户标识，后续请求带上；客户端与网页读到同一份云端数据。

> 备注：微信小程序 `web-view` 仅非个人主体可用，业务域名须为已 ICP 备案的 HTTPS 地址，`github.io` 不能配为业务域名；如要进小程序，需另备自有域名或原生重写。

## 七·五、桌面端（Win）与安卓端工程

| 端 | 工程目录 | 产物 | 说明 |
| --- | --- | --- | --- |
| Win 桌面端 | `desktop/`（Electron） | `release/MindCheck-Win.zip` | 绿色便携版，解压后双击 `MindCheck.exe` 运行，无需安装 |
| 安卓端 | `mobile/MindCheckApp/`（Cordova） | `release/MindCheck.apk` | 安卓安装包，Android 7.0（minSdk 24）及以上可安装 |

- 两端都把前端 `index.html` 打进本地包内，数据仍读写同一套 Supabase 云端；网页、Win、安卓读到同一份数据。
- **本地重新构建（Win）**：`cd desktop && npm install && npm run build:win`（需在 Windows 或装了 Wine 的环境出安装包；当前 Linux 环境产出的是未签名绿色解包版）。
- **本地重新构建（安卓）**：装好 JDK 17、Android SDK（platform 36、build-tools 36）、Gradle 8.11.1 后，`cd mobile/MindCheckApp && npx cordova build android`，APK 在 `platforms/android/app/build/outputs/apk/debug/`。
- **已知限制**：Win 包为未签名绿色版，首次运行 SmartScreen 可能提示“未知发布者”，点“仍要运行”即可；应用图标为 Electron 默认图标。安卓 APK 为 debug 签名，正式上架应用市场需另行生成 release 签名包。

## 八、免责

量表为自评简化版，用于初步筛查与自我了解，不能替代精神科医师面诊诊断；高风险结果请以专业机构诊疗为准。
