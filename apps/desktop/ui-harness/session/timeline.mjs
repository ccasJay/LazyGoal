import { appendFile, readFile } from "node:fs/promises";
import { join } from "node:path";

export class TimelineFailure extends Error {}

export async function openTimeline(artifacts) {
  const path = join(artifacts, "timeline.jsonl");
  let contents;
  try { contents = await readFile(path, "utf8"); }
  catch (error) {
    if (error.code !== "ENOENT") throw new TimelineFailure(`Could not read the session timeline: ${path}`);
  }
  let seq = 1;
  if (contents) {
    try {
      if (!contents.endsWith("\n")) throw Error();
      const lineStart = contents.lastIndexOf("\n", contents.length - 2) + 1;
      const last = JSON.parse(contents.slice(lineStart, -1));
      if (!Number.isSafeInteger(last.seq) || last.seq < 1 || !Number.isSafeInteger(last.seq + 1)
          || !["begin", "issuing", "end"].includes(last.phase)) throw Error();
      seq = last.seq + 1;
    } catch {
      throw new TimelineFailure(`Incomplete or invalid timeline record: ${path}. Inspect earlier entries and start a new session.`);
    }
  }
  return {
    path,
    async append(entry) {
      try {
        await appendFile(path, JSON.stringify({ seq, at: new Date().toISOString(), ...entry }) + "\n",
          { mode: 0o600, flush: true });
      } catch {
        throw new TimelineFailure(`Could not append the session timeline (${entry.phase}): ${path}`);
      }
    },
  };
}
