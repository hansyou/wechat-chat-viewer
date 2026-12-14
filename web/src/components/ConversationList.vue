<script setup lang="ts">
import type { ConversationSummary } from "../types";

defineProps<{
  conversations: ConversationSummary[];
  activeId: string | null;
  busy?: boolean;
}>();

const emit = defineEmits<{
  select: [id: string];
  "refresh-summary": [id: string];
}>();

function statusBadge(c: ConversationSummary): string {
  if (c.status === "error") return "异常";
  if (c.status === "empty") return "空";
  return "";
}

function preview(c: ConversationSummary): string {
  if (c.status === "ok") return `${c.messageCount} 条${c.voiceCount ? ` · 语音 ${c.voiceCount}` : ""}`;
  if (c.status === "empty") return "无消息";
  return c.errorReason || "无法读取";
}

function shortTime(c: ConversationSummary): string {
  return (c.endTime || c.startTime || "").slice(0, 10);
}
</script>

<template>
  <div class="conv-list">
    <div
      v-for="c in conversations"
      :key="c.id"
      class="conv-item"
      :class="{ active: c.id === activeId, bad: c.status === 'error' }"
      @click="emit('select', c.id)"
    >
      <div class="conv-avatar" :style="{ background: c.chatType === 'group' ? '#576b95' : '#07c160' }">
        {{ c.name.slice(0, 1) }}
      </div>
      <div class="conv-main">
        <div class="conv-top">
          <span class="conv-name">{{ c.name }}</span>
          <span class="conv-time">{{ shortTime(c) }}</span>
        </div>
        <div class="conv-bottom">
          <span class="conv-preview">{{ preview(c) }}</span>
          <span v-if="statusBadge(c)" class="conv-badge" :class="c.status">
            {{ statusBadge(c) }}
          </span>
        </div>
      </div>
      <button
        class="conv-refresh"
        title="重新生成摘要缓存（summary + recent）"
        :disabled="busy"
        @click.stop="emit('refresh-summary', c.id)"
      >
        刷新摘要
      </button>
    </div>
    <div v-if="!conversations.length" class="conv-empty">暂无会话，请上传或放入聊天记录</div>
  </div>
</template>
