import { existsSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
/** 从本文件所在目录向上找 pnpm-workspace.yaml，定位项目根 */
function findProjectRoot() {
    let dir = dirname(fileURLToPath(import.meta.url));
    for (let i = 0; i < 8; i++) {
        if (existsSync(join(dir, "pnpm-workspace.yaml")))
            return dir;
        const parent = dirname(dir);
        if (parent === dir)
            break;
        dir = parent;
    }
    return process.cwd();
}
export const projectRoot = findProjectRoot();
export const dataDir = process.env.DATA_DIR
    ? resolve(process.env.DATA_DIR)
    : join(projectRoot, "data", "records");
/** 上传的 zip 归档目录：与聊天记录目录（dataDir）平级，如 data/zips/ */
export const zipsDir = join(dirname(dataDir), "zips");
export const webDist = join(projectRoot, "web", "dist");
export const ZIP_MAX_BYTES = 200 * 1024 * 1024;
const SAFE_SEGMENT = /^[^/\\\0]+$/;
/** 校验单段路径（会话 id / 文件名），拒绝穿越与分隔符 */
export function isSafeSegment(seg) {
    if (!seg || seg === "." || seg === "..")
        return false;
    if (!SAFE_SEGMENT.test(seg))
        return false;
    if (seg.includes(".."))
        return false;
    return true;
}
/** 目录名安全化：去分隔符/控制字符/首尾点空格，限长（目录名有字节上限） */
export function cleanSegment(name) {
    let base = name
        .replace(/[\\/\0]/g, "_")
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .replace(/^\.+/, "")
        .replace(/[\s.]+$/, "")
        .trim();
    // 导出 zip 的通用文件名不作为会话名
    if (!base || base === "聊天记录")
        return "";
    return base.slice(0, 80);
}
/**
 * 会话目录名 = metadata.chat（不含时间段后缀，如 农业农村部中国农村网西南运营中心）。
 * chat 缺失时退化用上传文件名（导出 zip 都叫 聊天记录.zip，视为无名），再退化用 upload_<时间戳>。
 */
export function toSlug(chatName, fileName) {
    return (cleanSegment(chatName) ||
        cleanSegment(basename(fileName).replace(/\.zip$/i, "")) ||
        `upload_${Date.now()}`);
}
/** 解析会话目录，必须落在 dataDir 内 */
export function resolveConversationDir(id) {
    if (!isSafeSegment(id))
        throw badRequest("非法的会话 id");
    const dir = resolve(dataDir, id);
    if (!dir.startsWith(dataDir + sep))
        throw badRequest("非法的会话 id");
    return dir;
}
/** 解析会话内相对路径（如 聊天记录/voice/x.wav），必须落在会话目录内 */
export function resolveInConversation(id, rel) {
    const base = resolveConversationDir(id);
    const abs = resolve(base, rel);
    if (abs !== base && !abs.startsWith(base + sep)) {
        throw badRequest("非法的文件路径");
    }
    return abs;
}
export class HttpError extends Error {
    statusCode;
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}
export function badRequest(message) {
    return new HttpError(400, message);
}
