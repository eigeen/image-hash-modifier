// 结构化日志记录模块
// 提供分级日志记录功能，支持开发和生产环境的不同行为

/**
 * 日志级别常量
 * 按重要性递增排序，用于控制日志输出
 */
export const LogLevel = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
} as const

export type LogLevel = (typeof LogLevel)[keyof typeof LogLevel]

/**
 * 日志条目接口
 * 定义日志记录的标准格式
 */
interface LogEntry {
  timestamp: string
  level: LogLevel
  message: string
  context?: Record<string, any>
  error?: Error
}

/**
 * 日志记录器配置接口
 */
interface LoggerConfig {
  level: LogLevel
  enableConsole: boolean
  enablePersistence: boolean
  maxEntries: number
}

/**
 * 结构化日志记录器类
 * 提供统一的日志记录接口，支持分级过滤和持久化
 */
class Logger {
  private config: LoggerConfig
  private entries: LogEntry[] = []

  constructor(config: Partial<LoggerConfig> = {}) {
    this.config = {
      level: LogLevel.INFO,
      enableConsole: true,
      enablePersistence: false,
      maxEntries: 1000,
      ...config,
    }

    // 在开发环境中启用更详细的日志
    if (import.meta.env?.DEV) {
      this.config.level = LogLevel.DEBUG
    }
  }

  /**
   * 记录调试信息
   * 用于详细的开发调试信息，生产环境通常不显示
   */
  debug(message: string, context?: Record<string, any>): void {
    this.log(LogLevel.DEBUG, message, context)
  }

  /**
   * 记录一般信息
   * 用于记录应用的正常运行状态和重要操作
   */
  info(message: string, context?: Record<string, any>): void {
    this.log(LogLevel.INFO, message, context)
  }

  /**
   * 记录警告信息
   * 用于记录可能的问题或需要注意的情况
   */
  warn(message: string, context?: Record<string, any>): void {
    this.log(LogLevel.WARN, message, context)
  }

  /**
   * 记录错误信息
   * 用于记录错误和异常情况
   */
  error(message: string, error?: Error, context?: Record<string, any>): void {
    this.log(LogLevel.ERROR, message, context, error)
  }

  /**
   * 核心日志记录方法
   * 统一处理所有级别的日志记录
   */
  private log(
    level: LogLevel,
    message: string,
    context?: Record<string, any>,
    error?: Error,
  ): void {
    // 过滤低于配置级别的日志
    if (level < this.config.level) {
      return
    }

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context,
      error,
    }

    // 持久化存储
    if (this.config.enablePersistence) {
      this.entries.push(entry)
      this.trimEntries()
    }

    // 控制台输出
    if (this.config.enableConsole) {
      this.outputToConsole(entry)
    }
  }

  /**
   * 输出日志到控制台
   * 根据日志级别使用不同的控制台方法
   */
  private outputToConsole(entry: LogEntry): void {
    const { timestamp, level, message, context, error } = entry
    const levelName =
      Object.keys(LogLevel).find(
        (key) => LogLevel[key as keyof typeof LogLevel] === level,
      ) || 'UNKNOWN'
    const prefix = `[${timestamp}] [${levelName}]`

    const args: any[] = [prefix, message]
    if (context) {
      args.push('Context:', context)
    }
    if (error) {
      args.push('Error:', error)
    }

    switch (level) {
      case LogLevel.DEBUG:
        console.debug(...args)
        break
      case LogLevel.INFO:
        console.info(...args)
        break
      case LogLevel.WARN:
        console.warn(...args)
        break
      case LogLevel.ERROR:
        console.error(...args)
        break
    }
  }

  /**
   * 限制内存中的日志条目数量
   * 防止长时间运行时的内存泄漏
   */
  private trimEntries(): void {
    if (this.entries.length > this.config.maxEntries) {
      this.entries = this.entries.slice(-this.config.maxEntries)
    }
  }

  /**
   * 获取所有存储的日志条目
   * 用于调试或导出日志
   */
  getEntries(): ReadonlyArray<LogEntry> {
    return Object.freeze([...this.entries])
  }

  /**
   * 清空所有存储的日志条目
   */
  clear(): void {
    this.entries = []
  }

  /**
   * 更新日志记录器配置
   */
  updateConfig(config: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...config }
  }
}

// 创建并导出默认的日志记录器实例
export const logger = new Logger()

// 导出创建新日志记录器的工厂函数
export function createLogger(config?: Partial<LoggerConfig>): Logger {
  return new Logger(config)
}

// 导出用于性能监控的实用函数
export function withTiming<T>(
  operation: string,
  fn: () => T | Promise<T>,
  context?: Record<string, any>,
): T | Promise<T> {
  const start = performance.now()
  logger.debug(`开始执行: ${operation}`, context)

  try {
    const result = fn()

    if (result instanceof Promise) {
      return result.then(
        (value) => {
          const elapsed = performance.now() - start
          logger.info(`完成执行: ${operation}`, {
            ...context,
            耗时ms: elapsed.toFixed(2),
          })
          return value
        },
        (error) => {
          const elapsed = performance.now() - start
          logger.error(`执行失败: ${operation}`, error, {
            ...context,
            耗时ms: elapsed.toFixed(2),
          })
          throw error
        },
      )
    } else {
      const elapsed = performance.now() - start
      logger.info(`完成执行: ${operation}`, {
        ...context,
        耗时ms: elapsed.toFixed(2),
      })
      return result
    }
  } catch (error) {
    const elapsed = performance.now() - start
    logger.error(`执行失败: ${operation}`, error as Error, {
      ...context,
      耗时ms: elapsed.toFixed(2),
    })
    throw error
  }
}
