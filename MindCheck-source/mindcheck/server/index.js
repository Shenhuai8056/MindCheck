// ============================================================
// MindCheck 自建后端服务（Node 原生 http，零第三方依赖）
// 运行：node server/index.js   环境变量 PORT 可改端口，默认 3000
// 数据持久化：server/data/db.json（可后续替换为 MySQL/SQLite）
// ============================================================
const http = require("http");                 // 内置 HTTP 服务
const fs = require("fs");                     // 读写本地数据文件
const path = require("path");                 // 路径拼接
const crypto = require("crypto");             // 密码哈希与 token 生成

const PORT = process.env.PORT || 3000;        // 服务端口
const DATA_DIR = path.join(__dirname, "data");// 数据目录
const DB_FILE = path.join(DATA_DIR, "db.json"); // 数据库文件
const TOKEN_TTL = 7 * 24 * 3600 * 1000;      // 登录令牌有效期 7 天
const WEB_DIR = path.join(__dirname, "..", "web"); // 前端静态页面目录

// ---------- 数据层：读取 / 落库 ----------
let db = { users: [], records: [], counter: 1, tokens: {} };

function loadDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try { db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch (e) { db = { users: [], records: [], counter: 1, tokens: {} }; }
  }
  ensureAdmin(); // 保证管理员账号存在
  saveDb();
}

function saveDb() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); // 同步落盘，低并发场景足够
}

// 预置管理员：Charlie / Charlie929（若旧库有 admin 角色但用户名不符则替换）
function ensureAdmin() {
  const old = db.users.find(u => u.role === "admin");
  if (old && old.username !== "Charlie") {
    db.users = db.users.filter(u => u.role !== "admin");
  }
  if (!db.users.find(u => u.role === "admin")) {
    db.users.push({ id: db.counter++, username: "Charlie", pwd: hashPwd("Charlie929"), role: "admin", createdAt: Date.now() });
  }
}

// ---------- 密码哈希：scrypt 加盐，不存明文 ----------
function hashPwd(password, salt) {
  salt = salt || crypto.randomBytes(16).toString("hex"); // 每次随机盐
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return salt + ":" + hash; // 存储格式 盐:哈希
}
function verifyPwd(password, stored) {
  const [salt, hash] = stored.split(":");
  const check = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(check, "hex"));
}

// ---------- 令牌签发 / 校验 ----------
function issueToken(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  db.tokens[token] = { userId, exp: Date.now() + TOKEN_TTL };
  saveDb();
  return token;
}
function getUserByToken(req) {
  const auth = req.headers["authorization"] || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const rec = db.tokens[token];
  if (!rec || rec.exp < Date.now()) return null;
  return db.users.find(u => u.id === rec.userId) || null;
}

// ---------- 工具：读 JSON body ----------
function readBody(req) {
  return new Promise(resolve => {
    let raw = "";
    req.on("data", c => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(raw || "{}")); } catch (e) { resolve({}); } });
  });
}

function sendJson(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" });
  res.end(JSON.stringify(obj));
}

// 脱敏用户对象（不下发密码）
function publicUser(u) { return { id: u.id, username: u.username, role: u.role, createdAt: u.createdAt }; }

// ---------- 业务接口 ----------
const routes = {
  // 注册
  "POST /api/register": async (req, res) => {
    const { username, password } = await readBody(req);
    const name = String(username || "").trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return sendJson(res, 400, { ok: false, msg: "账号需为 3-20 位字母、数字或下划线" });
    if (!password || String(password).length < 6) return sendJson(res, 400, { ok: false, msg: "密码至少 6 位" });
    if (db.users.find(u => u.username === name)) return sendJson(res, 409, { ok: false, msg: "该账号已被注册" });
    const user = { id: db.counter++, username: name, pwd: hashPwd(String(password)), role: "user", createdAt: Date.now() };
    db.users.push(user); saveDb();
    const token = issueToken(user.id);
    sendJson(res, 200, { ok: true, token, user: publicUser(user) });
  },

  // 登录
  "POST /api/login": async (req, res) => {
    const { username, password } = await readBody(req);
    const user = db.users.find(u => u.username === String(username || "").trim());
    if (!user) return sendJson(res, 404, { ok: false, msg: "账号不存在，请先注册" });
    if (!verifyPwd(String(password || ""), user.pwd)) return sendJson(res, 401, { ok: false, msg: "密码不正确" });
    const token = issueToken(user.id);
    sendJson(res, 200, { ok: true, token, user: publicUser(user) });
  },

  // 当前登录用户
  "GET /api/me": async (req, res) => {
    const user = getUserByToken(req);
    if (!user) return sendJson(res, 401, { ok: false, msg: "未登录或登录已过期" });
    sendJson(res, 200, { ok: true, user: publicUser(user) });
  },

  // 提交测评记录（结果上传落库）
  "POST /api/records": async (req, res) => {
    const user = getUserByToken(req);
    if (!user) return sendJson(res, 401, { ok: false, msg: "请先登录" });
    const body = await readBody(req);
    if (!body.scaleId) return sendJson(res, 400, { ok: false, msg: "缺少量表标识" });
    const record = {
      id: db.counter++,
      userId: user.id,
      scaleId: body.scaleId,
      total: body.total ?? null,
      mbti: body.mbti || null,
      level: body.level || null,
      dimScores: body.dimScores || {},
      answers: body.answers || [],
      createdAt: Date.now()
    };
    db.records.push(record); saveDb();
    sendJson(res, 200, { ok: true, record });
  },

  // 我的测评记录
  "GET /api/records/mine": async (req, res) => {
    const user = getUserByToken(req);
    if (!user) return sendJson(res, 401, { ok: false, msg: "请先登录" });
    const list = db.records.filter(r => r.userId === user.id).sort((a, b) => b.createdAt - a.createdAt);
    sendJson(res, 200, { ok: true, records: list });
  },

  // 后台：全部用户（仅管理员）
  "GET /api/admin/users": async (req, res) => {
    const user = getUserByToken(req);
    if (!user || user.role !== "admin") return sendJson(res, 403, { ok: false, msg: "仅管理员可访问" });
    const list = db.users.map(u => ({ ...publicUser(u), count: db.records.filter(r => r.userId === u.id).length }));
    sendJson(res, 200, { ok: true, users: list });
  },

  // 后台：全部测评记录（仅管理员）
  "GET /api/admin/records": async (req, res) => {
    const user = getUserByToken(req);
    if (!user || user.role !== "admin") return sendJson(res, 403, { ok: false, msg: "仅管理员可访问" });
    const list = db.records.slice().sort((a, b) => b.createdAt - a.createdAt);
    sendJson(res, 200, { ok: true, records: list });
  }
};

// 取单条记录（本人或管理员可读）
async function getRecord(req, res, id) {
  const user = getUserByToken(req);
  if (!user) return sendJson(res, 401, { ok: false, msg: "请先登录" });
  const rec = db.records.find(r => r.id === Number(id));
  if (!rec) return sendJson(res, 404, { ok: false, msg: "记录不存在" });
  if (rec.userId !== user.id && user.role !== "admin") return sendJson(res, 403, { ok: false, msg: "无权查看" });
  sendJson(res, 200, { ok: true, record: rec });
}

// ---------- 静态页面托管 ----------
function serveStatic(res, urlPath) {
  let filePath = path.join(WEB_DIR, urlPath === "/" ? "index.html" : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(WEB_DIR, "index.html");
  const ext = path.extname(filePath);
  const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" }[ext] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": mime });
  res.end(fs.readFileSync(filePath));
}

// ---------- 服务入口 ----------
const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return sendJson(res, 204, {});
  const url = new URL(req.url, `http://${req.headers.host}`);
  const key = `${req.method} ${url.pathname}`;

  if (routes[key]) return routes[key](req, res);      // 命中 API 路由
  if (req.method === "GET" && /^\/api\/records\/\d+$/.test(url.pathname)) {
    return getRecord(req, res, Number(url.pathname.split("/")[3]));
  }
  if (url.pathname.startsWith("/api/")) return sendJson(res, 404, { ok: false, msg: "接口不存在" });
  serveStatic(res, url.pathname);                      // 其余返回前端页面
});

loadDb();
server.listen(PORT, () => {
  console.log(`MindCheck 后端已启动: http://0.0.0.0:${PORT}`);
  console.log(`管理员账号: Charlie / Charlie929`);
});
