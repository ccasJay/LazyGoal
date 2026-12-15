// 环回进程只桥接本次试验的管道，不接收长期凭据，也不连接互联网。
import { createServer } from "node:http";
import { createInterface } from "node:readline";

let active;
const server = createServer(async (req, res) => {
    if (active || req.method !== "POST" || req.url !== "/v1/chat/completions") {
        res.writeHead(400).end();
        return;
    }
    active = res;
    try {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
            size += chunk.length;
            if (size > 512 * 1024) throw new Error();
            chunks.push(chunk);
        }
        const request = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        process.stdout.write(JSON.stringify(request) + "\n");
    } catch {
        res.writeHead(400).end();
        active = undefined;
    }
});
server.listen(0, "127.0.0.1", () => {
    process.stdout.write(JSON.stringify({ port: server.address().port }) + "\n");
});

for await (const line of createInterface({ input: process.stdin })) {
    const reply = JSON.parse(line);
    if (reply.status) active.writeHead(reply.status, { "Content-Type": "text/event-stream" });
    if (reply.data) active.write(Buffer.from(reply.data, "base64"));
    if (reply.end) {
        active.end();
        active = undefined;
    }
}
server.close();
server.closeAllConnections();
