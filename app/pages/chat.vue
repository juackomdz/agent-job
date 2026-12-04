<script setup lang="ts">
useHead({
  title: 'Chat'
});
</script>
<template>
  <div class="flex w-full flex-col items-center gap-4 text-center">
    <h1 class="text-xl font-bold tracking-tight">Chat</h1>
    <ChatPanel />
  </div>
</template>
