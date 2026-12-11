<script setup lang="ts">
import { ref, watch, nextTick } from "vue";
import type { ChatMessage } from "../types";
import { dayKey, formatDay } from "../utils";
import MessageItem from "./MessageItem.vue";

const BATCH = 200;
/** jumpTo 目标前后各留的上下文条数 */
const JUMP_CONTEXT = 100;

const props = defineProps<{
  convId: string;
  messages: ChatMessage[];
}>();

interface Row {
  kind: "day" | "msg";
  key: string;
  idx?: number;
  day?: string;
  msg?: ChatMessage;
  prev?: ChatMessage | null;
  next?: ChatMessage | null;
}

const rows = ref<Row[]>([]);
/** 渲染窗口 [start, end)（消息下标）：默认只渲染最后一批，上滑/下滑扩窗，jumpTo 直接切窗 */
const start = ref(0);
const end = ref(0);
const loading = ref(false);
const scroller = ref<HTMLElement | null>(null);

/** 把 messages 展平成 日期分隔 + 消息 行（只展开 [from, to) 窗口） */
function buildRows(from: number, to: number): Row[] {
  const out: Row[] = [];
  const msgs = props.messages;
  let lastDay = "";
  for (let i = from; i < to; i++) {
    const m = msgs[i];
    const day = dayKey(m.time || "");
    if (day && day !== lastDay) {
      out.push({ kind: "day", key: `d-${i}-${day}`, day: m.time || "" });
      lastDay = day;
    }
    out.push({
      kind: "msg",
      key: `m-${i}`,
      idx: i,
      msg: m,
      prev: i > 0 ? msgs[i - 1] : null,
      next: msgs[i + 1] || null,
    });
  }
  return out;
}

function scrollToBottom() {
  const el = scroller.value;
  if (el) el.scrollTop = el.scrollHeight;
}

function reset() {
  const n = props.messages.length;
  start.value = Math.max(0, n - BATCH);
  end.value = n;
  rows.value = buildRows(start.value, end.value);
}

watch(
  () => props.messages,
  async () => {
    reset();
    await nextTick();
    scrollToBottom();
  },
  { immediate: true }
);

/** 上滑到顶部附近：往前追加一批更早的（保持当前视觉位置） */
function prependBatch() {
  if (loading.value || start.value <= 0) return;
  loading.value = true;
  const el = scroller.value;
  const prevHeight = el ? el.scrollHeight : 0;
  const prevTop = el ? el.scrollTop : 0;
  start.value = Math.max(0, start.value - BATCH);
  rows.value = buildRows(start.value, end.value);
  nextTick(() => {
    if (el) el.scrollTop = prevTop + (el.scrollHeight - prevHeight);
    loading.value = false;
  });
}

/** 下滑到底部附近：往后追加一批更晚的（jumpTo 后回到“现在”用） */
function appendBatch() {
  if (loading.value || end.value >= props.messages.length) return;
  loading.value = true;
  end.value = Math.min(props.messages.length, end.value + BATCH);
  rows.value = buildRows(start.value, end.value);
  nextTick(() => {
    loading.value = false;
  });
}

function onScroll() {
  const el = scroller.value;
  if (!el) return;
  if (el.scrollTop < 400) prependBatch();
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 400) appendBatch();
}

/**
 * 跳到第 index 条消息（0-based）：窗口切到目标附近、滚动到位、短暂高亮。
 * 供日期定位、搜索定位复用。
 */
async function jumpTo(index: number) {
  const n = props.messages.length;
  if (!n) return;
  const target = Math.min(Math.max(index, 0), n - 1);
  start.value = Math.max(0, target - JUMP_CONTEXT);
  end.value = Math.min(n, target + JUMP_CONTEXT + 1);
  rows.value = buildRows(start.value, end.value);
  await nextTick();
  const el = scroller.value?.querySelector(
    `.msg-anchor[data-idx="${target}"] .msg-row`
  ) as HTMLElement | null;
  if (el) {
    el.scrollIntoView({ block: "center" });
    el.classList.add("msg-flash");
    setTimeout(() => el.classList.remove("msg-flash"), 1600);
  }
}

defineExpose({ jumpTo });

/** 合并转发展开/收起（委托 v-html 内的按钮） */
function onClick(e: MouseEvent) {
  const btn = (e.target as HTMLElement).closest("[data-toggle]") as HTMLElement | null;
  if (!btn) return;
  const list = btn.parentElement?.querySelector(".fwd-list");
  if (!list) return;
  const open = list.classList.toggle("open");
  btn.textContent = open ? "收起合并转发" : "查看合并转发内容";
}
</script>

<template>
  <div ref="scroller" class="chat" @scroll="onScroll" @click="onClick">
    <div class="loading-more">
      {{ start > 0 ? "↑ 上滑加载更早 · " : "" }}第 {{ start + 1 }}–{{ end }} 条 / 共
      {{ messages.length }} 条{{ end < messages.length ? " · 下滑加载更晚 ↓" : "" }}
    </div>
    <template v-for="row in rows" :key="row.key">
      <div v-if="row.kind === 'day'" class="day-sep">
        <span>{{ formatDay(row.day!) }}</span>
      </div>
      <div v-else class="msg-anchor" :data-idx="row.idx">
        <MessageItem
          :conv-id="convId"
          :msg="row.msg!"
          :prev="row.prev ?? null"
          :next="row.next ?? null"
        />
      </div>
    </template>
  </div>
</template>
