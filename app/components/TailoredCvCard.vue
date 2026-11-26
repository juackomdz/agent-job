<script setup lang="ts">
import { computed } from 'vue';
import { AlertTriangle, Check, Download } from '@lucide/vue';
import type { TailoredCvResult } from '#shared/types';

const props = defineProps<{
  output?: TailoredCvResult | null;
  state?: string;
}>();

const result = computed<TailoredCvResult | null>(() => {
  const value = props.output;
  return value && typeof value === 'object' && value.id && value.offer ? value : null;
});

const pending = computed(
  () => !result.value && props.state !== 'complete' && props.state !== 'error',
);
const changes = computed(() => result.value?.changes ?? []);
const gaps = computed(() => result.value?.gaps ?? []);
</script>

<template>
  <div
    v-if="pending"
    class="mt-2 flex items-center gap-2 rounded-box border border-base-300 bg-base-100 px-3 py-2 text-xs"
  >
    <span class="loading loading-spinner loading-xs" />
    Generando el CV adaptado…
  </div>

  <div
    v-else-if="result"
    class="mt-2 rounded-box border border-base-300 bg-base-100 p-3 text-left"
    data-testid="tailored-cv-card"
  >
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="text-xs font-semibold tracking-wide text-base-content/50 uppercase">
          CV adaptado
        </p>
        <p class="truncate text-sm font-semibold">{{ result.offer.title }}</p>
        <p class="truncate text-xs text-base-content/60">{{ result.offer.company }}</p>
      </div>
      <a
        :href="`/api/tailored-cvs/${result.id}/pdf`"
        download
        class="btn btn-xs btn-primary"
        :aria-label="`Descargar CV adaptado para ${result.offer.title}`"
      >
        <Download :size="14" />
        PDF
      </a>
    </div>

    <div v-if="changes.length" class="mt-3">
      <p class="text-xs font-semibold">Cambios</p>
      <ul class="mt-1 space-y-1">
        <li
          v-for="change in changes"
          :key="change"
          class="flex gap-1.5 text-xs text-base-content/80"
        >
          <Check :size="14" class="mt-0.5 shrink-0 text-success" />
          <span>{{ change }}</span>
        </li>
      </ul>
    </div>

    <div v-if="gaps.length" class="mt-3">
      <p class="text-xs font-semibold">Brechas con la oferta</p>
      <ul class="mt-1 space-y-1">
        <li v-for="gap in gaps" :key="gap" class="flex gap-1.5 text-xs text-base-content/80">
          <AlertTriangle :size="14" class="mt-0.5 shrink-0 text-warning" />
          <span>{{ gap }}</span>
        </li>
      </ul>
      <p class="mt-1 text-[10px] text-base-content/50">No se agregaron al CV.</p>
    </div>
  </div>
</template>
