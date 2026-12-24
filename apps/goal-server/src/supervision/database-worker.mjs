import { DatabaseSync } from "node:sqlite";
import { parentPort, workerData } from "node:worker_threads";
import { randomUUID } from "node:crypto";

const applicationId = 0x4c475350;
const { path, role } = workerData;
if (!parentPort || !["reader", "writer"].includes(role)) throw Error("Invalid database worker");
const db = new DatabaseSync(path, { readOnly: role === "reader" });
db.exec("PRAGMA busy_timeout=3500; PRAGMA foreign_keys=ON;");
const id = db.prepare("PRAGMA application_id").get().application_id;
const version = db.prepare("PRAGMA user_version").get().user_version;
const present = db.prepare("SELECT count(*) AS n FROM sqlite_schema").get().n;
if (!(id === applicationId && version === 1) && !(role === "writer" && !present && !id && !version)) {
    throw Error("Unsupported supervision database format");
}
if (role === "writer") {
    db.exec("PRAGMA journal_mode=WAL");
    db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS connections(id TEXT PRIMARY KEY, label TEXT NOT NULL, endpoint TEXT NOT NULL, secret TEXT NOT NULL, revision INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS environments(id TEXT PRIMARY KEY, supervisor TEXT UNIQUE NOT NULL, name TEXT NOT NULL, repository TEXT NOT NULL, bindings TEXT NOT NULL, workers INTEGER NOT NULL);
        PRAGMA application_id=${applicationId}; PRAGMA user_version=1; COMMIT`);
}
const read = {
    snapshot() {
        return {
            connections: db.prepare("SELECT id, label, endpoint, revision FROM connections ORDER BY rowid").all(),
            environments: db.prepare("SELECT * FROM environments ORDER BY rowid").all().map(row => ({
                ...row, repository: JSON.parse(row.repository), bindings: JSON.parse(row.bindings),
            })),
        };
    },
    connection({ id }) { return db.prepare("SELECT * FROM connections WHERE id=?").get(id) ?? null; },
};
const write = {
    connection({ label, endpoint, secret, id, revision }) {
        if (id == null) {
            const key = randomUUID();
            db.prepare("INSERT INTO connections VALUES(?,?,?,?,1)").run(key, label, endpoint, secret);
            return key;
        }
        if (db.prepare("UPDATE connections SET label=?, endpoint=?, secret=?, revision=revision+1 WHERE id=? AND revision=?")
            .run(label, endpoint, secret, id, revision).changes !== 1) throw Error("Connection changed");
        return id;
    },
    environment({ name, repository, bindings, workers }) {
        for (const role of ["assistant", "supervisor", "worker", "verifier"]) {
            const binding = bindings[role];
            const row = db.prepare("SELECT revision FROM connections WHERE id=?").get(binding.connectionId);
            if (!row || row.revision !== binding.revision) throw Error("Connection changed");
        }
        const key = randomUUID();
        db.prepare("INSERT INTO environments VALUES(?,?,?,?,?,?)").run(key, randomUUID(), name, JSON.stringify(repository), JSON.stringify(bindings), workers);
        return key;
    },
};
parentPort.on("message", request => {
    if (typeof request?.id !== "number" || !Object.hasOwn(role === "reader" ? read : write,request.method)) {
        throw Error("Invalid database request");
    }
    try {
        if (role === "writer") db.exec("BEGIN IMMEDIATE");
        const result = (role === "reader" ? read : write)[request.method](request.input);
        if (role === "writer") db.exec("COMMIT");
        parentPort.postMessage({ id: request.id, ok: true, result });
    } catch (error) {
        if (db.isTransaction) db.exec("ROLLBACK");
        parentPort.postMessage({ id: request.id, ok: false, error: error.message === "Connection changed" ? error.message : "Database command failed" });
    }
});
parentPort.postMessage({ready:true});
