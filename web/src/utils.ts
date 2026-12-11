import type { ChatMessage } from "./types";

const AVATAR_COLORS = [
  "#07c160", "#576b95", "#fa9d3b", "#fa5151",
  "#10aeff", "#6467f0", "#57c76b", "#c084fc",
  "#f59e0b", "#ef4444", "#0ea5e9", "#14b8a6",
];

export function hashColor(str: string): string {
  let h = 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function avatarChar(name: string): string {
  const n = String(name || "?").trim();
  return n ? n[0] : "?";
}

export function escapeHtml(s: unknown): string {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const WX_EMOJI: Record<string, string> = {
  微笑: "🙂", 撇嘴: "🙄", 色: "😍", 发呆: "😶", 得意: "😌",
  流泪: "😢", 害羞: "😳", 闭嘴: "🤐", 睡: "😴", 大哭: "😭",
  尴尬: "😅", 发怒: "😠", 调皮: "😜", 呲牙: "😁", 惊讶: "😲",
  难过: "😞", 囧: "😣", 抓狂: "🤯", 吐: "🤮", 偷笑: "😏",
  愉快: "😄", 白眼: "🙃", 傲慢: "😤", 困: "😪", 惊恐: "😱",
  憨笑: "🙂", 悠闲: "😌", 咒骂: "🤬", 疑问: "❓", 嘘: "🤫",
  晕: "😵", 衰: "😩", 骷髅: "💀", 敲打: "🔨", 再见: "👋",
  擦汗: "😓", 抠鼻: "🤏", 鼓掌: "👏", 坏笑: "😈", 右哼哼: "🤨",
  哈欠: "🥱", 鄙视: "🙄", 委屈: "😣", 快哭了: "😥", 阴险: "🤨",
  亲亲: "😘", 可怜: "🥺", 笑脸: "😊", 生病: "🤒", 脸红: "🥰",
  破涕为笑: "🤣", 恐惧: "😨", 失望: "😞", 无语: "🙄", 嘿哈: "😆",
  捂脸: "🤦", 奸笑: "🤭", 机智: "🤓", 皱眉: "🤔", 耶: "🙌",
  吃瓜: "🍉", 加油: "💪", 汗: "😅", 天啊: "😱",
  社会社会: "🤝", 旺柴: "🐕", 好的: "👌", 打脸: "🤕", 哇: "😲",
  翻白眼: "🙄", 666: "👍", 让我看看: "🧐", 叹气: "😮‍💨", 苦涩: "😣",
  裂开: "💔", 嘴唇: "👄", 爱心: "❤️", 心碎: "💔", 拥抱: "🤗",
  强: "👍", 弱: "👎", 握手: "🤝", 胜利: "✌️", 抱拳: "🙏",
  勾引: "👈", 拳头: "👊", OK: "👌", 合十: "🙏", 啤酒: "🍺",
  咖啡: "☕", 玫瑰: "🌹", 凋谢: "🥀", 菜刀: "🔪", 西瓜: "🍉",
  炸弹: "💣", 月亮: "🌙", 太阳: "☀️", 庆祝: "🎉", 礼物: "🎁",
  红包: "🧧", 發: "💰", 福: "🧧", 猪头: "🐷", 跳跳: "🤸",
  发抖: "🥶", 转圈: "💫", 烟花: "🎆", 爆竹: "🧨", 蛋糕: "🎂",
  便便: "💩", 疯了: "🤪", 闪电: "⚡", 激动: "🥳", 爱你: "🥰",
  飞吻: "😘", doge: "🐶", 图片: "🖼️",
  "6": "6️⃣", "7": "7️⃣", "8": "8️⃣", "9": "9️⃣", "10": "🔟",
};

const WX_EMOJI_RE = /\[([^\[\]]{1,24})\]/g;

export function replaceWxEmoji(text: unknown): string {
  const s = String(text == null ? "" : text);
  return s.replace(WX_EMOJI_RE, (full, name) => WX_EMOJI[name.trim()] || full);
}

export function escapeWithEmoji(s: unknown): string {
  return escapeHtml(replaceWxEmoji(s));
}

export function formatDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date();
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  const base = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 星期${"日一二三四五六"[d.getDay()]}`;
  if (same(d, today)) return "今天 " + base;
  if (same(d, yest)) return "昨天 " + base;
  return base;
}

export function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function dayKey(iso: string): string {
  return String(iso || "").slice(0, 10);
}

/**
 * 二分查找第一条日期 ≥ date 的消息下标（messages 按时间升序，time 为 YYYY-MM-DD HH:mm:ss）。
 * date 格式 YYYY-MM-DD；全部早于该日期时返回 messages.length。
 */
export function findFirstByDate(messages: ChatMessage[], date: string): number {
  let lo = 0;
  let hi = messages.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dayKey(messages[mid].time || "") < date) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function formatBytes(n: unknown): string {
  if (n == null || isNaN(Number(n))) return "";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = Number(n);
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return (i === 0 ? v : v.toFixed(1)) + " " + u[i];
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function extractUrl(text: unknown): string {
  const m = String(text || "").match(/https?:\/\/[^\s|]+/);
  return m ? m[0] : "";
}

function extractLocation(xml: unknown): string {
  const m = String(xml || "").match(/label="([^"]*)"/);
  return m ? m[1] : "";
}

export function isSystemMessage(msg: ChatMessage): boolean {
  return (
    msg.sender === "系统" ||
    msg.type === "撤回" ||
    msg.type === "系统" ||
    String(msg.local_type) === "10000" ||
    String(msg.local_type) === "10002"
  );
}

export function isVoiceMessage(msg: ChatMessage): boolean {
  return msg.type === "语音" || String(msg.local_type) === "34";
}

function mediaIcon(type: string): string {
  const map: Record<string, string> = {
    图片: "🖼", 视频: "🎬", 语音: "🎤", 文件: "📄", 位置: "📍",
    红包: "🧧", "转账/收款": "💰", 通话: "📞", 名片: "👤", 小程序: "🧩",
    视频号: "📺", 视频号直播: "📡", 分享卡片: "🃏", 聊天记录: "💬", 表情: "😊",
  };
  return map[type] || "📎";
}

export function voiceDurationSeconds(msg: ChatMessage): number {
  const ms = Number(msg.voice_duration_ms || 0);
  return ms > 0 ? Math.max(1, Math.round(ms / 1000)) : 0;
}

function voiceStatusCard(title: string, sub: string): string {
  return `
    <div class="bubble">
      <div class="media-card">
        <div class="media-icon">🎤</div>
        <div class="media-text">
          <div>${escapeHtml(title)}</div>
          <div class="sub voice-note">${escapeHtml(sub)}</div>
        </div>
      </div>
    </div>`;
}

/** 语音以外的消息体 HTML（语音由 VoiceBubble 组件渲染） */
export function renderBody(msg: ChatMessage): string {
  const type = msg.type || "文本";

  if (type === "表情") {
    const t = replaceWxEmoji(String(msg.content || "").trim());
    if (t && t !== "[表情]" && t.length <= 6) {
      return `<div class="bubble emoji-bubble">${escapeHtml(t)}</div>`;
    }
    return `
      <div class="bubble">
        <div class="media-card">
          <div class="media-icon">😊</div>
          <div class="media-text"><div>表情</div><div class="sub">贴图未导出</div></div>
        </div>
      </div>`;
  }

  if (isSystemMessage(msg)) {
    return `<div class="bubble sys-bubble">${escapeWithEmoji(msg.content || type)}</div>`;
  }

  if (Array.isArray(msg.forwarded_messages) && msg.forwarded_messages.length) {
    const items = msg.forwarded_messages
      .map(
        (f) => `
        <div class="fwd-item">
          <div class="fwd-head">
            <span class="fwd-sender">${escapeHtml(f.sender || "未知")}</span>
            <span>${escapeHtml(f.original_display_time || f.time || "")}</span>
            <span>${escapeHtml(f.type || "")}</span>
          </div>
          <div class="fwd-body">${escapeWithEmoji(f.content || "")}</div>
        </div>`
      )
      .join("");
    const app = msg.app_message || {};
    const title = app.title || String(msg.content || "").split("\n")[0].slice(0, 80);
    return `
      <div class="bubble">
        <div style="font-weight:500;margin-bottom:4px;">${escapeHtml(title)}</div>
        <div style="font-size:12px;color:#999;">聊天记录 · ${msg.forwarded_messages.length} 条</div>
        <button type="button" class="fwd-toggle" data-toggle>查看合并转发内容</button>
        <div class="fwd-list">${items}</div>
      </div>`;
  }

  if (type === "链接分享" || msg.app_message?.kind === "link") {
    const app = msg.app_message || {};
    const title = app.title || String(msg.content || "").split("|")[0].trim();
    const desc = app.description || "";
    const url = app.url || extractUrl(msg.content) || "";
    const host = app.host || hostOf(url);
    return `
      <div class="bubble" style="padding:0;overflow:hidden;">
        <a class="link-card" href="${escapeHtml(url || "#")}" target="_blank" rel="noopener noreferrer"
           style="padding:10px 12px;display:block;background:#f7f7f7;">
          <div class="link-title">${escapeHtml(title)}</div>
          ${desc ? `<div class="link-desc">${escapeHtml(desc)}</div>` : ""}
          ${host ? `<div class="link-host">${escapeHtml(host)}</div>` : ""}
        </a>
      </div>`;
  }

  if (type === "文件" || msg.app_message?.kind === "file") {
    const app = msg.app_message || {};
    const name = app.title || msg.content || "文件";
    const size = app.file_size_bytes || app.size;
    const ext = String(name).split(".").pop()!.slice(0, 4);
    return `
      <div class="bubble">
        <div class="file-card">
          <div class="file-badge">${escapeHtml(ext)}</div>
          <div class="file-meta">
            <div class="name" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
            <div class="size">${size ? escapeHtml(formatBytes(size)) : "未提取文件本体"}</div>
          </div>
        </div>
      </div>`;
  }

  if (type === "位置") {
    const label = extractLocation(msg.content);
    return `
      <div class="bubble">
        <div class="media-card">
          <div class="media-icon">📍</div>
          <div class="media-text">
            <div>${escapeHtml(label || "位置分享")}</div>
            <div class="sub">地图未提取</div>
          </div>
        </div>
      </div>`;
  }

  if (isVoiceMessage(msg)) {
    const rel = String(msg.voice_file || "");
    const status = msg.voice_status || (rel ? "exported" : "");
    const secs = voiceDurationSeconds(msg);
    if (status === "missing_cache") return voiceStatusCard("语音", "本机无缓存，未导出");
    if (status === "decode_failed") return voiceStatusCard("语音", "解码失败，已保留原始 SILK");
    if (!rel || status !== "exported") return voiceStatusCard("语音", "未导出语音本体");
    return voiceStatusCard("语音", (secs ? secs + "″ · " : "") + "点击播放");
  }

  if (["图片", "视频"].includes(type) || msg.media_exported === false) {
    const sub = type === "视频" ? "视频未提取本体" : "图片未提取本体";
    return `
      <div class="bubble">
        <div class="media-card">
          <div class="media-icon">${mediaIcon(type)}</div>
          <div class="media-text"><div>${escapeHtml(type)}</div><div class="sub">${sub}</div></div>
        </div>
      </div>`;
  }

  if (type && type !== "文本" && type !== "文字") {
    const app = msg.app_message || {};
    const title = app.title || app.description || "";
    const label = app.label || type;
    return `
      <div class="bubble">
        <div class="media-card">
          <div class="media-icon">${mediaIcon(type)}</div>
          <div class="media-text">
            <div>${escapeHtml(label)}</div>
            <div class="sub">${escapeWithEmoji(title || msg.content || type)}</div>
          </div>
        </div>
      </div>`;
  }

  return `<div class="bubble">${escapeWithEmoji(msg.content || "")}</div>`;
}

/** 语音消息是否有可播放的文件 */
export function hasPlayableVoice(msg: ChatMessage): boolean {
  return (
    isVoiceMessage(msg) &&
    !!msg.voice_file &&
    (msg.voice_status || "exported") === "exported"
  );
}
