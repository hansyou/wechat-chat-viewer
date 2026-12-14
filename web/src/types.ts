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

export interface ChatMessage {
  timestamp?: number;
  time?: string;
  sender?: string;
  sender_username?: string;
  type?: string;
  local_type?: string;
  content?: string;
  voice_file?: string;
  voice_duration_ms?: number;
  voice_status?: string;
  media_exported?: boolean;
  app_message?: Record<string, any>;
  forwarded_messages?: ChatMessage[];
  [key: string]: any;
}

export interface ChatData {
  metadata: Record<string, any>;
  /** 全量消息条数 */
  total: number;
  /** messages[0] 在全量中的下标（截断时 > 0） */
  baseOffset: number;
  /** 是否只含最近窗口（需"加载全部记录"才能看更早的） */
  truncated: boolean;
  messages: ChatMessage[];
}
