# OpenClaw Windows 一键安装工具

## MVP 状态：✅ 完成安装功能

---

## 项目结构

```
openclaw-windows-installer/
├── package.json      # Electron 项目配置
├── src/
│   ├── main.js      # 主进程 - 安装逻辑
│   ├── preload.js   # 通信桥接
│   └── index.html   # 安装界面
└── assets/          # 图标文件夹
```

---

## MVP 功能

| 功能 | 状态 |
|------|------|
| 检测 Node.js | ✅ |
| 从国内镜像安装 Node.js | ✅ |
| 安装 openclaw-cn | ✅ |
| 进度显示 | ✅ |
| 简洁 UI | ✅ |

---

## 安装流程

```
用户点击「一键安装」
        ↓
检测 Node.js (v22+)
        ↓
[无/版本低] → 下载 Node.js MSI (npmmirror.com)
        ↓
npm install -g openclaw-cn (npmmirror.com)
        ↓
✅ 完成
```

---

## 系统要求

- Windows 10 v1809+ / Windows 11
- 无需其他依赖

---

## 下一步

1. Windows 测试
2. 打包 .exe
