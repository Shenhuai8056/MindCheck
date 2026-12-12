// MindCheck 桌面端主进程（Electron）
const { app, BrowserWindow, shell } = require("electron");
const path = require("path");

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: "MindCheck 心理测评",
    icon: path.join(__dirname, "app", "assets", "icons", "icon.ico"),
    backgroundColor: "#f5f5f7",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  // 加载本地前端页面；如需始终使用线上最新版，可改为 win.loadURL("https://你的线上地址")
  win.loadFile(path.join(__dirname, "app", "index.html"));
  // 外链在系统浏览器打开
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
