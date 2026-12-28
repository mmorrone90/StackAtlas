const fsp = require("node:fs/promises");
const { failure } = require("./identity.cjs");

function createAtomicWriter(file) {
  const tmp = file + ".tmp";
  let pendingOp = null;
  let running = null;

  async function drain() {
    await Promise.resolve();
    while (pendingOp) {
      const op = pendingOp;
      pendingOp = null;
      if (op.type === "remove") {
        await fsp.rm(file, { force: true });
        await fsp.rm(tmp, { force: true });
      } else {
        const payload =
          typeof op.payload === "function" ? op.payload() : op.payload;
        await fsp.writeFile(tmp, payload, { mode: 0o600 });
        await fsp.rename(tmp, file);
      }
    }
  }

  function start() {
    if (running) return running;
    running = drain()
      .catch(() => {})
      .finally(() => {
        running = null;
        if (pendingOp) start();
      });
    return running;
  }

  function write(payload) {
    pendingOp = { type: "write", payload };
    return start();
  }

  function remove() {
    pendingOp = { type: "remove" };
    return start();
  }

  async function flush() {
    while (running || pendingOp) {
      if (!running && pendingOp) start();
      await running;
    }
  }

  function hasPending() {
    return Boolean(running || pendingOp);
  }

  return { write, remove, flush, hasPending };
}

function createWorkspaceStore(file) {
  const writer = createAtomicWriter(file);
  let cache = null;

  async function init() {
    try {
      const raw = await fsp.readFile(file, "utf8");
      cache = JSON.parse(raw);
    } catch (e) {
      if (e && e.code === "ENOENT") {
        cache = null;
      } else {
        throw e;
      }
    }
    return cache;
  }

  function read() {
    return cache;
  }

  function persist(data) {
    cache = data;
    return writer.write(() => JSON.stringify(cache));
  }

  return {
    init,
    read,
    persist,
    flush: writer.flush,
    hasPending: writer.hasPending,
  };
}

async function runPool(items, concurrency, worker, { active = () => true } = {}) {
  if (!active()) throw failure("cancelled");
  if (!items.length) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array(items.length);
  const controller = new AbortController();
  let nextIndex = 0;
  let firstError = null;

  function fail(err) {
    if (!firstError) {
      firstError = err;
      controller.abort(err);
    }
  }

  async function runWorker() {
    while (!firstError) {
      if (!active()) {
        fail(failure("cancelled"));
        return;
      }
      const index = nextIndex++;
      if (index >= items.length) return;
      try {
        results[index] = await worker(items[index], index, controller.signal);
        if (!active()) {
          fail(failure("cancelled"));
          return;
        }
      } catch (err) {
        if (!active()) {
          fail(failure("cancelled"));
        } else {
          fail(err);
        }
        return;
      }
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  if (firstError) throw firstError;
  if (!active()) throw failure("cancelled");
  return results;
}

module.exports = {
  createAtomicWriter,
  createWorkspaceStore,
  runPool,
};
