import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import PocketBase, { type ClientResponseError } from "pocketbase";
import { EventSource } from "eventsource";

// Node has no built-in EventSource, but the PocketBase client needs it for realtime updates.
Object.assign(globalThis, { EventSource });

export const CODE = "nur-fuer-die-wg";
const ADMIN = ["admin@example.com", "langes-admin-passwort"] as const;

export const id = (pb: PocketBase) => pb.authStore.record!.id;
export const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: ClientResponseError) => e.status,
  );
export const account = (
  name: string,
  inviteCode = CODE,
  password = "langes-passwort",
) => ({
  name,
  email: `${name.toLowerCase()}@example.com`,
  password,
  passwordConfirm: password,
  color: "petrol",
  inviteCode,
});

/** Script errors and failed jobs. The server writes its log only after three quiet seconds. */
export async function scriptErrors(admin: PocketBase, level: number) {
  await new Promise((r) => setTimeout(r, 3500));
  const logs = await admin.logs.getList(1, 500, {
    filter: `level >= ${level}`,
  });
  return logs.items
    .map((l) => `${l.message} ${JSON.stringify(l.data)}`)
    .filter((l) =>
      /TypeError|ReferenceError|GoError|cron|\w failed \{/.test(l),
    );
}

/** Starts a real PocketBase with an empty database. POCKETBASE_BIN points to the binary from server/. */
export async function startServer(
  port: number,
  env: Record<string, string> = {},
) {
  const bin = process.env.POCKETBASE_BIN;
  if (!bin)
    throw new Error("Bitte POCKETBASE_BIN auf das PocketBase-Programm setzen.");
  const url = `http://127.0.0.1:${port}`;
  const data = mkdtempSync(join(tmpdir(), "wg-"));
  const dir = join(import.meta.dirname, "../pocketbase");
  const flags = [
    `--dir=${data}`,
    `--hooksDir=${dir}/pb_hooks`,
    `--migrationsDir=${dir}/pb_migrations`,
    // The built web app, only needed by ui.test.ts
    `--publicDir=${join(import.meta.dirname, "../dist")}`,
  ];
  const options = {
    env: {
      ...process.env,
      WG_INVITE_CODE: CODE,
      // Nothing listens here, so tests never ask a real service
      WG_OUTSIDE_TEST_URL: "http://127.0.0.1:9",
      ...env,
    },
  };
  spawnSync(bin, ["superuser", "upsert", ...ADMIN, ...flags], options);
  const server: ChildProcess = spawn(
    bin,
    ["serve", `--http=127.0.0.1:${port}`, ...flags],
    options,
  );
  let output = "";
  server.stdout?.on("data", (d) => (output += d));
  server.stderr?.on("data", (d) => (output += d));

  const client = () => {
    const pb = new PocketBase(url);
    pb.autoCancellation(false);
    return pb;
  };
  const stop = async () => {
    const gone = new Promise((resolve) => server.once("exit", resolve));
    if (server.kill()) await gone;
    rmSync(data, { recursive: true, force: true, maxRetries: 5 });
  };
  const moveIn = async (name: string) => {
    const pb = client();
    const { email, password } = account(name);
    await pb.collection("users").create(account(name));
    await pb.collection("users").authWithPassword(email, password);
    return pb;
  };
  const admin = async () => {
    const pb = client();
    await pb.collection("_superusers").authWithPassword(...ADMIN);
    return pb;
  };
  for (let i = 0; i < 100; i++) {
    const ready = await fetch(`${url}/api/health`).then(
      (r) => r.ok,
      () => false,
    );
    if (ready)
      return { url, client, moveIn, admin, stop, output: () => output };
    await new Promise((r) => setTimeout(r, 100));
  }
  await stop();
  throw new Error(`PocketBase startet nicht:\n${output}`);
}
