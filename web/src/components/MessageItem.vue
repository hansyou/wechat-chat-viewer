<script setup lang="ts">
import { computed } from "vue";
import type { ChatMessage } from "../types";
import {
  renderBody,
  isSystemMessage,
  isVoiceMessage,
  hasPlayableVoice,
  hashColor,
  avatarChar,
  dayKey,
} from "../utils";
import VoiceBubble from "./VoiceBubble.vue";

const props = defineProps<{
  convId: string;
  msg: ChatMessage;
  prev: ChatMessage | null;
  next: ChatMessage | null;
}>();

const self = computed(() => {
  if (props.msg.sender === "我") return true;
  return false;
});

const sys = computed(() => isSystemMessage(props.msg));

const showTime = computed(() => {
  const prev = props.prev;
  const gap = Number(props.msg.timestamp) - Number(prev ? prev.timestamp : NaN) || 0;
  return !prev || dayKey(prev.time || "") !== dayKey(props.msg.time || "") || gap > 60 * 60;
});

const showNick = computed(() => {
  const prev = props.prev;
  const gap = Number(props.msg.timestamp) - Number(prev ? prev.timestamp : NaN) || 0;
  return (
    !prev ||
    prev.sender !== props.msg.sender ||
    showTime.value ||
    gap > 5 * 60
  );
});

const bodyHtml = computed(() => renderBody(props.msg));
const useVoiceBubble = computed(
  () => isVoiceMessage(props.msg) && hasPlayableVoice(props.msg)
);
const name = computed(() => props.msg.sender || "未知");
</script>

<template>
  <div v-if="sys" class="msg-row sys">
    <div class="msg-body" v-html="bodyHtml"></div>
  </div>
  <div v-else class="msg-row" :class="{ self }">
    <div
      class="avatar"
      :class="self ? 'self' : 'other'"
      :style="{ background: self ? 'var(--avatar-self)' : hashColor(name) }"
    >
      {{ avatarChar(self ? "我" : name) }}
    </div>
    <div class="msg-col">
      <div v-if="showNick" class="nickname">{{ self ? "我" : name }}</div>
      <VoiceBubble v-if="useVoiceBubble" :conv-id="convId" :msg="msg" />
      <div v-else class="msg-body" v-html="bodyHtml"></div>
      <div v-if="showTime" class="msg-time">{{ msg.time ? msg.time.slice(11, 16) : "" }}</div>
    </div>
  </div>
</template>
