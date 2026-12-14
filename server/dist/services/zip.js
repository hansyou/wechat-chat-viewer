import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, basename } from "node:path";
import { spawn } from "node:child_process";
import { ZIP_MAX_BYTES, HttpError, badRequest, dataDir, zipsDir, cleanSegment, toSlug, } from "../lib/paths.js";
import { exists } from "../lib/fsutil.js";
import { readMetaHead, invalidateJsonCache } from "../lib/chatfile.js";
function run(cmd, args) {
    return new Promise((resolve, reject) => {
        const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (d) => (stdout += d));
        child.stderr.on("data", (d) => (stderr += d));
        child.on("error", (err) => {
            if (err.code === "ENOENT") {
                reject(badRequest("服务器缺少 unzip 命令，请先安装（如 apt install unzip / apk add unzip）"));
            }
            else {
                reject(err);
            }
        });
        child.on("close", (code) => resolve({ code: code ?? -1, stdout, stderr }));
    });
}
/** 列出 zip 条目并校验路径（防 Zip Slip） */
async function listAndValidate(zipPath) {
    const res = await run("unzip", ["-Z1", zipPath]);
    if (res.code !== 0) {
        throw badRequest(`ZIP 无法读取：${res.stderr.trim() || "格式损坏"}`);
    }
    const names = res.stdout.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!names.length)
        throw badRequest("ZIP 为空");
    for (const name of names) {
        if (name.startsWith("/") || name.includes("..") || name.includes("\\")) {
            throw badRequest(`ZIP 含非法路径条目：${name}`);
        }
    }
}
/** 在解压目录中寻找 聊天记录.json 所在的根（顶层 / 单层包裹 / 最多 3 层） */
async function locateRoot(dir) {
    if (await exists(join(dir, "聊天记录.json")))
        return dir;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith("__MACOSX"));
    if (dirs.length === 1) {
        const sub = join(dir, dirs[0].name);
        if (await exists(join(sub, "聊天记录.json")))
            return sub;
    }
    const found = await findJson(dir, 0);
    if (found)
        return dirname(found);
    throw badRequest("ZIP 中没有找到 聊天记录.json");
}
async function findJson(dir, depth) {
    if (depth > 3)
        return null;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
        if (e.isFile() && e.name === "聊天记录.json")
            return join(dir, e.name);
    }
    for (const e of entries) {
        if (e.isDirectory() && !e.name.startsWith("__MACOSX")) {
            const hit = await findJson(join(dir, e.name), depth + 1);
            if (hit)
                return hit;
        }
    }
    return null;
}
/** 写入归档 zip：<base>.zip、<base>_2.zip、<base>_3.zip…（重名加序号，永不覆盖） */
async function writeNumbered(dir, base, data) {
    await fs.mkdir(dir, { recursive: true });
    for (let n = 1; n < 1000; n++) {
        const p = join(dir, n === 1 ? `${base}.zip` : `${base}_${n}.zip`);
        try {
            await fs.writeFile(p, data, { flag: "wx" });
            return p;
        }
        catch (err) {
            if (err?.code !== "EEXIST")
                throw err;
        }
    }
    throw badRequest(`归档失败：${dir} 下同名 zip 过多`);
}
/**
 * 上传的 zip 导入：
 * 1. 解压校验（定位 聊天记录.json 所在根，读 metadata.chat）
 * 2. 会话目录名 = metadata.chat（不含时间段后缀）
 * 3. zip 归档到 data/zips/<会话名>/聊天记录[N].zip（重名加 _2/_3 序号，永不覆盖）
 * 4. 导入 data/records/<会话名>/聊天记录/；同名会话已存在则拒绝导入（合并多包功能规划中，见 AGENTS.md）
 * 解压失败时 zip 归档到 data/zips/_failed/ 供用户自行处理，不留残缺会话目录。
 */
export async function saveAndExtractUpload(fileName, data) {
    if (data.length > ZIP_MAX_BYTES) {
        throw new HttpError(413, "ZIP 超过 200MB，程序不解压；请在服务器上手动解压并按规范放好");
    }
    const tmp = join(tmpdir(), `wxzip-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    await fs.mkdir(tmp, { recursive: true });
    let archivedAt = null;
    try {
        const tmpZip = join(tmp, "聊天记录.zip");
        await fs.writeFile(tmpZip, data);
        await listAndValidate(tmpZip);
        const unpacked = join(tmp, "unpacked");
        await fs.mkdir(unpacked, { recursive: true });
        const res = await run("unzip", ["-q", "-o", tmpZip, "-d", unpacked]);
        if (res.code !== 0) {
            throw badRequest(`解压失败：${res.stderr.trim() || `unzip 退出码 ${res.code}`}`);
        }
        const srcRoot = await locateRoot(unpacked);
        const srcJson = join(srcRoot, "聊天记录.json");
        // 会话名从 metadata.chat 取（头部读取，不全量 parse）
        const chatName = String((await readMetaHead(srcJson)).chat ?? "").trim();
        invalidateJsonCache(srcJson); // 兜底解析可能缓存了临时文件，及时丢弃
        const slug = toSlug(chatName, fileName);
        archivedAt = await writeNumbered(join(zipsDir, slug), "聊天记录", data);
        const convDir = join(dataDir, slug);
        if (await exists(convDir)) {
            throw new HttpError(409, `会话已存在：${slug}，本次未导入（同一会话多个 zip 的合并功能规划中）`);
        }
        await fs.mkdir(convDir, { recursive: true });
        try {
            await fs.cp(srcRoot, join(convDir, "聊天记录"), { recursive: true, force: false });
            invalidateJsonCache();
        }
        catch (err) {
            await fs.rm(convDir, { recursive: true, force: true }).catch(() => { });
            throw err;
        }
        return { id: slug };
    }
    catch (err) {
        // zip 永远保留：能识别会话的已归档到 zips/<会话名>/，无法识别的放 zips/_failed/
        if (!archivedAt) {
            archivedAt = await writeNumbered(join(zipsDir, "_failed"), cleanSegment(basename(fileName).replace(/\.zip$/i, "")) || "聊天记录", data).catch(() => null);
        }
        const status = err instanceof HttpError ? err.statusCode : 400;
        const reason = err instanceof HttpError ? err.message : `解压失败：${err?.message || err}`;
        throw new HttpError(status, `${reason}${archivedAt ? `；zip 已归档：${archivedAt}` : ""}`);
    }
    finally {
        await fs.rm(tmp, { recursive: true, force: true }).catch(() => { });
    }
}
