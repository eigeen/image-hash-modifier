<script setup lang="ts">
import { computed } from 'vue'
import { appState } from '../lib/appState'

const imageInfo = computed(() => {
  if (!appState.fileInfo) return null

  const { file, originalHash } = appState.fileInfo
  return {
    name: file.name,
    size: (file.size / 1024).toFixed(1) + ' KB',
    type: file.type,
    hash: originalHash,
  }
})

const strategyInfo = computed(() => {
  const strategy = appState.strategy
  if (strategy.kind === 'png-metadata') {
    return {
      type: 'PNG 元数据',
      details: `插入 ${strategy.type || 'iTXt'} 块，${strategy.size || 32} 字节`,
    }
  }
  if (strategy.kind === 'jpeg-metadata') {
    return {
      type: 'JPEG 段',
      details: `插入 ${strategy.marker || 'COM'} 段，${strategy.size || 32} 字节`,
    }
  }
  return {
    type: '像素扰动',
    details: '最小 LSB 修改',
  }
})
</script>

<template>
  <div class="card bg-base-100 shadow">
    <div class="card-body space-y-4">
      <h2 class="card-title text-lg font-semibold">图片预览</h2>

      <!-- 图片预览区域 -->
      <div
        :class="[
          'flex aspect-square items-center justify-center overflow-hidden rounded-lg border transition-all',
          appState.fileInfo
            ? 'border-base-300 bg-base-100'
            : 'border-base-300 bg-base-200/60',
        ]"
      >
        <img
          v-if="appState.fileInfo?.previewUrl"
          :src="appState.fileInfo.previewUrl"
          :alt="appState.fileInfo.file.name"
          class="max-h-full max-w-full object-contain"
        />
        <span v-else class="text-sm opacity-70">尚未加载图片</span>
      </div>

      <!-- 文件信息 -->
      <div class="grid gap-2 text-sm lg:grid-cols-2">
        <div
          :class="[
            'rounded border p-3 transition-all',
            imageInfo ? 'border-success/40 bg-success/5' : 'border-base-300',
          ]"
        >
          <h3 class="font-medium flex items-center gap-2">
            <svg
              v-if="imageInfo"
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
            原始文件信息
          </h3>
          <div v-if="imageInfo" class="mt-2 space-y-1">
            <p class="text-xs opacity-70 truncate">{{ imageInfo.name }}</p>
            <p class="text-xs">大小: {{ imageInfo.size }}</p>
            <p class="text-xs">类型: {{ imageInfo.type }}</p>
            <p class="text-xs font-mono truncate" :title="imageInfo.hash">
              SHA-256: {{ imageInfo.hash?.slice(0, 8) }}...
            </p>
          </div>
          <p v-else class="opacity-70">等待文件上传</p>
        </div>

        <div class="rounded border border-base-300 p-3">
          <h3 class="font-medium">扰动策略</h3>
          <div class="mt-2 space-y-1">
            <p class="text-xs">{{ strategyInfo.type }}</p>
            <p class="text-xs opacity-70">{{ strategyInfo.details }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
