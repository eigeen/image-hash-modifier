// 全局应用状态管理
// 使用 Vue 的响应式系统管理整个应用的状态和数据流

import { reactive } from 'vue'
import type { ProcessResult, Strategy } from '../types/processor'

/**
 * 文件信息接口
 * 包含上传文件的所有相关信息
 */
export interface FileInfo {
  file: File              // 原始文件对象
  buffer: ArrayBuffer     // 文件的二进制数据
  originalHash?: string   // 原始文件的 SHA-256 哈希值
  previewUrl?: string     // 用于预览的 Blob URL
}

/**
 * 应用主状态接口
 * 定义整个应用的状态结构
 */
export interface AppState {
  // 文件相关状态
  fileInfo: FileInfo | null
  processing: boolean

  // 处理策略配置
  strategy: Strategy

  // 处理结果
  result: ProcessResult | null

  // UI 错误状态
  error: string | null
}

/**
 * 全局应用状态实例
 * 使用 Vue 的 reactive API 创建响应式状态
 * 所有组件都可以直接读取和修改这个状态
 */
export const appState = reactive<AppState>({
  fileInfo: null,
  processing: false,
  // 默认使用 PNG iTXt 策略，支持国际化文本
  strategy: { kind: 'png-metadata', type: 'iTXt', size: 32 },
  result: null,
  error: null,
})

// 状态管理辅助函数

/**
 * 重置应用状态
 * 清空所有文件相关的状态，通常在用户上传新文件时调用
 */
export function resetState() {
  appState.fileInfo = null
  appState.processing = false
  appState.result = null
  appState.error = null
}

/**
 * 设置错误状态
 * 同时停止处理状态，确保 UI 显示一致
 *
 * @param message - 要显示的错误消息
 */
export function setError(message: string) {
  appState.error = message
  appState.processing = false
}

/**
 * 清除错误状态
 * 通常在用户操作后或重新开始处理时调用
 */
export function clearError() {
  appState.error = null
}