const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createWorkspaceStore, runPool } = require("../storage.cjs");
const { vault } = require("../inbox.cjs");

test("workspace store caches state in memory and serializes concurrent persist calls without .tmp collisions", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stackatlas-ws-"));
  const file = path.join(dir, "workspace.json");
  try {
    const store = createWorkspaceStore(file);
    assert.equal(await store.init(), null);
    assert.equal(store.read(), null);

    // Fire 25 rapid concurrent persist calls; newest snapshot must win with no .tmp collisions.
    const promises = [];
    for (let i = 1; i <= 25; i++) {
      promises.push(
        store.persist({
          version: i,
          bills: [{ id: "b-" + i, approved: false }],
          ignored: [],
        }),
      );
      if (i % 5 === 0) await new Promise((r) => setTimeout(r, 2));
    }
    assert.equal(store.read().version, 25);
    await Promise.all(promises);
    await store.flush();

    assert.equal(store.hasPending(), false);
    assert.equal(fs.existsSync(file + ".tmp"), false);
    const onDisk = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(onDisk.version, 25);
    assert.equal(onDisk.bills[0].id, "b-25");

    // Re-initializing a fresh store loads the persisted snapshot asynchronously.
    const reloaded = createWorkspaceStore(file);
    const loaded = await reloaded.init();
    assert.equal(loaded.version, 25);
    assert.equal(reloaded.read().bills[0].id, "b-25");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("vault serializes concurrent async saves, skips unchanged encryption, and removes files when cleared", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stackatlas-vault-"));
  try {
    let encryptCalls = 0;
    let availableFlag = true;
    const mockStorage = {
      isEncryptionAvailable: () => availableFlag,
      getSelectedStorageBackend: () => "gnome_libsecret",
      encryptString: (str) => {
        encryptCalls++;
        return Buffer.from("enc:" + str, "utf8");
      },
      decryptString: (buf) => {
        const text = buf.toString("utf8");
        assert.ok(text.startsWith("enc:"));
        return text.slice(4);
      },
    };

    const store = vault(dir, mockStorage, "darwin", "accounts.bin");
    assert.deepEqual(store.load(), []);

    // Saving empty rows when already empty does not encrypt or write.
    store.save([]);
    assert.equal(encryptCalls, 0);
    await store.flush();
    assert.equal(fs.existsSync(path.join(dir, "accounts.bin")), false);

    // Rapid concurrent saves serialize safely and persist the latest state.
    for (let i = 1; i <= 15; i++) {
      store.save([{ id: "acc-1", last: i }]);
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 2));
    }
    await store.flush();
    assert.equal(fs.existsSync(path.join(dir, "accounts.bin.tmp")), false);

    // Reloading verifies valid encrypted file with latest value.
    const reloaded = vault(dir, mockStorage, "darwin", "accounts.bin");
    const rows = reloaded.load();
    assert.deepEqual(rows, [{ id: "acc-1", last: 15 }]);

    // Saving the exact same payload skips redundant encryptString calls.
    const beforeDedup = encryptCalls;
    reloaded.save([{ id: "acc-1", last: 15 }]);
    assert.equal(encryptCalls, beforeDedup);
    await reloaded.flush();

    // Locked storage throws synchronously before enqueueing writes.
    availableFlag = false;
    assert.throws(() => reloaded.save([{ id: "acc-1", last: 16 }]), {
      code: "locked",
    });
    availableFlag = true;

    // Saving empty array removes accounts.bin cleanly.
    reloaded.save([]);
    await reloaded.flush();
    assert.equal(fs.existsSync(path.join(dir, "accounts.bin")), false);
    assert.equal(fs.existsSync(path.join(dir, "accounts.bin.tmp")), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("runPool bounds concurrency, preserves order, and aborts in-flight workers on error", async () => {
  const items = [0, 1, 2, 3, 4, 5, 6, 7];
  let inFlight = 0;
  let maxInFlight = 0;
  const out = await runPool(items, 3, async (item) => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, (items.length - item) * 3));
    inFlight--;
    return item * 10;
  });
  assert.equal(maxInFlight, 3);
  assert.deepEqual(out, [0, 10, 20, 30, 40, 50, 60, 70]);

  let abortedCount = 0;
  await assert.rejects(
    runPool([0, 1, 2, 3, 4, 5], 4, async (item, _, signal) => {
      if (item === 1) {
        await new Promise((r) => setTimeout(r, 5));
        throw Object.assign(new Error("boom"), { code: "rate_limited", retryAfterMs: 5000 });
      }
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, 200);
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(t);
            abortedCount++;
            reject(signal.reason || new Error("aborted"));
          },
          { once: true },
        );
      });
      return item;
    }),
    (err) => err.code === "rate_limited" && err.retryAfterMs === 5000,
  );
  assert.ok(abortedCount >= 1);
});
