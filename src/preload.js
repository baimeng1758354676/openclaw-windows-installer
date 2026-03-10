const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // 检查环境
  checkEnvironment: () => ipcRenderer.invoke('check-environment'),
  
  // 直接下载安装 Node.js
  installNodeDirect: () => ipcRenderer.invoke('install-node-direct'),
  
  // 安装 OpenClaw
  installOpenClaw: (registry) => ipcRenderer.invoke('install-openclaw', registry),
  
  // 运行 onboard
  runOnboard: () => ipcRenderer.invoke('run-onboard'),
  
  // 打开浏览器
  openBrowser: (url) => ipcRenderer.invoke('open-browser', url),
  
  // 打开终端
  openTerminal: () => ipcRenderer.invoke('open-terminal'),
  
  // 监听安装进度
  onProgress: (callback) => {
    ipcRenderer.on('install-progress', (event, msg) => callback(msg));
  }
});
