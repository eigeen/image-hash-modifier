// Worker 客户端封装
// 提供与图像处理 Worker 通信的高级 API，封装了复杂的消息传递和 Promise 处理逻辑

import { logger } from './logger'
import type { ProcessRequest, ProcessResult } from '../types/processor'
import type {
  WorkerRequestMessage,
  WorkerResponseMessage,
} from '../types/processor'

/**
 * 等待中的请求接口
 * 用于跟踪异步处理请求的 Promise 解析器
 */
interface PendingRequest {
  resolve: (result: ProcessResult) => void
  reject: (error: unknown) => void
}

/**
 * 图像处理 Worker 客户端
 * 封装了与 Worker 的通信逻辑，提供基于 Promise 的异步 API
 */
export class ProcessorClient {
  private worker: Worker
  private pending = new Map<string, PendingRequest>() // 跟踪等待响应的请求
  private seq = 0 // 请求序列号生成器

  constructor() {
    logger.debug('ProcessorClient 初始化中')

    // 创建并启动 Worker，支持 ES 模块格式
    this.worker = new Worker(
      new URL('../workers/processor.ts', import.meta.url),
      {
        type: 'module',
      },
    )

    // 绑定 Worker 事件监听器
    this.worker.addEventListener('message', this.handleMessage)
    this.worker.addEventListener('error', this.handleError)

    logger.info('ProcessorClient 初始化完成')
  }

  /**
   * 异步处理图像文件
   * 将请求发送给 Worker，并返回 Promise 对象等待处理结果
   *
   * @param request - 包含文件数据和策略配置的处理请求
   * @returns Promise<ProcessResult> - 处理结果的 Promise
   */
  async process(request: ProcessRequest): Promise<ProcessResult> {
    const id = this.nextId()

    // 确保所有数据都可以被结构化克隆算法处理
    // 创建一个纯净的、可克隆的请求对象
    const cloneableRequest: ProcessRequest = {
      file: request.file, // ArrayBuffer 是可克隆的
      filename: request.filename, // string 是可克隆的
      strategy: { ...request.strategy }, // 深拷贝策略对象确保可克隆
    }

    const message: WorkerRequestMessage = { id, request: cloneableRequest }

    logger.debug('发送处理请求给 Worker', {
      请求ID: id,
      文件名: cloneableRequest.filename,
      策略: cloneableRequest.strategy.kind,
    })

    return new Promise<ProcessResult>((resolve, reject) => {
      // 将 Promise 解析器存储在 pending map 中
      this.pending.set(id, { resolve, reject })
      try {
        this.worker.postMessage(message)
      } catch (error) {
        // 发送失败时清理并拒绝 Promise
        logger.error('发送消息给 Worker 失败', error as Error, { 请求ID: id })
        this.pending.delete(id)
        reject(error)
      }
    })
  }

  /**
   * 终止 Worker 并清理资源
   * 应在组件销毁时调用以避免内存泄漏
   */
  terminate() {
    const pendingCount = this.pending.size
    logger.info('ProcessorClient 正在终止', {
      等待中请求数: pendingCount,
    })

    this.worker.removeEventListener('message', this.handleMessage)
    this.worker.removeEventListener('error', this.handleError)
    this.worker.terminate()
    this.pending.clear()

    logger.debug('ProcessorClient 已终止')
  }

  /**
   * 处理 Worker 返回的消息
   * 根据请求 ID 查找对应的 Promise 并解析结果
   */
  private handleMessage = (event: MessageEvent<WorkerResponseMessage>) => {
    const { id, result } = event.data
    const pending = this.pending.get(id)
    if (!pending) {
      // 找不到对应的请求，可能是重复消息或超时消息
      logger.warn('收到未知请求的响应', { 请求ID: id })
      return
    }

    logger.debug('收到 Worker 响应', {
      请求ID: id,
      成功: result.ok,
      耗时ms: result.ok ? result.elapsedMs : undefined,
    })

    this.pending.delete(id)
    pending.resolve(result)
  }

  /**
   * 处理 Worker 错误事件
   * 当 Worker 发生错误时，拒绝所有等待中的 Promise
   */
  private handleError = (error: ErrorEvent) => {
    const pendingCount = this.pending.size
    logger.error('Worker 发生错误', error.error, {
      错误消息: error.message,
      影响请求数: pendingCount,
    })

    for (const [, pending] of this.pending) {
      pending.reject(error)
    }
    this.pending.clear()
  }

  /**
   * 生成唯一的请求 ID
   * 结合时间戳和序列号确保唯一性
   */
  private nextId(): string {
    this.seq += 1
    return 'task-' + Date.now().toString() + '-' + this.seq
  }
}

/**
 * 工厂函数：创建新的处理器客户端实例
 * 提供统一的创建入口，方便未来扩展（如添加配置参数）
 */
export function createProcessorClient(): ProcessorClient {
  return new ProcessorClient()
}
