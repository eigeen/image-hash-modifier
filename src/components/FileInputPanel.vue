<script setup lang="ts">
import { ref } from 'vue'
import { appState, resetState, setError, clearError } from '../lib/appState'
import { sha256 } from '../lib/hash'
import { logger } from '../lib/logger'
import { isPng } from '../lib/png'
import { isJpeg } from '../lib/jpeg'

const fileInputRef = ref<HTMLInputElement>()
const isDragOver = ref(false)

// 支持的文件类型
const SUPPORTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg']
const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB

function handleFileSelect(file: File) {
  if (!validateFile(file)) {
    return
  }

  resetState()
  processFile(file)
}

// 根据文件类型自动设置推荐的扰动策略
function updateStrategyForFile(buffer: ArrayBuffer) {
  if (isPng(buffer)) {
    if (appState.strategy.kind !== 'png-metadata') {
      appState.strategy = { kind: 'png-metadata', type: 'iTXt', size: 32 }
      logger.info('自动切换到 PNG 元数据策略')
    }
  } else if (isJpeg(buffer)) {
    if (appState.strategy.kind !== 'jpeg-metadata') {
      appState.strategy = { kind: 'jpeg-metadata', marker: 'COM', size: 32 }
      logger.info('自动切换到 JPEG 段策略')
    }
  }
}

function validateFile(file: File): boolean {
  clearError()

  logger.info('验证上传文件', {
    文件名: file.name,
    文件类型: file.type,
    文件大小: file.size,
  })

  if (!SUPPORTED_TYPES.includes(file.type)) {
    logger.warn('不支持的文件类型', { 文件类型: file.type })
    setError('仅支持 PNG 和 JPEG 格式的图片文件')
    return false
  }

  if (file.size > MAX_FILE_SIZE) {
    logger.warn('文件过大', {
      文件大小: file.size,
      最大限制: MAX_FILE_SIZE,
    })
    setError('文件大小不能超过 50MB')
    return false
  }

  return true
}

async function processFile(file: File) {
  logger.info('开始处理上传文件', { 文件名: file.name })

  try {
    const buffer = await file.arrayBuffer()
    logger.debug('文件读取完成', { 数据大小: buffer.byteLength })

    const originalHash = await sha256(buffer)
    logger.debug('哈希计算完成', { 哈希: originalHash.slice(0, 16) + '...' })

    const previewUrl = URL.createObjectURL(file)

    appState.fileInfo = {
      file,
      buffer,
      originalHash,
      previewUrl,
    }

    // 自动根据文件类型设置推荐的扰动策略
    updateStrategyForFile(buffer)

    logger.info('文件信息设置完成')
  } catch (error) {
    logger.error('文件读取失败', error as Error, { 文件名: file.name })
    setError(
      '文件读取失败: ' +
        (error instanceof Error ? error.message : String(error)),
    )
  }
}

function onFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    handleFileSelect(file)
  }
}

function onDrop(event: DragEvent) {
  event.preventDefault()
  isDragOver.value = false

  const files = event.dataTransfer?.files
  if (files && files.length > 0) {
    const file = files[0]
    if (file) {
      handleFileSelect(file)
    }
  }
}

function onDragOver(event: DragEvent) {
  event.preventDefault()
  isDragOver.value = true
}

function onDragLeave() {
  isDragOver.value = false
}

function openFileDialog() {
  fileInputRef.value?.click()
}
</script>

<template>
  <div class="card bg-base-100 shadow">
    <div class="card-body">
      <div class="card-title flex items-center justify-between">
        <h2 class="text-lg font-semibold">选择图片</h2>
        <span class="badge badge-outline">PNG / JPEG</span>
      </div>

      <!-- 文件上传区域 -->
      <div
        :class="[
          'mt-4 flex h-44 flex-col items-center justify-center rounded-lg border-2 border-dashed text-center cursor-pointer transition-all',
          isDragOver
            ? 'border-primary bg-primary/10'
            : appState.fileInfo
              ? 'border-success bg-success/10'
              : 'border-base-300 bg-base-200/60 hover:border-primary/60 hover:bg-primary/5',
        ]"
        @click="openFileDialog"
        @drop="onDrop"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
      >
        <div v-if="!appState.fileInfo">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="mx-auto h-12 w-12 text-base-content/60 mb-3"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="1.5"
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>
          <p class="font-medium mb-1">
            {{ isDragOver ? '松开鼠标上传' : '拖拽图片到此处或点击选择' }}
          </p>
          <p class="text-sm opacity-70">支持 PNG、JPEG 格式，最大 50MB</p>
        </div>

        <div
          v-else
          class="flex flex-col items-center justify-center w-full h-full"
        >
          <img
            v-if="appState.fileInfo.previewUrl"
            :src="appState.fileInfo.previewUrl"
            :alt="appState.fileInfo.file.name"
            class="max-h-32 max-w-full object-contain rounded-lg mb-1 shadow-sm"
          />
          <div class="text-center">
            <p class="font-medium mb-1 text-success">
              {{ appState.fileInfo.file.name }}
            </p>
            <p class="text-xs opacity-70">
              {{ (appState.fileInfo.file.size / 1024).toFixed(1) }} KB -
              点击选择其他文件
            </p>
          </div>
        </div>
      </div>

      <!-- 隐藏的文件输入框 -->
      <input
        ref="fileInputRef"
        type="file"
        accept="image/png,image/jpeg,image/jpg"
        class="hidden"
        @change="onFileInputChange"
      />

      <!-- 错误提示 -->
      <div v-if="appState.error" class="alert alert-error mt-4">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="stroke-current shrink-0 h-6 w-6"
          fill="none"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <span>{{ appState.error }}</span>
        <button class="btn btn-sm btn-ghost" @click="clearError">×</button>
      </div>

      <!-- 文件信息 -->
      <div
        v-if="appState.fileInfo && !appState.error"
        class="mt-4 text-sm space-y-2"
      >
        <div class="flex justify-between">
          <span class="opacity-70">文件大小:</span>
          <span>{{ (appState.fileInfo.file.size / 1024).toFixed(1) }} KB</span>
        </div>
        <div class="flex justify-between">
          <span class="opacity-70">原始 SHA-256:</span>
          <code class="text-xs bg-base-200 px-2 py-1 rounded"
            >{{ appState.fileInfo.originalHash?.slice(0, 16) }}...</code
          >
        </div>
      </div>
    </div>
  </div>
</template>
