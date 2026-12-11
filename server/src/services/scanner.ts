import { promises as fs } from "node:fs";
import { join } from "node:path";
import { dataDir } from "../lib/paths.js";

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

export interface ChatData {
  metadata: Record<string, unknown>;
  messages: any[];
}

interface CacheEntry {
  mtimeMs: number;
  size: number;
  data: ChatData;
}

/** 大 JSON 解析缓存（按路径+mtime 失效），避免列表/详情重复读盘 */
const jsonCache = new Map<string, CacheEntry>();
const JSON_CACHE_MAX = 4;

async function readChatJson(jsonPath: string): Promise<ChatData> {
  const stat = await fs.stat(jsonPath);
  const hit = jsonCache.get(jsonPath);
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) {
    return hit.data;
  }
  const raw = await fs.readFile(jsonPath, "utf-8");
  const parsed = JSON.parse(raw);
  const data: ChatData = {
    metadata: parsed?.metadata ?? {},
    messages: Array.isArray(parsed?.messages)
      ? parsed.messages
      : Array.isArray(parsed)
        ? parsed
        : null as any,
  };
  if (!Array.isArray(data.messages)) {
    throw new Error("JSON 缺少 messages 数组");
  }
  if (jsonCache.size >= JSON_CACHE_MAX) {
    const oldest = jsonCache.keys().next().value;
    if (oldest) jsonCache.delete(oldest);
  }
  jsonCache.set(jsonPath, { mtimeMs: stat.mtimeMs, size: stat.size, data });
  return data;
}

export function invalidateJsonCache(path?: string) {
  if (path) jsonCache.delete(path);
  else jsonCache.clear();
}

/** 定位会话的聊天记录 JSON：标准 聊天记录/聊天记录.json 或扁平 聊天记录.json */
export async function findChatJson(convDir: string): Promise<string | null> {
  const nested = join(convDir, "聊天记录", "聊天记录.json");
  try {
    await fs.access(nested);
    return nested;
  } catch { /* fallthrough */ }
  const flat = join(convDir, "聊天记录.json");
  try {
    await fs.access(flat);
    return flat;
  } catch { /* fallthrough */ }
  return null;
}

export async function loadConversation(id: string, convDir: string): Promise<ChatData> {
  const jsonPath = await findChatJson(convDir);
  if (!jsonPath) throw new Error("缺少 聊天记录/聊天记录.json");
  return readChatJson(jsonPath);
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
    const data = await readChatJson(jsonPath);
    const meta = data.metadata || {};
    const msgs = data.messages;
    const name = (meta.chat as string) || id;
    const voiceCount = msgs.filter(
      (m: any) => m?.type === "语音" && m?.voice_status === "exported" && m?.voice_file
    ).length;
    if (msgs.length === 0) {
      return {
        ...base,
        name,
        chatType: String(meta.chat_type || ""),
        status: "empty",
      };
    }
    return {
      id,
      name,
      chatType: String(meta.chat_type || ""),
      messageCount: (meta.message_count as number) || msgs.length,
      startTime: String(msgs[0]?.time || ""),
      endTime: String(msgs[msgs.length - 1]?.time || ""),
      voiceCount,
      status: "ok",
    };
  } catch (err: any) {
    return {
      ...base,
      status: "error",
      errorReason: `JSON 解析失败：${err?.message || err}`,
    };
  }
}
