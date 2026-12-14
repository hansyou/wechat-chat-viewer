import { promises as fs } from "node:fs";
import { dirname, join } from "node:path";
/** summary 文件路径：与 聊天记录.json 同目录同名（聊天记录.summary.json） */
export function summaryPathFor(jsonPath) {
    return join(dirname(jsonPath), "聊天记录.summary.json");
}
/** recent 文件路径：与 聊天记录.json 同目录（聊天记录.recent.json） */
export function recentPathFor(jsonPath) {
    return join(dirname(jsonPath), "聊天记录.recent.json");
}
/** recent.json 的窗口大小（最近 N 条）；≤ 窗口的会话整份复制，baseOffset=0 */
export const RECENT_WINDOW = 10000;
/** 大 JSON 解析缓存（按路径+mtime 失效），避免列表/详情重复读盘 */
const jsonCache = new Map();
const JSON_CACHE_MAX = 4;
/** 超过此大小的 JSON 不入缓存（解析对象可达原始大小 3~5 倍，防 OOM） */
const JSON_CACHE_MAX_BYTES = 16 * 1024 * 1024;
export function invalidateJsonCache(path) {
    if (path)
        jsonCache.delete(path);
    else
        jsonCache.clear();
}
export async function readChatJson(jsonPath) {
    const stat = await fs.stat(jsonPath);
    const hit = jsonCache.get(jsonPath);
    if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) {
        return hit.data;
    }
    const raw = await fs.readFile(jsonPath, "utf-8");
    const parsed = JSON.parse(raw);
    const data = {
        metadata: parsed?.metadata ?? {},
        messages: Array.isArray(parsed?.messages)
            ? parsed.messages
            : Array.isArray(parsed)
                ? parsed
                : null,
    };
    if (!Array.isArray(data.messages)) {
        throw new Error("JSON 缺少 messages 数组");
    }
    if (stat.size <= JSON_CACHE_MAX_BYTES) {
        if (jsonCache.size >= JSON_CACHE_MAX) {
            const oldest = jsonCache.keys().next().value;
            if (oldest)
                jsonCache.delete(oldest);
        }
        jsonCache.set(jsonPath, { mtimeMs: stat.mtimeMs, size: stat.size, data });
    }
    return data;
}
/**
 * 只读文件头部取 metadata：导出 JSON 为 { metadata, messages } 结构，
 * 截取 "messages" 之前的片段补右括号解析。失败（异常结构）时回退全量解析。
 */
export async function readMetaHead(jsonPath) {
    const HEAD = 64 * 1024;
    const fh = await fs.open(jsonPath, "r");
    try {
        const buf = Buffer.alloc(HEAD);
        const { bytesRead } = await fh.read(buf, 0, HEAD, 0);
        const head = buf.subarray(0, bytesRead).toString("utf-8");
        const idx = head.indexOf('"messages"');
        if (idx > 0) {
            const fragment = head.slice(0, idx).replace(/,\s*$/, "");
            try {
                const parsed = JSON.parse(`${fragment}}`);
                if (parsed && typeof parsed === "object") {
                    return parsed.metadata ?? {};
                }
            }
            catch {
                /* fallthrough */
            }
        }
    }
    finally {
        await fh.close();
    }
    const data = await readChatJson(jsonPath);
    return data.metadata;
}
/** 读摘要 sidecar；缺失/损坏/与源文件不一致（mtime、大小）时返回 null */
export async function readSummary(jsonPath, srcStat) {
    try {
        const raw = await fs.readFile(summaryPathFor(jsonPath), "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed?.source?.mtimeMs === srcStat.mtimeMs &&
            parsed?.source?.size === srcStat.size &&
            typeof parsed.name === "string") {
            return parsed;
        }
        return null;
    }
    catch {
        return null;
    }
}
/** 写摘要 sidecar（尽力而为，失败不影响主流程） */
export async function writeSummary(jsonPath, summary) {
    try {
        await fs.writeFile(summaryPathFor(jsonPath), JSON.stringify(summary, null, 2));
    }
    catch {
        /* 忽略：下次读取会重新生成 */
    }
}
/** 由全量数据构建 recent（最近 RECENT_WINDOW 条；不足则整份复制） */
export function buildRecent(data, srcStat) {
    const total = data.messages.length;
    const baseOffset = Math.max(0, total - RECENT_WINDOW);
    return {
        metadata: data.metadata,
        total,
        baseOffset,
        truncated: baseOffset > 0,
        source: { mtimeMs: srcStat.mtimeMs, size: srcStat.size },
        messages: data.messages.slice(baseOffset),
    };
}
/** 读 recent.json；缺失/损坏/与源文件不一致时返回 null */
export async function readRecent(jsonPath, srcStat) {
    try {
        const raw = await fs.readFile(recentPathFor(jsonPath), "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed?.source?.mtimeMs === srcStat.mtimeMs &&
            parsed?.source?.size === srcStat.size &&
            Array.isArray(parsed.messages)) {
            return parsed;
        }
        return null;
    }
    catch {
        return null;
    }
}
/** 写 recent.json（尽力而为） */
export async function writeRecent(jsonPath, recent) {
    try {
        await fs.writeFile(recentPathFor(jsonPath), JSON.stringify(recent));
    }
    catch {
        /* 忽略：下次读取会重新生成 */
    }
}
/** 取 recent：优先读缓存文件，缺失/过期时全量解析一次并回写 */
export async function getRecent(jsonPath) {
    const stat = await fs.stat(jsonPath);
    const hit = await readRecent(jsonPath, stat);
    if (hit)
        return hit;
    const data = await readChatJson(jsonPath);
    const recent = buildRecent(data, stat);
    await writeRecent(jsonPath, recent);
    return recent;
}
