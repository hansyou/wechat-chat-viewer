import { resolveConversationDir, resolveInConversation, HttpError, ZIP_MAX_BYTES, } from "../lib/paths.js";
import { exists } from "../lib/fsutil.js";
import { listConversations, loadMessages, regenerateSummaries, summarizeConversation, } from "../services/scanner.js";
import { saveAndExtractUpload } from "../services/zip.js";
import { join } from "node:path";
function tooLarge() {
    return new HttpError(413, "ZIP 超过 200MB，程序不解压；请在服务器上手动解压并按规范放好");
}
export async function conversationRoutes(app) {
    // 会话列表
    app.get("/api/conversations", async () => {
        const list = await listConversations();
        return { conversations: list };
    });
    // 单会话摘要（上传/解压后刷新用）
    app.get("/api/conversations/:id", async (req) => {
        const { id } = req.params;
        const convDir = resolveConversationDir(id);
        return await summarizeConversation(id, convDir);
    });
    // 完整消息（默认 recent 窗口；?full=1 全量，用户确认后使用）
    app.get("/api/conversations/:id/messages", async (req) => {
        const { id } = req.params;
        const { full } = req.query;
        const convDir = resolveConversationDir(id);
        try {
            return await loadMessages(convDir, full === "1");
        }
        catch (err) {
            if (err instanceof HttpError)
                throw err;
            throw new HttpError(404, err?.message || "读取聊天记录失败");
        }
    });
    // 手动重新生成摘要缓存（summary + recent）
    app.post("/api/conversations/:id/regenerate-summary", async (req) => {
        const { id } = req.params;
        const convDir = resolveConversationDir(id);
        try {
            return await regenerateSummaries(id, convDir);
        }
        catch (err) {
            if (err instanceof HttpError)
                throw err;
            throw new HttpError(400, err?.message || "重新生成摘要失败");
        }
    });
    // 上传 zip（限 200MB）：归档到 data/zips/ 并解压成标准结构
    app.post("/api/conversations/upload", async (req, reply) => {
        if (!req.isMultipart?.()) {
            throw new HttpError(400, "需要 multipart/form-data 上传");
        }
        let file;
        try {
            file = await req.file({ limits: { fileSize: ZIP_MAX_BYTES } });
        }
        catch (err) {
            if (err?.code === "FST_REQ_FILE_TOO_LARGE")
                throw tooLarge();
            throw err;
        }
        if (!file)
            throw new HttpError(400, "未收到文件");
        let buf;
        try {
            buf = await file.toBuffer();
        }
        catch (err) {
            if (err?.code === "FST_REQ_FILE_TOO_LARGE" || file.file.truncated)
                throw tooLarge();
            throw err;
        }
        if (file.file.truncated)
            throw tooLarge();
        const { id } = await saveAndExtractUpload(file.filename || "聊天记录.zip", buf);
        reply.code(201);
        return { ok: true, id, conversation: await summarizeConversation(id, resolveConversationDir(id)) };
    });
    // 语音文件（支持 Range，由 @fastify/static sendFile 提供）
    app.get("/api/conversations/:id/voice/:file", async (req, reply) => {
        const { id, file } = req.params;
        const abs = resolveInConversation(id, join("聊天记录", "voice", file));
        if (!(await exists(abs))) {
            throw new HttpError(404, "语音文件不存在");
        }
        // 相对 dataDir 的路径，交给 @fastify/static（root=dataDir）
        const rel = `${id}/聊天记录/voice/${file}`;
        return reply.sendFile(rel);
    });
}
