<script setup lang="ts">
import { computed } from "vue";
import type { ChatMessage } from "../types";
import { voiceDurationSeconds, hasPlayableVoice } from "../utils";
import { useVoice } from "../composables/useVoice";
import { voiceUrl } from "../api";

const props = defineProps<{
  convId: string;
  msg: ChatMessage;
}>();

const { playingSrc, toggle } = useVoice();

const rel = computed(() => String(props.msg.voice_file || ""));
const secs = computed(() => voiceDurationSeconds(props.msg));
const src = computed(() =>
  hasPlayableVoice(props.msg) ? voiceUrl(props.convId, rel.value) : ""
);
const width = computed(() => Math.min(320, 128 + secs.value * 10));
const playing = computed(() => !!src.value && playingSrc.value === src.value);

function onClick() {
  if (src.value) toggle(src.value);
}
</script>

<template>
  <div
    v-if="src"
    class="bubble voice-bubble"
    :class="{ playing }"
    :style="{ width: width + 'px' }"
    @click="onClick"
  >
    <button type="button" class="voice-play" aria-label="播放语音">
      {{ playing ? "❚❚" : "▶" }}
    </button>
    <span class="voice-bars"><i></i><i></i><i></i><i></i><i></i></span>
    <span class="voice-dur">{{ secs ? secs + "″" : "" }}</span>
  </div>
</template>
