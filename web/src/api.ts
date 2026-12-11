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

export async function fetchMessages(id: string): Promise<ChatData> {
  return json<ChatData>(
    await fetch(`/api/conversations/${encodeURIComponent(id)}/messages`)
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
