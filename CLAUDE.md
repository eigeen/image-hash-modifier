# CLAUDE.md

本文件为 Claude Code (claude.ai/code) 在此代码库中工作时提供指导。

## 项目概述

这是一个**纯前端图片哈希修改器**工具，对本地图片进行最小化、可控的修改来改变文件哈希值，同时保持视觉质量。应用程序完全在浏览器中运行，无需服务器依赖。

**核心功能：**

- 通过元数据块插入（iTXt/tEXt）修改 PNG 哈希
- 通过段插入（COM/APP1）修改 JPEG 哈希
- 使用浏览器原生 SubtleCrypto 计算 SHA-256 哈希
- Web Worker 处理避免 UI 阻塞
- 完全离线功能

## 开发命令

**主要命令：**

- `bun dev` - 启动开发服务器（Vite）
- `bun build` - **始终使用此命令验证代码**（TypeScript 检查 + Vite 构建）
- `bun preview` - 预览构建的静态文件

**关键：** 按照项目指令要求，始终运行 `bun run build` 检查代码。

## 技术栈与架构

**框架：** Vue 3.6+ 配合 Composition API (`<script setup>`)
**构建：** Vite 7.x + TypeScript（严格模式）
**样式：** Tailwind CSS v4 + daisyUI 5.x
**包管理器：** Bun（通过 Git Bash 在 Windows 环境中使用）

**核心架构：**

```
src/
├── components/     # Vue 组件（PascalCase 命名）
├── lib/           # 核心业务逻辑和工具函数
├── types/         # TypeScript 类型定义
├── workers/       # Web Worker 二进制处理
└── styles/        # 全局样式
```

## 代码规范

**命名规范：**

- 函数：`camelCase`（如 handleFileSelect, validateFile）
- 常量：`SCREAMING_SNAKE_CASE`（如 MAX_FILE_SIZE, SUPPORTED_TYPES）
- 类型：`PascalCase`（如 Strategy, ProcessRequest）
- 文件：`camelCase`（如 appState.ts, processorClient.ts）

**TypeScript：** 严格模式，启用 `noUnusedLocals`、`noUnusedParameters`

**错误信息：** 使用中文文本（如 '文件不是合法 PNG'）

**状态管理：** 通过 `src/lib/appState.ts` 全局响应式状态

## 核心处理逻辑

**PNG 处理 (`src/lib/png.ts`)：**

- 通过签名验证检测 PNG
- 在 IEND 块前插入自定义块（iTXt）
- 计算 CRC32 校验和确保块完整性

**JPEG 处理 (`src/lib/jpeg.ts`)：**

- 解析 JPEG 段结构
- 在 SOS 前插入元数据段（COM/APP1）
- 维护图像压缩数据完整性

**Web Worker (`src/workers/processor.ts`)：**

- 处理二进制解析和修改
- 防止处理过程中 UI 线程阻塞
- 向主线程返回修改后的 ArrayBuffer

## 性能要求

- 目标处理时间：中等分辨率图像 < 50ms
- 文件大小限制：最大 50MB
- UI 必须保持响应（通过 Web Worker 实现）
- 浏览器兼容性：现代浏览器（最新 2 个主要版本）

## 安全与隐私

- **完全离线操作** - 无服务器通信
- 所有处理都在浏览器内存中进行
- 不提取敏感元数据（如 EXIF 位置数据）
- 文件从不离开用户设备
