import { promises as fs } from "node:fs";
import { join } from "node:path";
import { dataDir } from "../lib/paths.js";
import { exists } from "../lib/fsutil.js";
import {
  readChatJson,
  readSummary,
  writeSummary,
  buildRecent,
  writeRecent,
  getRecent,
  invalidateJsonCache,
  summaryPathFor,
  recentPathFor,
  type ChatData,
  type ChatSummaryFile,
  type RecentFile,
} from "../lib/chatfile.js";

export type ConversationStatus = "ok" | "error" | "empty";

export interface ConversationSummary {
  id: string;
  name: string;
  chatType: string;
  messageCount: number;
  startTime: string;
  endTime: string;
  voiceCount: number;
  status: ConversationStatus;
  errorReason?: string;
}

export type { ChatData };

/** 定位会话的聊天记录 JSON：标准 聊天记录/聊天记录.json 或扁平 聊天记录.json */
export async function findChatJson(convDir: string): Promise<string | null> {
  const nested = join(convDir, "聊天记录", "聊天记录.json");
  if (await exists(nested)) return nested;
  const flat = join(convDir, "聊天记录.json");
  if (await exists(flat)) return flat;
  return null;
}

export async function loadConversation(id: string, convDir: string): Promise<ChatData> {
  const jsonPath = await findChatJson(convDir);
  if (!jsonPath) throw new Error("缺少 聊天记录/聊天记录.json");
  return readChatJson(jsonPath);
}

/**
 * 手动重新生成摘要缓存（summary + recent）：
 * 忽略现有缓存、丢弃解析缓存重读磁盘，重建两个 sidecar。
 */
export async function regenerateSummaries(
  id: string,
  convDir: string
): Promise<ConversationSummary> {
  const jsonPath = await findChatJson(convDir);
  if (!jsonPath) throw new Error("缺少 聊天记录/聊天记录.json");
  invalidateJsonCache(jsonPath);
  await fs.rm(summaryPathFor(jsonPath), { force: true }).catch(() => {});
  await fs.rm(recentPathFor(jsonPath), { force: true }).catch(() => {});
  // summarizeConversation 的慢路径会重建 summary 与 recent
  return summarizeConversation(id, convDir);
}

/**
 * 消息载荷：默认返回 recent（最近 RECENT_WINDOW 条，不足则全量）；
 * full=true 返回全量（用户确认后的"加载全部记录"）。
 */
export async function loadMessages(convDir: string, full: boolean): Promise<RecentFile> {
  const jsonPath = await findChatJson(convDir);
  if (!jsonPath) throw new Error("缺少 聊天记录/聊天记录.json");
  if (!full) return getRecent(jsonPath);
  const stat = await fs.stat(jsonPath);
  const data = await readChatJson(jsonPath);
  return {
    metadata: data.metadata,
    total: data.messages.length,
    baseOffset: 0,
    truncated: false,
    source: { mtimeMs: stat.mtimeMs, size: stat.size },
    messages: data.messages,
  };
}

/** 扫描数据目录，返回会话摘要列表（单会话异常不影响其他会话） */
export async function listConversations(): Promise<ConversationSummary[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(dataDir);
  } catch {
    return [];
  }
  const result: ConversationSummary[] = [];
  for (const id of entries.sort()) {
    const convDir = join(dataDir, id);
    try {
      const stat = await fs.stat(convDir);
      if (!stat.isDirectory()) continue;
    } catch {
      continue;
    }
    result.push(await summarizeConversation(id, convDir));
  }
  // 按最近消息时间倒序，无记录的按名称
  result.sort((a, b) => (b.startTime || "").localeCompare(a.startTime || "") || a.id.localeCompare(b.id));
  return result;
}

export async function summarizeConversation(
  id: string,
  convDir: string
): Promise<ConversationSummary> {
  const base: ConversationSummary = {
    id,
    name: id,
    chatType: "",
    messageCount: 0,
    startTime: "",
    endTime: "",
    voiceCount: 0,
    status: "error",
  };
  try {
    const jsonPath = await findChatJson(convDir);
    if (!jsonPath) {
      return {
        ...base,
        status: "error",
        errorReason: "缺少 聊天记录/聊天记录.json，请确认已解压 ZIP 或按规范放置文件",
      };
    }

    // 快路径：摘要 sidecar 命中（几百字节读取，免全量 parse）
    const stat = await fs.stat(jsonPath);
    const summary = await readSummary(jsonPath, stat);
    if (summary) {
      return {
        ...base,
        name: summary.name || id,
        chatType: summary.chatType,
        messageCount: summary.messageCount,
        startTime: summary.startTime,
        endTime: summary.endTime,
        voiceCount: summary.voiceCount,
        status: summary.messageCount === 0 ? "empty" : "ok",
      };
    }

    // 慢路径：全量解析一次并落 sidecar（下次列表走快路径）
    const data = await readChatJson(jsonPath);
    const meta = data.metadata || {};
    const msgs = data.messages;
    const name = (meta.chat as string) || id;
    const voiceCount = msgs.filter(
      (m: any) => m?.type === "语音" && m?.voice_status === "exported" && m?.voice_file
    ).length;
    const fresh: ChatSummaryFile = {
      name,
      chatType: String(meta.chat_type || ""),
      messageCount: (meta.message_count as number) || msgs.length,
      startTime: String(msgs[0]?.time || ""),
      endTime: String(msgs[msgs.length - 1]?.time || ""),
      voiceCount,
      source: { mtimeMs: stat.mtimeMs, size: stat.size },
    };
    await writeSummary(jsonPath, fresh);
    // 同一次解析顺手预生成 recent（大消息会话首开免二次全量解析）
    await writeRecent(jsonPath, buildRecent(data, stat));
    return {
      ...base,
      name: fresh.name,
      chatType: fresh.chatType,
      messageCount: fresh.messageCount,
      startTime: fresh.startTime,
      endTime: fresh.endTime,
      voiceCount: fresh.voiceCount,
      status: fresh.messageCount === 0 ? "empty" : "ok",
    };
  } catch (err: any) {
    return {
      ...base,
      status: "error",
      errorReason: `JSON 解析失败：${err?.message || err}`,
    };
  }
}
