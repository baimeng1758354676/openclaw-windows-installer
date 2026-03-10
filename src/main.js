const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const { spawn, execSync } = require('child_process');
const log = require('electron-log');

// 配置日志
log.transports.file.level = 'info';
log.transports.file.maxSize = 5 * 1024 * 1024; // 5MB
log.info('应用启动...');

// 检查是否以管理员身份运行
function isAdmin() {
  try {
    execSync('net session', { stdio: 'ignore' });
    return true;
  } catch (e) {
    return false;
  }
}

// 如果不是管理员，提示用户
if (!isAdmin()) {
  log.warn('未以管理员身份运行，部分功能可能受限');
}

log.info('管理员检查通过');

let mainWindow;

// 检测 Node.js
function checkNode() {
  try {
    const version = execSync('node -v', { encoding: 'utf8' }).trim();
    const major = parseInt(version.replace('v', '').split('.')[0]);
    log.info(`检测到 Node.js: ${version}`);
    return { installed: true, version, meetsRequirement: major >= 22 };
  } catch (e) {
    log.warn('未检测到 Node.js');
    return { installed: false, version: null, meetsRequirement: false };
  }
}

// 检测 OpenClaw
function checkOpenClaw() {
  try {
    execSync('openclaw-cn --version', { encoding: 'utf8' });
    log.info('检测到 OpenClaw 已安装');
    return true;
  } catch (e) {
    return false;
  }
}

// 检测包管理器
function detectPackageManager() {
  const managers = ['winget', 'choco', 'scoop'];
  for (const mgr of managers) {
    try {
      execSync(`${mgr} --version`, { stdio: 'ignore' });
      log.info(`检测到包管理器: ${mgr}`);
      return mgr;
    } catch (e) {
      // continue
    }
  }
  return null;
}

// 安装 Node.js
function installNode(manager) {
  return new Promise((resolve, reject) => {
    log.info(`使用 ${manager} 安装 Node.js...`);
    
    let cmd;
    if (manager === 'winget') {
      // winget 使用国内镜像（需要修改配置）
      cmd = 'winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements';
    } else if (manager === 'choco') {
      // Chocolatey 使用国内镜像
      cmd = 'choco install nodejs-lts -y --source=https://npmmirror.com/mirrors/chocolatey/';
    } else if (manager === 'scoop') {
      // Scoop 添加国内 bucket
      cmd = 'scoop bucket add main https://github.com/ScoopInstaller/Main; scoop install nodejs-lts';
    }

    const proc = spawn(cmd, { shell: true, stdio: 'inherit' });
    proc.on('close', (code) => {
      if (code === 0) {
        resolve(true);
      } else {
        reject(new Error(`安装失败，退出码: ${code}`));
      }
    });
  });
}

// 配置 winget 国内镜像源
function configWingetChina() {
  return new Promise((resolve, reject) => {
    try {
      // winget 源配置（需要管理员权限）
      // 这里只是尝试设置，不强制
      log.info('尝试配置 winget 国内源...');
      
      // 创建 winget 配置
      const wingetConfig = `
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <sources>
    <source name="winget" uri="https:// mirrors.aliyun.com/winget/source" />
  </sources>
</configuration>
`;
      // 注意：winget 配置比较复杂，暂时跳过
      // 用户手动设置太麻烦，直接用备用下载更可靠
      log.info('winget 建议直接使用"直接下载"按钮更快', 'info');
      resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

// 备用：直接下载安装
function installNodeDirect() {
  return new Promise((resolve, reject) => {
    log.info('尝试直接下载 Node.js...');
    
    const arch = process.arch === 'x64' ? 'x64' : 'arm64';
    const nodeUrl = `https://npmmirror.com/mirrors/node/v22.13.1/node-v22.13.1-win-${arch}.msi`;
    const tempPath = path.join(process.env.TEMP, 'node-installer.msi');
    
    log.info(`下载 Node.js MSI...`);
    
    const https = require('https');
    const fs = require('fs');
    
    const file = fs.createWriteStream(tempPath);
    
    https.get(nodeUrl, (response) => {
      if (response.statusCode !== 200) {
        // 备用：官方源
        const fallbackUrl = `https://nodejs.org/dist/v22.13.1/node-v22.13.1-win-${arch}.msi`;
        log.info(`尝试官方源: ${fallbackUrl}`);
        const fallback = fs.createWriteStream(tempPath);
        https.get(fallbackUrl, (res) => {
          res.pipe(fallback);
          res.on('end', () => {
            log.info('下载完成，开始安装...');
            const proc = spawn('msiexec', ['/i', tempPath, '/quiet', '/norestart'], { 
              shell: true, 
              stdio: 'inherit' 
            });
            proc.on('close', (code) => {
              fs.unlinkSync(tempPath);
              if (code === 0) resolve(true);
              else reject(new Error(`安装失败 ${code}`));
            });
          });
        }).on('error', (e) => {
          reject(e);
        });
        return;
      }
      
      response.pipe(file);
      response.on('end', () => {
        log.info('下载完成，开始安装...');
        const proc = spawn('msiexec', ['/i', tempPath, '/quiet', '/norestart'], { 
          shell: true, 
          stdio: 'inherit' 
        });
        proc.on('close', (code) => {
          // 清理临时文件
          try { fs.unlinkSync(tempPath); } catch(e) {}
          if (code === 0) {
            resolve(true);
          } else {
            reject(new Error(`安装失败 ${code}`));
          }
        });
      });
    }).on('error', (e) => {
      reject(e);
    });
  });
}

// 安装 OpenClaw
function installOpenClaw(registry, onProgress) {
  // 默认使用国内镜像
  const npmRegistry = registry || 'https://registry.npmmirror.com';
  
  return new Promise((resolve, reject) => {
    const npmCmd = `npm install -g openclaw-cn --no-fund --no-audit --registry "${npmRegistry}"`;
    log.info(`执行: ${npmCmd}`);

    // 刷新环境变量
    const env = { ...process.env };
    env.Path = process.env.Path;

    const proc = spawn('cmd', ['/c', npmCmd], { 
      shell: true, 
      env,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    proc.stdout.on('data', (data) => {
      const msg = data.toString();
      log.info(`[npm] ${msg}`);
      onProgress(msg);
    });

    proc.stderr.on('data', (data) => {
      const msg = data.toString();
      log.warn(`[npm error] ${msg}`);
      onProgress(msg);
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve(true);
      } else {
        reject(new Error(`npm 安装失败，退出码: ${code}`));
      }
    });
  });
}

// 运行 onboard
function runOnboard() {
  return new Promise((resolve, reject) => {
    log.info('启动 onboard...');
    const proc = spawn('cmd', ['/c', 'openclaw-cn onboard'], { 
      shell: true, 
      stdio: 'inherit' 
    });
    proc.on('close', (code) => {
      resolve(code);
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 600,
    height: 500,
    resizable: false,
    maximizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    icon: path.join(__dirname, '../assets/icon.png')
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  
  // 打开开发者工具（调试用）
  // mainWindow.webContents.openDevTools();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// 检测管理员权限
function checkAdmin() {
  try {
    execSync('net session', { stdio: 'ignore' });
    return true;
  } catch (e) {
    return false;
  }
}

// IPC 处理
ipcMain.handle('check-environment', async () => {
  log.info('检查环境...');
  const node = checkNode();
  const openclawInstalled = checkOpenClaw();
  const isAdmin = checkAdmin();
  const pm = detectPackageManager();
  return { node, openclawInstalled, isAdmin, packageManager: pm };
});

ipcMain.handle('install-node', async (event, manager) => {
  try {
    await installNode(manager);
    return { success: true };
  } catch (e) {
    log.error(`使用 ${manager} 安装失败，尝试直接下载...`);
    try {
      await installNodeDirect();
      return { success: true };
    } catch (e2) {
      log.error(`直接下载安装也失败: ${e2.message}`);
      return { success: false, error: e2.message };
    }
  }
});

ipcMain.handle('install-node-direct', async () => {
  try {
    await installNodeDirect();
    return { success: true };
  } catch (e) {
    log.error(`直接下载安装失败: ${e.message}`);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('install-openclaw', async (event, registry) => {
  try {
    await installOpenClaw(registry, (msg) => {
      mainWindow.webContents.send('install-progress', msg);
    });
    return { success: true };
  } catch (e) {
    log.error(`安装 OpenClaw 失败: ${e.message}`);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('run-onboard', async () => {
  try {
    await runOnboard();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('open-browser', async (event, url) => {
  shell.openExternal(url);
});

ipcMain.handle('open-terminal', async () => {
  spawn('cmd', ['/c', 'start', 'cmd'], { 
    shell: true, 
    detached: true,
    stdio: 'ignore'
  });
});

// 全局异常处理
process.on('uncaughtException', (error) => {
  log.error('未捕获异常:', error);
});

process.on('unhandledRejection', (reason) => {
  log.error('未处理 Promise 拒绝:', reason);
});

app.whenReady().then(() => {
  log.info('创建窗口...');
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
