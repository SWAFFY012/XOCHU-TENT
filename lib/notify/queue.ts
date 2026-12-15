import { mkdirSync, writeFileSync, readdirSync, readFileSync, renameSync, unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

function directory() {
  const dir = join(process.cwd(), ".data", "telegram");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function enqueue(chat_id: string, text: string) {
  const id = randomUUID();
  const file = join(directory(), id);
  writeFileSync(file + ".tmp", JSON.stringify({ chat_id, text }), { mode: 0o600, flag: "wx" });
  renameSync(file + ".tmp", file + ".0.0.pending");
  return id;
}

// The rename is the exclusive claim, including when recovering an expired lease.
function move(from: string, to: string) {
  try {
    renameSync(from, to);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

export function claim() {
  const dir = directory();
  const batch = [];
  for (const name of readdirSync(dir)) {
    const [id, due, attempt, state] = name.split(".");
    if (state !== "pending" && state !== "leased") continue;
    if (Number(due) > Date.now()) continue;
    const lease = [Date.now() + 180000, Number(attempt) + 1, "leased", randomUUID()].join(".");
    const file = join(dir, id + "." + lease);
    if (!move(join(dir, name), file)) continue;
    const { chat_id, text } = JSON.parse(readFileSync(file, "utf8"));
    batch.push({ id, lease, chat_id, text });
    if (batch.length === 10) break;
  }
  return batch;
}

export function finish(id: string, lease: string, messageId: number, retryAfter = 0) {
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^\d+\.\d+\.leased\.[a-f0-9-]{36}$/.test(lease)) return false;
  const file = join(directory(), id + "." + lease);
  if (messageId > 0) {
    try {
      unlinkSync(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw error;
    }
    console.info("[telegram] accepted", id, messageId);
    return true;
  }
  const attempt = Number(lease.split(".")[1]);
  const seconds = Math.max(retryAfter, Math.min(3600, 60 * 2 ** (attempt - 1)));
  return move(file, join(directory(), [id, Date.now() + seconds * 1000, attempt, "pending"].join(".")));
}
