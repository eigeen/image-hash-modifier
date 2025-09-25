// 图像处理 Worker 主文件
// 负责在后台线程中处理图像文件的哈希修改操作

import { insertSegment, isJpeg } from '../lib/jpeg'
import { insertChunk, isPng } from '../lib/png'
import { randomBytes } from '../lib/random'
import { sha256 } from '../lib/hash'
import { createLogger } from '../lib/logger'
import type {
  ProcessRequest,
  ProcessResult,
  Strategy,
  WorkerRequestMessage,
  WorkerResponseMessage,
} from '../types/processor'

// Worker 上下文引用
const ctx = self as any
// 文本编码器，用于处理字符串到字节的转换
const encoder = new TextEncoder()
// 用于标识我们插入的元数据的固定前缀
const HEADER_TEXT_PREFIX = 'image-hash-modifier::'
// Worker 中的日志记录器实例
const logger = createLogger({ enablePersistence: false })

/**
 * Worker 消息处理器
 * 接收主线程发送的处理请求，执行图像哈希修改操作
 */
ctx.onmessage = async (event: MessageEvent<WorkerRequestMessage>) => {
  const { id, request } = event.data
  const started = performance.now()

  try {
    logger.info('开始处理图像文件', {
      文件名: request.filename,
      文件大小: request.file.byteLength,
      策略: request.strategy.kind,
    })

    // 计算原始文件的 SHA-256 哈希值
    const originalHash = await sha256(request.file)
    logger.debug('计算原始文件哈希完成', { 原始哈希: originalHash })

    // 执行文件处理逻辑
    const result = await processFile(request, originalHash, started)

    const response: WorkerResponseMessage = {
      id,
      result,
    }

    // 如果处理成功，使用 Transferable Objects 优化传输性能
    const transfer: Transferable[] = []
    if (response.result.ok) {
      transfer.push(response.result.file)
    }

    logger.info('文件处理完成', {
      成功: result.ok,
      耗时ms: performance.now() - started,
    })

    ctx.postMessage(response, transfer)
  } catch (error) {
    // 统一错误处理，确保主线程能收到错误信息
    const message = error instanceof Error ? error.message : String(error)
    logger.error('文件处理失败', error as Error, {
      文件名: request.filename,
      策略: request.strategy.kind,
      耗时ms: performance.now() - started,
    })

    const response: WorkerResponseMessage = {
      id,
      result: {
        ok: false,
        error: message,
      },
    }
    ctx.postMessage(response)
  }
}

/**
 * 核心文件处理函数
 * 根据文件类型和用户选择的策略，执行相应的哈希修改操作
 *
 * @param request - 包含文件数据和策略配置的请求对象
 * @param originalHash - 原始文件的 SHA-256 哈希值
 * @param started - 处理开始时间戳，用于计算耗时
 * @returns Promise<ProcessResult> - 处理结果
 */
async function processFile(
  request: ProcessRequest,
  originalHash: string,
  started: number,
): Promise<ProcessResult> {
  const fileBuffer = request.file

  // 根据文件类型自动选择或验证用户指定的策略
  const strategy = chooseStrategy(fileBuffer, request.strategy)
  logger.debug('策略选择结果', { 选择的策略: strategy?.kind })

  if (!strategy) {
    logger.warn('未找到适用的扰动策略', {
      文件大小: fileBuffer.byteLength,
      请求策略: request.strategy.kind,
    })
    return {
      ok: false,
      error: '未找到适用的扰动策略',
      originalHash,
    }
  }

  // PNG 文件处理：插入 iTXt 或 tEXt 元数据块
  if (strategy.kind === 'png-metadata') {
    if (!isPng(fileBuffer)) {
      return {
        ok: false,
        error: '文件类型不是 PNG，无法使用 PNG 元数据策略',
        originalHash,
      }
    }

    // 使用配置的块类型，默认为 iTXt（支持国际化文本）
    const type = strategy.type ?? 'iTXt'
    const size = strategy.size ?? 32

    // 构建相应格式的载荷数据
    const payload =
      type === 'iTXt' ? buildITXtPayload(size) : buildTEXtPayload(size)

    // 在 IEND 块之前插入新的数据块
    const modifiedBuffer = insertChunk(fileBuffer, type, payload)

    // 计算修改后文件的哈希值
    const modifiedHash = await sha256(modifiedBuffer)
    logger.debug('PNG 处理完成', {
      块类型: type,
      载荷长度: payload.length,
      原始哈希: originalHash.slice(0, 16) + '...',
      修改后哈希: modifiedHash.slice(0, 16) + '...',
    })

    return {
      ok: true,
      file: modifiedBuffer,
      strategyUsed: 'png:' + type,
      elapsedMs: performance.now() - started,
      originalHash,
      modifiedHash,
      metadata: {
        chunkType: type,
        payloadLength: payload.length,
      },
    }
  }

  // JPEG 文件处理：插入 COM 或 APP1 段
  if (strategy.kind === 'jpeg-metadata') {
    if (!isJpeg(fileBuffer)) {
      return {
        ok: false,
        error: '文件类型不是 JPEG，无法使用 JPEG 段策略',
        originalHash,
      }
    }

    // 根据配置选择段标记：COM 段用于注释，APP1 段用于应用数据
    const marker = strategy.marker === 'APP1' ? 0xffe1 : 0xfffe
    const size = strategy.size ?? 32

    // 构建 JPEG 段的载荷数据
    const payload = buildJpegPayload(size)

    // 在扫描数据开始之前插入新段
    const modifiedBuffer = insertSegment(fileBuffer, marker, payload)

    // 计算修改后文件的哈希值
    const modifiedHash = await sha256(modifiedBuffer)
    const strategyName = marker === 0xfffe ? 'jpeg:COM' : 'jpeg:APP1'
    logger.debug('JPEG 处理完成', {
      段类型: strategyName,
      载荷长度: payload.length,
      原始哈希: originalHash.slice(0, 16) + '...',
      修改后哈希: modifiedHash.slice(0, 16) + '...',
    })

    return {
      ok: true,
      file: modifiedBuffer,
      strategyUsed: strategyName,
      elapsedMs: performance.now() - started,
      originalHash,
      modifiedHash,
      metadata: {
        marker,
        payloadLength: payload.length,
      },
    }
  }

  return {
    ok: false,
    error: '像素兜底扰动暂未实现',
    originalHash,
  }
}

/**
 * 策略选择函数
 * 根据文件类型和用户请求，选择最合适的哈希修改策略
 *
 * @param fileBuffer - 文件的二进制数据
 * @param requested - 用户请求的策略配置
 * @returns Strategy | null - 选择的策略，如果无适用策略则返回 null
 */
function chooseStrategy(
  fileBuffer: ArrayBuffer,
  requested: Strategy,
): Strategy | null {
  // PNG 文件：优先使用元数据策略，保持像素完整性
  if (isPng(fileBuffer)) {
    if (
      requested.kind === 'png-metadata' ||
      requested.kind === 'fallback-pixel'
    ) {
      return requested
    }
    return { kind: 'png-metadata' }
  }

  // JPEG 文件：优先使用段注入策略，避开图像数据
  if (isJpeg(fileBuffer)) {
    if (
      requested.kind === 'jpeg-metadata' ||
      requested.kind === 'fallback-pixel'
    ) {
      return requested
    }
    return { kind: 'jpeg-metadata' }
  }

  // 不支持的文件格式
  return null
}

/**
 * 构建 JPEG 段的载荷数据
 * 创建包含随机字符串的文本数据，用于改变文件哈希
 *
 * @param size - 期望的载荷大小（字节）
 * @returns Uint8Array - 编码后的载荷数据
 */
function buildJpegPayload(size: number): Uint8Array {
  const randomHex = toHex(randomBytes(Math.max(8, size)))
  const text = HEADER_TEXT_PREFIX + randomHex
  return encoder.encode(text)
}

/**
 * 构建 PNG iTXt 块的载荷数据
 * iTXt 块支持国际化文本，格式复杂但兼容性好
 * 格式：关键字\0压缩标志\0压缩方法\0语言标签\0翻译关键字\0文本
 *
 * @param size - 期望的随机数据大小（字节）
 * @returns Uint8Array - 符合 PNG iTXt 规范的载荷数据
 */
function buildITXtPayload(size: number): Uint8Array {
  const keyword = encoder.encode('ImageHashModifier')
  const randomHex = toHex(randomBytes(Math.max(8, size)))
  const timestamp = new Date().toISOString()
  const text = encoder.encode('nonce=' + randomHex + ';ts=' + timestamp)

  // 构建 iTXt 载荷：关键字 + 分隔符 + 压缩标志 + 压缩方法 + 语言标签 + 翻译关键字 + 文本
  const payload = new Uint8Array(keyword.length + 5 + text.length)
  let offset = 0

  // 关键字
  payload.set(keyword, offset)
  offset += keyword.length

  // 分隔符
  payload[offset++] = 0
  // 压缩标志（0=未压缩）
  payload[offset++] = 0
  // 压缩方法（0=deflate，仅当压缩标志=1时有效）
  payload[offset++] = 0
  // 语言标签（空，以0结尾）
  payload[offset++] = 0
  // 翻译关键字（空，以0结尾）
  payload[offset++] = 0

  // 文本数据
  payload.set(text, offset)
  return payload
}

/**
 * 构建 PNG tEXt 块的载荷数据
 * tEXt 块是简单的文本块，格式为：关键字\0文本
 *
 * @param size - 期望的随机数据大小（字节）
 * @returns Uint8Array - 符合 PNG tEXt 规范的载荷数据
 */
function buildTEXtPayload(size: number): Uint8Array {
  const keyword = encoder.encode('ImageHashModifier')
  const randomHex = toHex(randomBytes(Math.max(8, size)))
  const text = encoder.encode('nonce=' + randomHex)

  // 构建 tEXt 载荷：关键字 + NULL分隔符 + 文本
  const payload = new Uint8Array(keyword.length + 1 + text.length)
  let offset = 0

  payload.set(keyword, offset)
  offset += keyword.length
  payload[offset++] = 0 // NULL 分隔符
  payload.set(text, offset)

  return payload
}

/**
 * 将字节数组转换为十六进制字符串
 * 用于生成可读的随机标识符
 *
 * @param bytes - 要转换的字节数组
 * @returns string - 十六进制字符串表示
 */
function toHex(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i]
    if (byte !== undefined) {
      out += byte.toString(16).padStart(2, '0')
    }
  }
  return out
}
