<script setup lang="ts">
import { computed, ref } from 'vue';
import { FileText, LoaderCircle, RefreshCw } from '@lucide/vue';
import type { Offer } from '#shared/types';

const props = defineProps<{
  offer: Pick<Offer, 'id' | 'title' | 'tailoredCvId'>;
}>();

const model = useCookie<string | null>('ai-model', { default: () => null });

const tailoredCvId = ref<string | null>(props.offer.tailoredCvId);
const generating = ref(false);
const error = ref('');

const href = computed(() =>
  tailoredCvId.value ? `/api/tailored-cvs/${tailoredCvId.value}/pdf` : null,
);

function messageOf(value: unknown): string {
  if (value && typeof value === 'object') {
    const data = (value as { data?: { statusMessage?: string; message?: string } }).data;
    if (data?.statusMessage) return data.statusMessage;
    if (data?.message) return data.message;
    if (value instanceof Error && value.message) return value.message;
  }
  return 'No se pudo generar el CV adaptado';
}

async function generate() {
  if (generating.value) return;

  generating.value = true;
  error.value = '';

  try {
    const result = await $fetch<{ id: string }>('/api/tailored-cvs', {
      method: 'POST',
      body: { offerId: props.offer.id, model: model.value ?? undefined },
    });
    tailoredCvId.value = result.id;
  } catch (cause) {
    error.value = messageOf(cause);
  } finally {
    generating.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col items-center gap-1" :data-offer-id="offer.id">
    <div class="flex items-center gap-1">
      <a
        v-if="href"
        :href="href"
        download
        class="btn btn-xs btn-outline btn-primary"
        :aria-label="`Descargar CV adaptado para ${offer.title}`"
        data-testid="tailored-cv-download"
      >
        <FileText :size="14" />
        PDF
      </a>
      <button
        type="button"
        class="btn btn-xs"
        :class="href ? 'btn-ghost' : 'btn-primary'"
        :disabled="generating"
        :aria-label="
          href
            ? `Regenerar CV adaptado para ${offer.title}`
            : `Generar CV adaptado para ${offer.title}`
        "
        :title="href ? 'Regenerar CV adaptado' : 'Generar CV adaptado'"
        data-testid="tailor-cv-button"
        @click="generate"
      >
        <LoaderCircle v-if="generating" :size="14" class="animate-spin" />
        <RefreshCw v-else-if="href" :size="14" />
        <FileText v-else :size="14" />
        <span v-if="!href">{{ generating ? 'Generando…' : 'Generar CV' }}</span>
      </button>
    </div>

    <p v-if="error" class="max-w-full truncate text-[10px] text-error" :title="error">
      {{ error }}
    </p>
  </div>
</template>
