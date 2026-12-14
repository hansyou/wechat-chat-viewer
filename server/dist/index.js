import Fastify from "fastify";
import compress from "@fastify/compress";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir, webDist, HttpError } from "./lib/paths.js";
import { conversationRoutes } from "./routes/conversations.js";
const PORT = Number(process.env.PORT || 9610);
async function main() {
    const app = Fastify({ logger: true });
    // 错误处理必须先于路由注册，否则路由捕获的是 Fastify 默认错误格式
    app.setErrorHandler((err, req, reply) => {
        if (err instanceof HttpError) {
            reply.code(err.statusCode).send({ error: err.message });
            return;
        }
        const status = err?.statusCode || 500;
        if (status < 500) {
            reply.code(status).send({ error: err?.message || "请求失败" });
            return;
        }
        req.log.error(err);
        reply.code(500).send({ error: "服务器内部错误" });
    });
    // gzip：只压 JSON API 响应（语音 Range、静态资源不动）
    await app.register(compress, {
        global: true,
        encodings: ["gzip", "deflate"],
        threshold: 1024,
        customTypes: (contentType) => contentType.includes("application/json"),
    });
    await app.register(multipart, {
        limits: { fileSize: 200 * 1024 * 1024, files: 1 },
    });
    // 数据文件静态能力（serve:false 只装饰 reply.sendFile，路由走业务接口）
    await app.register(fastifyStatic, {
        root: dataDir,
        prefix: "/api/files/",
        serve: false,
        decorateReply: true,
    });
    await app.register(conversationRoutes);
    // 生产：托管构建后的前端
    const hasDist = existsSync(join(webDist, "index.html"));
    if (hasDist) {
        await app.register(fastifyStatic, {
            root: webDist,
            prefix: "/",
            index: ["index.html"],
            decorateReply: false,
        });
        const indexHtml = readFileSync(join(webDist, "index.html"));
        app.setNotFoundHandler((req, reply) => {
            if (req.method === "GET" && !req.url.startsWith("/api")) {
                reply.type("text/html").send(indexHtml);
                return;
            }
            reply.code(404).send({ error: "Not Found" });
        });
    }
    if (!existsSync(dataDir)) {
        app.log.warn(`数据目录不存在：${dataDir}，请放置聊天记录或设置 DATA_DIR`);
    }
    await app.listen({ port: PORT, host: "0.0.0.0" });
}
main().catch((err) => {
    console.error(err);
    process.exit(1);
});
