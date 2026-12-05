import { randomUUID } from "node:crypto";
import { cp, lstat, mkdir, readdir, readFile } from "node:fs/promises";
import { basename, isAbsolute, join } from "node:path";
import { parseArgs } from "node:util";

import {
    ensureProjectManifest,
    PROJECT_NAME_MAX_LENGTH,
    readProjectRegistry,
    resolveLazyGoalHomePaths,
    resolveProjectHomePaths,
    writeFileAtomic,
    writeProjectRegistry,
    type RegisteredProject,
} from "../packages/config/src/index";
import { RUN_END_STATUSES } from "../packages/runtime/src/index";
import { goalSnapshotCodec, GoalSnapshotProtocolError } from "../packages/storage/src/index";

async function migrate(apply: boolean): Promise<void> {
    const home = resolveLazyGoalHomePaths();
    const registryFile = home.projectRegistryFile;
    const text = await readFile(registryFile, "utf8");
    const document: unknown = JSON.parse(text);
    if (typeof document === "object" && document !== null && "schemaVersion" in document && document.schemaVersion === 2) {
        await readProjectRegistry(registryFile);
        console.log("The Desktop project registry already uses schema version 2.");
        return;
    }

    const projects = readLegacyProjects(document);
    const plans = [];
    for (const { workspaceId, workspaceRoot } of projects) {
        const source = join(home.workspacesDir, workspaceId, "goals");
        const histories = await readSettledHistories(source);
        const paths = resolveProjectHomePaths(home, randomUUID());
        const folder = { folderId: randomUUID(), path: workspaceRoot };
        const project: RegisteredProject = {
            projectId: paths.projectId,
            name: basename(workspaceRoot).trim().slice(0, PROJECT_NAME_MAX_LENGTH).trimEnd() || "Local project",
            mainFolderId: folder.folderId,
            folders: [folder],
        };
        plans.push({ project, paths, source, histories });
        console.log(`${project.name}: ${histories.length} readable, settled Goals to import.`);
    }
    if (!apply) {
        console.log("Dry run only. Quit LazyGoal before running with --apply.");
        return;
    }

    const backup = `${registryFile}.v1-${randomUUID()}.bak`;
    await writeFileAtomic(backup, text, true);
    for (const { paths, source, histories } of plans) {
        await mkdir(home.projectsDir, { recursive: true, mode: 0o700 });
        await mkdir(paths.projectDirectory, { mode: 0o700 });
        await ensureProjectManifest(paths);
        for (const name of histories) {
            await cp(join(source, name), join(paths.goalsDirectory, name), {
                recursive: true,
                force: false,
                errorOnExist: true,
                filter: async (path) => {
                    const entry = await lstat(path);
                    if (entry.isFile() || entry.isDirectory()) return true;
                    throw new Error(`Unsupported entry in Goal history: ${path}`);
                },
            });
        }
    }

    // 先准备历史目录，再发布登记表；中断时旧登记表与历史仍可读。
    if (await readFile(registryFile, "utf8") !== text) {
        throw new Error("The project registry changed during migration. Quit LazyGoal before retrying.");
    }
    await writeProjectRegistry(registryFile, plans.map(({ project }) => project));
    console.log(`Migrated ${plans.length} projects. Original registry: ${backup}`);
}

function readLegacyProjects(document: unknown): { workspaceId: string; workspaceRoot: string }[] {
    if (typeof document !== "object" || document === null || !("schemaVersion" in document)
        || document.schemaVersion !== 1 || !("projects" in document) || !Array.isArray(document.projects)) {
        throw new Error("Expected a schema version 1 Desktop project registry.");
    }

    const seen = new Set<string>();
    return document.projects.map((entry: unknown) => {
        if (typeof entry !== "object" || entry === null || !("workspaceId" in entry) || !("workspaceRoot" in entry)
            || typeof entry.workspaceId !== "string" || typeof entry.workspaceRoot !== "string"
            || !isAbsolute(entry.workspaceRoot) || entry.workspaceRoot.includes("\0")) {
            throw new Error("The legacy project registry contains an invalid workspace.");
        }
        const { workspaceId, workspaceRoot } = entry;
        // 旧 ID 可能按 Git 根生成，而登记的执行目录可以是仓库子目录。
        if (!/^[a-f0-9]{64}$/.test(workspaceId) || seen.has(workspaceId)) {
            throw new Error("The legacy project registry contains an invalid or duplicate workspace ID.");
        }
        seen.add(workspaceId);
        return { workspaceId, workspaceRoot };
    });
}

async function readSettledHistories(source: string): Promise<string[]> {
    const entries = await readdir(source, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
    });
    const histories: string[] = [];
    let skipped = 0;
    for (const entry of entries) {
        if (!entry.isDirectory()) {
            if (entry.isFile() && entry.name.endsWith(".json")) skipped += 1;
            continue;
        }
        if (entry.name === "catalog") continue;

        try {
            const snapshot = await readFile(join(source, entry.name, "snapshot.json"), "utf8");
            const goal = goalSnapshotCodec.decode(JSON.parse(snapshot));
            const status = goal.state.run.status;
            if (Buffer.from(goal.id, "utf8").toString("base64url") !== entry.name
                || !RUN_END_STATUSES.some((terminal) => terminal === status)) {
                skipped += 1;
                continue;
            }
            histories.push(entry.name);
        } catch (error) {
            if (!(error instanceof SyntaxError || error instanceof GoalSnapshotProtocolError)
                && (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
            skipped += 1;
        }
    }
    if (skipped > 0) console.log(`${skipped} unsupported, unreadable, or unsettled Goals remain in ${source}.`);
    return histories;
}

const { values } = parseArgs({ options: { apply: { type: "boolean", default: false } } });
try {
    await migrate(values.apply);
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
}
