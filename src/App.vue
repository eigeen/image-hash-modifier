<script setup lang="ts">
import AppHeader from './components/AppHeader.vue'
import FileInputPanel from './components/FileInputPanel.vue'
import ProcessingOptions from './components/ProcessingOptions.vue'
import PreviewPane from './components/PreviewPane.vue'
import ResultPane from './components/ResultPane.vue'
</script>

<template>
  <div class="min-h-screen bg-base-200 text-base-content">
    <AppHeader />
    <main class="mx-auto max-w-6xl px-4 pb-16">
      <div
        class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start"
      >
        <section class="space-y-6">
          <FileInputPanel />
          <ProcessingOptions />
        </section>
        <section class="space-y-6">
          <PreviewPane />
          <ResultPane />
        </section>
      </div>
    </main>
  </div>
</template>
