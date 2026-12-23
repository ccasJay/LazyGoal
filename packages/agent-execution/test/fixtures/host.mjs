import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { executeSession } from "@lazygoal/agent-execution";

const [directory, inputJSON, mode = "normal"] = process.argv.slice(2);
const input = JSON.parse(inputJSON);
const checkpointFile = join(directory, "checkpoint.json");
const effects = join(directory, "effects.txt");
const marker = join(directory, "tool-receipt.json");
const lock = new DatabaseSync(join(directory, "writer.db"));
try {
    const checkpoint = await executeSession({
        store: {
            async exclusive(_id, use) {
                lock.exec("BEGIN EXCLUSIVE");
                try {
                    const saved = existsSync(checkpointFile) ? JSON.parse(readFileSync(checkpointFile, "utf8")) : undefined;
                    return await use(saved, async next => {
                        writeFileSync(checkpointFile + ".tmp", JSON.stringify(next), { mode: 0o600 });
                        renameSync(checkpointFile + ".tmp", checkpointFile);
                    });
                } finally {
                    lock.exec("ROLLBACK");
                }
            },
        },
        async decide(state) {
            if (!state.history.some(e => e.kind === "tool" || e.kind === "denied")) return { kind: "tool", name: "append", input: "line" };
            if (!state.history.some(e => e.kind === "question")) return { kind: "wait", question: "Deliver?" };
            return { kind: "complete", answer: state.history.at(-1).text };
        },
        async authorize() { return mode !== "deny"; },
        async execute(operation) {
            appendFileSync(effects, operation.id + "\n");
            writeFileSync(marker, JSON.stringify({ id: operation.id, output: "appended" }));
            // 在外部写入后、检查点提交前退出；下个进程不能继承任何内存。
            if (mode === "crash") process.exit(91);
            return "appended";
        },
        async receipt(operation) {
            if (mode !== "verify" || !existsSync(marker)) return undefined;
            const receipt = JSON.parse(readFileSync(marker, "utf8"));
            return receipt.id === operation.id ? { output: receipt.output } : undefined;
        },
    }, input);
    console.log(JSON.stringify(checkpoint));
} finally {
    lock.close();
}
