<script setup lang="ts">
import { computed, ref } from 'vue'
import { appState, setError } from '../lib/appState'
import { createProcessorClient } from '../lib/processorClient'
import { logger, withTiming } from '../lib/logger'

const processorClient = ref<ReturnType<typeof createProcessorClient>>()

// 初始化 Worker
if (!processorClient.value) {
  processorClient.value = createProcessorClient()
}

const canProcess = computed(() => {
  return appState.fileInfo && !appState.processing && !appState.error
})

const downloadFileName = computed(() => {
  if (!appState.fileInfo) return ''
  const { name } = appState.fileInfo.file
  const lastDot = name.lastIndexOf('.')
  if (lastDot === -1) {
    return name + '_modified'
  }
  return name.slice(0, lastDot) + '_modified' + name.slice(lastDot)
})

async function processImage() {
  if (!canProcess.value || !appState.fileInfo || !processorClient.value) {
    return
  }

  appState.processing = true
  appState.result = null

  const request = {
    file: appState.fileInfo.buffer,
    filename: appState.fileInfo.file.name,
    strategy: appState.strategy,
  }

  try {
    const result = await withTiming(
      '图像处理',
      () => processorClient.value!.process(request),
      {
        文件名: request.filename,
        策略: request.strategy.kind,
      },
    )

    appState.result = result

    if (!result.ok) {
      logger.warn('图像处理失败', { 错误: result.error })
      setError(result.error)
    } else {
      logger.info('图像处理成功', {
        策略: result.strategyUsed,
        耗时ms: result.elapsedMs,
        哈希改变: result.originalHash !== result.modifiedHash,
      })
    }
  } catch (error) {
    logger.error('图像处理异常', error as Error, {
      文件名: request.filename,
      策略: request.strategy.kind,
    })
    setError(
      '处理失败: ' + (error instanceof Error ? error.message : String(error)),
    )
  } finally {
    appState.processing = false
  }
}

function downloadResult() {
  if (!appState.result || !appState.result.ok) {
    return
  }

  logger.info('开始下载处理后的文件', {
    文件名: downloadFileName.value,
    文件大小: appState.result.file.byteLength,
    策略: appState.result.strategyUsed,
  })

  const blob = new Blob([appState.result.file], {
    type: appState.fileInfo?.file.type || 'application/octet-stream',
  })
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = downloadFileName.value
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)

  URL.revokeObjectURL(url)

  logger.debug('文件下载链接已创建并触发下载')
}

function formatElapsedTime(ms: number): string {
  if (ms < 1000) {
    return `${ms.toFixed(1)}ms`
  } else {
    return `${(ms / 1000).toFixed(2)}s`
  }
}
</script>

<template>
  <div class="card bg-base-100 shadow">
    <div class="card-body space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="card-title text-lg font-semibold">处理结果</h2>
        <div class="flex gap-2">
          <button
            :class="['btn btn-primary', appState.processing ? 'loading' : '']"
            :disabled="!canProcess"
            @click="processImage"
          >
            <svg
              v-if="!appState.processing"
              xmlns="http://www.w3.org/2000/svg"
              class="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
            {{ appState.processing ? '处理中...' : '开始处理' }}
          </button>

          <button
            v-if="appState.result?.ok"
            class="btn btn-success"
            @click="downloadResult"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            下载文件
          </button>
        </div>
      </div>

      <!-- 哈希对比 -->
      <div class="grid gap-3 text-sm md:grid-cols-2">
        <div
          :class="[
            'rounded border p-3',
            appState.fileInfo
              ? 'border-success/40 bg-success/5'
              : 'border-base-300',
          ]"
        >
          <h3 class="font-medium flex items-center gap-2">
            <svg
              v-if="appState.fileInfo"
              xmlns="http://www.w3.org/2000/svg"
              class="h-4 w-4 text-success"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            原始 SHA-256
          </h3>
          <p
            v-if="appState.fileInfo?.originalHash"
            class="font-mono text-xs mt-2 break-all"
          >
            {{ appState.fileInfo.originalHash }}
          </p>
          <p v-else class="opacity-70 mt-2">待计算</p>
        </div>

        <div
          :class="[
            'rounded border p-3',
            appState.result?.ok
              ? 'border-primary/40 bg-primary/5'
              : 'border-base-300',
          ]"
        >
          <h3 class="font-medium flex items-center gap-2">
            <svg
              v-if="appState.result?.ok"
              xmlns="http://www.w3.org/2000/svg"
              class="h-4 w-4 text-primary"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            修改后 SHA-256
          </h3>
          <p
            v-if="appState.result?.ok"
            class="font-mono text-xs mt-2 break-all"
          >
            {{ appState.result.modifiedHash }}
          </p>
          <p v-else class="opacity-70 mt-2">待计算</p>
        </div>
      </div>

      <!-- 处理结果详情 -->
      <div v-if="appState.result" class="rounded-lg border p-4">
        <div v-if="appState.result.ok" class="space-y-2">
          <div class="flex items-center gap-2 text-success">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span class="font-medium">处理成功</span>
          </div>

          <div class="text-sm space-y-1 opacity-80">
            <p>
              <span class="font-medium">策略:</span>
              {{ appState.result.strategyUsed }}
            </p>
            <p>
              <span class="font-medium">耗时:</span>
              {{ formatElapsedTime(appState.result.elapsedMs) }}
            </p>
            <p v-if="appState.result.metadata">
              <span class="font-medium">详情:</span>
              <span v-if="'chunkType' in appState.result.metadata">
                插入 {{ appState.result.metadata.chunkType }} 块，{{
                  appState.result.metadata.payloadLength
                }}
                字节
              </span>
              <span v-else-if="'marker' in appState.result.metadata">
                插入段 0x{{
                  (appState.result.metadata['marker'] as number)
                    .toString(16)
                    .toUpperCase()
                }}，{{ appState.result.metadata.payloadLength }} 字节
              </span>
            </p>
          </div>
        </div>

        <div v-else class="flex items-center gap-2 text-error">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span class="font-medium">处理失败: {{ appState.result.error }}</span>
        </div>
      </div>

      <!-- 提示信息 -->
      <div v-if="!appState.fileInfo" class="text-xs opacity-60">
        请先上传图片文件
      </div>
      <div v-else-if="appState.processing" class="text-xs opacity-60">
        正在处理中，请稍候...
      </div>
      <div v-else-if="!appState.result" class="text-xs opacity-60">
        点击"开始处理"按钮生成修改后的文件
      </div>
    </div>
  </div>
</template>
