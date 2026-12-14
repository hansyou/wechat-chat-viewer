<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import type { ConversationSummary, ChatData } from "./types";
import {
  fetchConversations,
  fetchMessages,
  regenerateSummary,
  uploadZip,
} from "./api";
import { dayKey, findFirstByDate } from "./utils";
import ConversationList from "./components/ConversationList.vue";
import MessageList from "./components/MessageList.vue";
import { useVoice } from "./composables/useVoice";

const { stop: stopVoice } = useVoice();

const conversations = ref<ConversationSummary[]>([]);
const activeId = ref<string | null>(null);
const chat = ref<ChatData | null>(null);
const loadError = ref<string>("");
const busy = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const messageList = ref<InstanceType<typeof MessageList> | null>(null);
/** 日期定位输入框当前值 */
const jumpDate = ref("");
/** 移动端两级页面：false=会话列表首页，true=对话详情（仅 ≤640px 生效） */
const inChat = ref(false);

const active = computed(
  () => conversations.value.find((c) => c.id === activeId.value) || null
);

const title = computed(() => active.value?.name || "微信聊天记录");

const meta = computed(() => {
  const c = active.value;
  if (!c || !chat.value) return "";
  const parts = [`${c.messageCount} 条`];
  if (c.voiceCount) parts.push(`语音 ${c.voiceCount}`);
  return parts.join(" · ");
});

/** 日期定位输入框的可选范围（全量首条 ~ 末条消息日期，来自会话摘要） */
const dateRange = computed(() => {
  const c = active.value;
  return { min: dayKey(c?.startTime || ""), max: dayKey(c?.endTime || "") };
});

/** 估算全量体积（约 400B/条），用于加载确认提示 */
function estimateMb(total: number): string {
  return String(Math.max(1, Math.round((total * 400) / 1048576)));
}

/** 加载全量记录（用户确认后），保持在原位置 */
async function onLoadFull() {
  const id = activeId.value;
  const c = chat.value;
  if (!id || !c || !c.truncated || busy.value) return;
  const ok = confirm(
    `加载全部记录将拉取 ${c.total} 条消息（约 ${estimateMb(c.total)}MB，估算），加载时可能卡顿${window.innerWidth <= 640 ? "，移动端尤其明显" : ""}，是否继续？`
  );
  if (!ok) return;
  busy.value = true;
  try {
    // 记住当前位置（全局下标），换入全量后跳回
    const anchor = c.baseOffset + (messageList.value?.getTopIndex() ?? 0);
    messageList.value?.holdScroll();
    chat.value = await fetchMessages(id, true);
    await messageList.value?.jumpTo(anchor);
  } catch (err: any) {
    alert(err?.message || "加载失败");
  } finally {
    busy.value = false;
  }
}

/** 选日期 → 定位到该日期第一条消息（早于已加载窗口时提示全量加载） */
async function onJumpDate(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  jumpDate.value = v;
  const c = chat.value;
  if (!v || !c || !c.messages.length) return;
  if (c.truncated && v < dayKey(c.messages[0].time || "")) {
    const ok = confirm(
      `该日期早于已加载的最近 ${c.messages.length} 条，需要加载全部记录（约 ${estimateMb(c.total)}MB，估算）才能跳转，是否继续？`
    );
    if (!ok) return;
    busy.value = true;
    try {
      messageList.value?.holdScroll();
      chat.value = await fetchMessages(activeId.value!, true);
    } catch (err: any) {
      alert(err?.message || "加载失败");
      return;
    } finally {
      busy.value = false;
    }
  }
  const msgs = chat.value!.messages;
  const idx = findFirstByDate(msgs, v);
  if (idx >= msgs.length) {
    alert("该日期之后没有消息");
    return;
  }
  await messageList.value?.jumpTo(idx);
}

async function refresh() {
  conversations.value = await fetchConversations();
}

async function select(id: string, enter = true) {
  activeId.value = id;
  if (enter) inChat.value = true;
  chat.value = null;
  loadError.value = "";
  jumpDate.value = "";
  stopVoice();
  const c = conversations.value.find((x) => x.id === id);
  if (c && c.status !== "ok" && c.status !== "empty") {
    loadError.value = c.errorReason || "无法读取该会话";
    return;
  }
  try {
    chat.value = await fetchMessages(id);
  } catch (err: any) {
    loadError.value = err?.message || "加载失败";
  }
}

function onPick(id: string) {
  void select(id, true);
}

function backToList() {
  inChat.value = false;
}

/** 手动重新生成某会话的摘要缓存（summary + recent） */
async function onRegenerateSummary(id: string) {
  if (busy.value) return;
  busy.value = true;
  try {
    await regenerateSummary(id);
    await refresh();
    // 当前打开的会话：重新拉取消息以反映重建后的 recent
    if (activeId.value === id) await select(id, false);
  } catch (err: any) {
    alert(err?.message || "重新生成摘要失败");
  } finally {
    busy.value = false;
  }
}

function triggerUpload() {
  fileInput.value?.click();
}

async function onUploadFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (file.size > 200 * 1024 * 1024) {
    alert("ZIP 超过 200MB，程序不解压。请在服务器上手动解压并按规范放好。");
    return;
  }
  busy.value = true;
  try {
    const id = await uploadZip(file);
    await refresh();
    await select(id);
  } catch (err: any) {
    alert(err?.message || "上传失败");
  } finally {
    busy.value = false;
  }
}

onMounted(async () => {
  try {
    await refresh();
    const first = conversations.value.find((c) => c.status === "ok");
    // 预加载首屏数据，但移动端不自动进入对话（保持列表首页）
    if (first) await select(first.id, false);
  } catch (err: any) {
    loadError.value = err?.message || "无法连接后端";
  }
});
</script>

<template>
  <div class="app" :class="{ 'in-chat': inChat }">
    <aside class="sidebar">
      <div class="sidebar-head">
        <span class="brand">WeChat Viewer</span>
        <button class="file-btn" :disabled="busy" @click="triggerUpload">上传 ZIP</button>
        <input
          ref="fileInput"
          type="file"
          accept=".zip,application/zip"
          hidden
          @change="onUploadFile"
        />
      </div>
      <ConversationList
        :conversations="conversations"
        :active-id="activeId"
        :busy="busy"
        @select="onPick"
        @refresh-summary="onRegenerateSummary"
      />
    </aside>

    <main class="main">
      <header class="topbar">
        <div class="topbar-left">
          <button class="back-btn" aria-label="返回列表" @click="backToList">‹</button>
          <span class="brand">WeChat Viewer</span>
        </div>
        <div class="title">{{ title }}</div>
        <div class="meta">
          <span class="meta-text">{{ meta }}</span>
          <input
            v-if="dateRange.min"
            class="jump-date"
            type="date"
            :value="jumpDate"
            :min="dateRange.min"
            :max="dateRange.max"
            title="跳到该日期第一条消息"
            @change="onJumpDate"
          />
        </div>
      </header>

      <div v-if="loadError" class="empty">
        <div class="icon">!</div>
        <p><strong>无法显示该会话</strong></p>
        <p class="hint">{{ loadError }}</p>
      </div>
      <div v-else-if="!chat" class="empty">
        <div class="icon">微</div>
        <p><strong>选择会话</strong><br />以微信风格浏览聊天记录</p>
        <p class="hint">文字全量展示；语音点击后才加载播放。也可上传聊天记录 ZIP 自动解压导入。</p>
      </div>
      <MessageList
        v-else
        ref="messageList"
        :key="activeId || ''"
        :conv-id="activeId!"
        :messages="chat.messages"
        :total="chat.total"
        :base-offset="chat.baseOffset"
        :truncated="chat.truncated"
        @load-full="onLoadFull"
      />
    </main>
  </div>
</template>
