<script setup lang="ts">
import { ref } from 'vue'
import AppHeader from '@/components/AppHeader.vue'
import FileInputPanel from '@/components/FileInputPanel.vue'
import ProcessingOptions from '@/components/ProcessingOptions.vue'
import ResultPane from '@/components/ResultPane.vue'

const isDescriptionExpanded = ref(false)
</script>

<template>
  <div class="min-h-screen bg-base-200 text-base-content">
    <AppHeader />
    <main class="mx-auto max-w-6xl px-4 pb-16">
      <!-- 项目说明区域 -->
      <section class="mb-8 mt-6">
        <div class="rounded-lg bg-base-100 shadow-sm">
          <!-- 折叠控制头部 -->
          <div
            @click="isDescriptionExpanded = !isDescriptionExpanded"
            class="flex cursor-pointer items-center justify-between p-4 hover:bg-base-200/50 transition-colors"
          >
            <h2 class="text-base font-medium">工具说明</h2>
            <div class="flex items-center gap-2">
              <span class="text-xs opacity-60">
                {{ isDescriptionExpanded ? '收起' : '展开' }}
              </span>
              <svg
                class="h-4 w-4 transition-transform"
                :class="{ 'rotate-180': isDescriptionExpanded }"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </div>
          </div>

          <!-- 可折叠内容 -->
          <div
            v-show="isDescriptionExpanded"
            class="border-t border-base-300 p-6"
          >
            <div class="prose max-w-none">
              <p class="text-lg leading-relaxed">
                这是一个完全离线的图片哈希修改工具，通过在图片文件中插入不可见的元数据来改变文件哈希值，同时完全保持图片的视觉质量。
                工具支持 PNG 和 JPEG
                格式，所有处理都在您的浏览器中进行，无需上传文件到任何服务器，确保您的隐私和数据安全。
              </p>
              <p class="mt-4 text-sm opacity-70">
                <strong>工作原理：</strong>对于 PNG
                文件，工具会插入自定义的文本块（iTXt）；对于 JPEG
                文件，会插入注释段（COM）或应用数据段（APP1）。
                这些修改不会影响图片的显示效果，但会产生不同的 SHA-256 哈希值。
              </p>
            </div>
          </div>
        </div>
      </section>

      <div
        class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start"
      >
        <section class="space-y-6">
          <FileInputPanel />
          <ProcessingOptions />
        </section>
        <section class="space-y-6">
          <ResultPane />
        </section>
      </div>
    </main>
  </div>
</template>
