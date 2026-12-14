import type { ConversationSummary, ChatData } from "./types";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export async function fetchConversations(): Promise<ConversationSummary[]> {
  const data = await json<{ conversations: ConversationSummary[] }>(
    await fetch("/api/conversations")
  );
  return data.conversations;
}

/** 拉取消息：默认 recent 窗口（最近 1 万条，不足则全量）；full=true 拉全量 */
export async function fetchMessages(id: string, full = false): Promise<ChatData> {
  return json<ChatData>(
    await fetch(`/api/conversations/${encodeURIComponent(id)}/messages${full ? "?full=1" : ""}`)
  );
}

/** 手动重新生成摘要缓存（summary + recent），返回新摘要 */
export async function regenerateSummary(id: string): Promise<ConversationSummary> {
  return json<ConversationSummary>(
    await fetch(`/api/conversations/${encodeURIComponent(id)}/regenerate-summary`, { method: "POST" })
  );
}

export async function uploadZip(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const data = await json<{ id: string }>(
    await fetch("/api/conversations/upload", { method: "POST", body: form })
  );
  return data.id;
}

export function voiceUrl(convId: string, voiceFile: string): string {
  const rel = voiceFile.replace(/^voice\//, "");
  return `/api/conversations/${encodeURIComponent(convId)}/voice/${encodeURIComponent(rel)}`;
}
