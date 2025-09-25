# 项目计划（PLAN）

## 1. 项目概述
- 目标：提供一个纯前端（离线可用）的图片哈希扰动工具。用户选择本地图片（不上传），前端对图片进行“极小且可控”的修改，使保存后的文件哈希（如 SHA-256）与原文件不同，但视觉画质保持不变。
- 范围：首期支持 PNG 与 JPEG（JPG）；保留图片视觉一致性，优先通过元数据或格式层面变更实现；必要时提供“最小像素扰动”选项（默认关闭）。
- 交互：用户选择文件 → 预览与选项 → 一键处理 → 下载修改后的图片 → 展示前后哈希。

## 2. 原则与非功能需求
- 完全前端：不依赖服务器，所有处理在浏览器内完成。
- 视觉等效：默认不改变像素内容（PNG 插入非关键块；JPEG 插入 APP/COM 段）。
- 可控扰动：提供多个扰动策略，确保至少一种在当前图片上有效。
- 隐私安全：不读取除必要数据外的敏感信息；不网络传输。
- 性能：单张图片处理目标 < 50ms（中等分辨率；取决于设备），UI 不卡顿（Web Worker）。
- 兼容性：现代浏览器（Chromium/Firefox/Safari 最新两个大版本）。

## 3. 用户流程（Use Flow）
1) 拖拽或点击选择图片（多选支持 v1.1）。
2) 显示文件信息与预览；展示原始哈希（至少 SHA-256）。
3) 选择扰动策略：
   - PNG：插入 `iTXt`/`tEXt`/自定义非关键可复制 chunk。
   - JPEG：插入 `COM` 或 `APP1/APP13` 段，写入随机 payload。
   - 备用：最小像素 LSB 扰动（仅当用户勾选）。
4) 点击“生成”，得到修改后的 `Blob`；展示新哈希与差异结果。
5) 下载按钮保存为同名或追加后缀（如 `_modified`）。

## 4. 功能清单（v1.0）
- 文件读取与预览（支持 PNG/JPEG，其他格式灰显）。
- 原图哈希计算（浏览器 `SubtleCrypto`：SHA-256；后续可扩展 MD5/SHA-1，仅展示用）。
- PNG 元数据扰动：
  - 插入 `iTXt` 或 `tEXt` chunk，或自定义安全可复制 chunk（类型名含小写）。
  - 自动计算并写入 CRC32。
  - 位置：`IEND` 之前（常规做法）。
- JPEG 元数据扰动：
  - 插入 `COM` 段（0xFFFE）或 `APP1`（0xFFE1）等应用段。
  - 正确设置段长度（大端 2 字节），不改动压缩图像数据（SOS 后内容）。
- 处理后哈希计算与展示；下载修改后文件。
- UI：daisyUI + Tailwind CSS v4 主题；Vue 3.6+ 组件化。

## 5. 技术栈与依赖
- 框架：Vue 3.6+（SFC）、Vite（已存在配置）、Bun 作为包管理/运行时。
- 样式：Tailwind CSS v4、daisyUI（组件样式）。
- 工具：
  - 哈希：`crypto.subtle.digest('SHA-256', ArrayBuffer)`。
  - CRC32：内置轻量实现或引入小型 CRC32 包（可增改 bun 依赖）。
  - 文件保存：原生 `a[download]`，无需额外库。
  - Web Worker：用于二进制解析与 CRC 计算，避免阻塞 UI。

备注：尽量减少依赖。若引入包，需审慎评估体积与浏览器兼容。

## 6. 方案细节
### 6.1 PNG 扰动方案
- PNG 结构：`[8B 署名] + {chunk}...`，chunk = `[length(4) | type(4) | data(length) | crc(4)]`。
- 目标：插入非关键（ancillary）且安全可复制（safe-to-copy）的 chunk：类型名小写表示 safe-to-copy。
- 建议类型：`iTXt`（国际文本，UTF-8）或自定义如 `ruSt`（示例，首字母小写表示 ancillary，第四位小写表示 safe-to-copy）。为通用性优先 `iTXt`/`tEXt`。
- 插入位置：`IEND` 前，保持其他顺序不变。
- 数据内容：随机字节/UUID/时间戳+随机盐（长度 16~64B 即可）。
- 校验：计算 `CRC32(type + data)` 填入末尾。
- 结果：像素不变，渲染不受影响，文件哈希改变。

实现步骤（伪代码）：
- 解析签名与 chunk 边界，记录 `IEND` 索引。
- 构造新 chunk：
  - `type = 'iTXt'`（或自定义），`data = randomBytes(N)`；
  - `length = data.length`；
  - `crc = crc32(typeBytes + data)`；
- 新文件：`signature + existingChunks(before IEND) + newChunk + IEND`。

### 6.2 JPEG 扰动方案
- JPEG 结构：`SOI(FFD8)` → 多个段（`FF + marker + [len + payload]`）→ `SOS`（扫描数据开始）→ 压缩图像数据 → `EOI(FFD9)`。
- 目标：在 `SOS` 之前插入元数据段（推荐 `COM` 或 `APP1`）。
- 插入位置：在第一个非 `SOI` 段之后，或紧跟已有 APP/COM 段之后，确保在 `SOS` 前。
- 段格式：`FF FE`（COM）或 `FF E1`（APP1），随后 2 字节长度（包含长度字段自身），再跟 payload。
- 数据内容：随机字节/文本（如 `Modified-By:image-hash-modifier:<nonce>`）。
- 注意：不需要 CRC。不要改动 `SOS` 之后的扫描数据，否则会影响画质或解码失败。

实现步骤（伪代码）：
- 验证 SOI；顺序遍历段直到遇到 `SOS`（`FFDA`）。
- 记录可插入位置（通常最后一个 APP/COM 段之后）。
- 构造 `COM` 段：
  - `marker = 0xFFFE`；`payload = randomBytes(N)`；
  - `len = payload.length + 2`，写入大端长度；
- 新文件：`SOI + existingSegments(before insert) + COM + remainingSegments`。

### 6.3 最小像素扰动（可选，默认关闭）
- 不建议用于 JPEG：需要重编码（`toDataURL('image/jpeg')`），全图数据改变较大。
- 可作为 PNG 的兜底：通过 Canvas 读取像素，修改一个像素的最低有效位（LSB），保持视觉不可见，然后以 PNG 编码导出。但这也会重编码，体积和哈希变化可控但非最优。
- v1.0 默认仅通过元数据（无重编码）。

### 6.4 哈希与对比
- 基础：SHA-256（浏览器原生）。如需 MD5/SHA-1，考虑引入轻量实现，仅展示用途。
- 展示：前后哈希、文件大小变化、是否插入成功。可选显示解析结果（开发模式）。

### 6.5 并发与性能
- 采用 Web Worker 处理：
  - 解析原图二进制、插入元数据、CRC32 计算、输出新 `ArrayBuffer`。
  - 主线程仅负责 UI/预览与下载。
- 大图策略：流式不易在浏览器实现，暂以整缓冲区处理；后续可调研 `ReadableStream`/`transform`。

## 7. 架构与目录
- 目录建议：
  - `src/components/`：`Uploader.vue`、`Preview.vue`、`Options.vue`、`HashPanel.vue`、`ActionBar.vue`
  - `src/lib/`：`png.ts`、`jpeg.ts`、`hash.ts`、`random.ts`、`blob.ts`
  - `src/workers/`：`processor.ts`（统一入口，按类型分发）
  - `src/styles/`：Tailwind 配置与全局样式
  - `src/main.ts`、`src/App.vue`

- 模块职责：
  - `png.ts`：
    - `isPng(buf: ArrayBuffer): boolean`
    - `insertChunk(buf, type: string, data: Uint8Array): ArrayBuffer`
  - `jpeg.ts`：
    - `isJpeg(buf: ArrayBuffer): boolean`
    - `insertSegment(buf, marker: 0xFFFE | 0xFFE1, payload: Uint8Array): ArrayBuffer`
  - `hash.ts`：`sha256(buf: ArrayBuffer): Promise<string>`
  - `random.ts`：`randomBytes(n: number): Uint8Array`（使用 `crypto.getRandomValues`）
  - `blob.ts`：`download(blob: Blob, filename: string)`
  - `processor.ts`（Worker）：根据 MIME/魔数选择 PNG/JPEG 路径，返回新 `ArrayBuffer`。

## 8. UI 与交互
- daisyUI 组件：
  - 上传区（`file input` + 拖拽）、卡片布局、按钮组、通知（处理成功/失败）。
- 选项：
  - PNG：chunk 类型（`iTXt` 默认）、随机大小范围（16~64B）。
  - JPEG：段类型（`COM` 默认）、payload 长度（16~64B）。
  - 兜底开关：启用“像素 LSB 扰动”。
- 状态展示：原/新哈希、文件大小对比、策略名称、处理耗时。

## 9. 开发计划与里程碑
- M1：项目骨架与样式
  - 集成 Tailwind v4 + daisyUI；完成基础页面与上传/预览。
- M2：哈希面板与 Worker 架构
  - `sha256` 实现；Worker 消息协议（传入 ArrayBuffer、策略、参数）。
- M3：PNG 插入
  - 解析 + `iTXt` 插入 + CRC32；单元测试（对解析与 CRC 计算）。
- M4：JPEG 插入
  - 段解析 + `COM` 插入；各类 JPEG 样本覆盖（含已有 APP 段）。
- M5：兜底策略与错误处理
  - 可选像素扰动（仅 PNG）；错误提示与回退策略。
- M6：打包与发布
  - Bun/Vite 打包；本地离线验证与尺寸检查（< 200KB 运行时代码为佳）。

## 10. Bun 脚本与开发命令
- `bun dev`：本地开发（Vite）。
- `bun build`：构建产物。
- `bun preview`：本地预览静态产物。
- 可新增：`bun test`（如添加单元测试，使用 `vitest`）。

## 11. 验收标准
- PNG/JPEG 样本均可成功插入元数据，下载后可正常显示。
- 同一图片多次处理生成不同哈希（随机性生效）。
- 默认策略不改变像素数据（通过仅插入元数据实现）。
- 性能满足：中等分辨率处理 < 50ms（常见设备）。
- UI 直观、操作流畅、无网络请求。

## 12. 风险与应对
- JPEG 变体复杂：个别文件可能有非常规段顺序。
  - 对策：稳健遍历，严格在 `SOS` 前插入；保留原顺序与所有未知段。
- PNG CRC 计算错误导致无法打开。
  - 对策：单元测试覆盖 CRC 与样例文件；失败时回退不保存。
- 依赖体积过大：
  - 对策：能手写则手写（CRC32），慎用大库。

## 13. 后续扩展（v1.1+）
- 批量处理与拖拽文件夹。
- 支持 WebP（容器 RIFF；可插入 `ANIM` 外的自定义 chunk）。
- 更多哈希算法选择与对比。
- 策略链（可叠加多策略以生成家族哈希）。
- PWA 支持与离线安装。

---

附：关键函数签名草案（TypeScript）

```ts
// src/lib/png.ts
export function isPng(buf: ArrayBuffer): boolean
export function insertChunk(
  buf: ArrayBuffer,
  type: string, // e.g., 'iTXt'
  data: Uint8Array
): ArrayBuffer

// src/lib/jpeg.ts
export function isJpeg(buf: ArrayBuffer): boolean
export function insertSegment(
  buf: ArrayBuffer,
  marker: 0xfffe | 0xffe1, // COM | APP1
  payload: Uint8Array
): ArrayBuffer

// src/lib/hash.ts
export async function sha256(buf: ArrayBuffer): Promise<string>

// src/lib/random.ts
export function randomBytes(n: number): Uint8Array

// src/workers/processor.ts
export type Strategy =
  | { kind: 'png-metadata'; type?: 'iTXt' | 'tEXt'; size?: number }
  | { kind: 'jpeg-metadata'; marker?: 'COM' | 'APP1'; size?: number }
  | { kind: 'fallback-pixel'; enabled: boolean }

export interface ProcessRequest {
  file: ArrayBuffer
  filename: string
  strategy: Strategy
}

export interface ProcessResult {
  ok: true
  file: ArrayBuffer
  strategyUsed: string
  elapsedMs: number
} | {
  ok: false
  error: string
}
```

