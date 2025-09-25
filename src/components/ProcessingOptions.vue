<script setup lang="ts">
import { computed } from 'vue'
import { appState } from '../lib/appState'
import { isPng } from '../lib/png'
import { isJpeg } from '../lib/jpeg'
import type { Strategy } from '../types/processor'

// 根据文件类型检测推荐的策略
const recommendedStrategy = computed(() => {
  if (!appState.fileInfo) return null

  if (isPng(appState.fileInfo.buffer)) {
    return 'png-metadata'
  } else if (isJpeg(appState.fileInfo.buffer)) {
    return 'jpeg-metadata'
  }
  return null
})

// 可用的策略选项
const strategyOptions = computed(() => {
  const options = []

  if (!appState.fileInfo) {
    return [
      { value: 'png-metadata', label: 'PNG 元数据', description: '插入 iTXt/tEXt 块，保持像素不变', disabled: true },
      { value: 'jpeg-metadata', label: 'JPEG 段', description: '插入 COM/APP 段，避开扫描数据', disabled: true },
    ]
  }

  if (isPng(appState.fileInfo.buffer)) {
    options.push({
      value: 'png-metadata',
      label: 'PNG 元数据 (推荐)',
      description: '插入 iTXt/tEXt 块，保持像素不变',
      disabled: false
    })
  }

  if (isJpeg(appState.fileInfo.buffer)) {
    options.push({
      value: 'jpeg-metadata',
      label: 'JPEG 段 (推荐)',
      description: '插入 COM/APP 段，避开扫描数据',
      disabled: false
    })
  }

  // 备用像素扰动总是可用，但默认不启用
  options.push({
    value: 'fallback-pixel',
    label: '像素扰动 (备用)',
    description: '修改极少像素的低位，可能影响画质',
    disabled: false
  })

  return options
})

// 当前策略的详细配置选项
const currentStrategyConfig = computed(() => {
  if (appState.strategy.kind === 'png-metadata') {
    return {
      typeOptions: ['iTXt', 'tEXt'],
      sizeRange: { min: 16, max: 128, default: 32 }
    }
  } else if (appState.strategy.kind === 'jpeg-metadata') {
    return {
      markerOptions: ['COM', 'APP1'],
      sizeRange: { min: 16, max: 128, default: 32 }
    }
  }
  return null
})

function updateStrategy(kind: Strategy['kind']) {
  if (kind === 'png-metadata') {
    appState.strategy = { kind: 'png-metadata', type: 'iTXt', size: 32 }
  } else if (kind === 'jpeg-metadata') {
    appState.strategy = { kind: 'jpeg-metadata', marker: 'COM', size: 32 }
  } else if (kind === 'fallback-pixel') {
    appState.strategy = { kind: 'fallback-pixel', enabled: true }
  }
}

function updatePngType(type: 'iTXt' | 'tEXt') {
  if (appState.strategy.kind === 'png-metadata') {
    appState.strategy.type = type
  }
}

function updateJpegMarker(marker: 'COM' | 'APP1') {
  if (appState.strategy.kind === 'jpeg-metadata') {
    appState.strategy.marker = marker
  }
}

function updateSize(size: number) {
  if (appState.strategy.kind === 'png-metadata') {
    appState.strategy.size = size
  } else if (appState.strategy.kind === 'jpeg-metadata') {
    appState.strategy.size = size
  }
}
</script>

<template>
  <div class="card bg-base-100 shadow">
    <div class="card-body space-y-4">
      <h2 class="card-title text-lg font-semibold">扰动策略</h2>

      <!-- 策略选择 -->
      <div class="space-y-3">
        <label
          v-for="option in strategyOptions"
          :key="option.value"
          :class="[
            'rounded-lg border p-4 cursor-pointer transition-all',
            option.disabled
              ? 'border-base-300 opacity-50 cursor-not-allowed'
              : appState.strategy.kind === option.value
                ? 'border-primary bg-primary/10'
                : 'border-base-300 hover:border-primary/60'
          ]"
        >
          <input
            type="radio"
            :name="`strategy-${option.value}`"
            :value="option.value"
            :checked="appState.strategy.kind === option.value"
            :disabled="option.disabled"
            class="radio radio-primary radio-sm"
            @change="updateStrategy(option.value as Strategy['kind'])"
          >
          <div class="ml-3 inline-block">
            <h3 class="font-medium">{{ option.label }}</h3>
            <p class="text-sm opacity-70">{{ option.description }}</p>
          </div>
        </label>
      </div>

      <!-- 策略详细配置 -->
      <div v-if="currentStrategyConfig && appState.fileInfo" class="rounded-lg border border-primary/20 bg-primary/5 p-4">
        <h3 class="font-medium mb-3">策略配置</h3>

        <!-- PNG 配置 -->
        <div v-if="appState.strategy.kind === 'png-metadata'" class="space-y-3">
          <div>
            <label class="label">
              <span class="label-text font-medium">块类型</span>
            </label>
            <div class="flex gap-2">
              <button
                v-for="type in currentStrategyConfig.typeOptions"
                :key="type"
                :class="[
                  'btn btn-sm',
                  appState.strategy.type === type
                    ? 'btn-primary'
                    : 'btn-outline btn-primary'
                ]"
                @click="updatePngType(type as 'iTXt' | 'tEXt')"
              >
                {{ type }}
              </button>
            </div>
          </div>

          <div>
            <label class="label">
              <span class="label-text font-medium">数据大小: {{ appState.strategy.size || 32 }} 字节</span>
            </label>
            <input
              type="range"
              class="range range-primary range-sm"
              :min="currentStrategyConfig.sizeRange.min"
              :max="currentStrategyConfig.sizeRange.max"
              :value="appState.strategy.size || currentStrategyConfig.sizeRange.default"
              @input="updateSize(Number(($event.target as HTMLInputElement).value))"
            >
            <div class="w-full flex justify-between text-xs px-2 opacity-60">
              <span>{{ currentStrategyConfig.sizeRange.min }}</span>
              <span>{{ currentStrategyConfig.sizeRange.max }}</span>
            </div>
          </div>
        </div>

        <!-- JPEG 配置 -->
        <div v-if="appState.strategy.kind === 'jpeg-metadata'" class="space-y-3">
          <div>
            <label class="label">
              <span class="label-text font-medium">段类型</span>
            </label>
            <div class="flex gap-2">
              <button
                v-for="marker in currentStrategyConfig.markerOptions"
                :key="marker"
                :class="[
                  'btn btn-sm',
                  appState.strategy.marker === marker
                    ? 'btn-primary'
                    : 'btn-outline btn-primary'
                ]"
                @click="updateJpegMarker(marker as 'COM' | 'APP1')"
              >
                {{ marker }}
              </button>
            </div>
          </div>

          <div>
            <label class="label">
              <span class="label-text font-medium">数据大小: {{ appState.strategy.size || 32 }} 字节</span>
            </label>
            <input
              type="range"
              class="range range-primary range-sm"
              :min="currentStrategyConfig.sizeRange.min"
              :max="currentStrategyConfig.sizeRange.max"
              :value="appState.strategy.size || currentStrategyConfig.sizeRange.default"
              @input="updateSize(Number(($event.target as HTMLInputElement).value))"
            >
            <div class="w-full flex justify-between text-xs px-2 opacity-60">
              <span>{{ currentStrategyConfig.sizeRange.min }}</span>
              <span>{{ currentStrategyConfig.sizeRange.max }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="text-xs opacity-60">
        <p v-if="!appState.fileInfo">上传图片后可选择和配置扰动策略</p>
        <p v-else>{{ recommendedStrategy === 'png-metadata' ? 'PNG 文件建议使用元数据策略' : 'JPEG 文件建议使用段注入策略' }}</p>
      </div>
    </div>
  </div>
</template>