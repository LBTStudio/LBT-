import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const core = readFileSync(new URL("../js/core.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../js/App.js", import.meta.url), "utf8");
const backup = readFileSync(new URL("../js/cloud-backup.js", import.meta.url), "utf8");
const generator = readFileSync(new URL("../js/generator.js", import.meta.url), "utf8");

function loadDownloader({ clickError = null } = {}) {
  const events = [];
  const timers = [];
  const revoked = [];
  const anchor = {
    style: {},
    click() {
      events.push("click");
      if (clickError) throw clickError;
    },
    remove() { events.push("remove"); }
  };
  const document = {
    body: {
      appendChild(node) {
        assert.equal(node, anchor);
        events.push("append");
      }
    },
    createElement(tag) {
      assert.equal(tag, "a");
      return anchor;
    }
  };
  const URL = {
    createObjectURL(blob) {
      assert.equal(blob.size, 123);
      events.push("create");
      return "blob:lbt-test";
    },
    revokeObjectURL(value) {
      revoked.push(value);
      events.push("revoke");
    }
  };
  const window = {};
  const context = {
    window, document, URL, console,
    setTimeout(callback, delay) {
      timers.push({ callback, delay });
      events.push("timer");
      return timers.length;
    }
  };
  vm.createContext(context);
  vm.runInContext(core, context);
  return { api: window.LBT_core, anchor, events, timers, revoked };
}

test("BlobダウンロードはDOMへ追加して同期的に開始し、60秒後にURLを解放する", () => {
  const state = loadDownloader();
  assert.equal(state.api.downloadBlob({ size: 123 }, "account-backup.json"), true);
  assert.equal(state.anchor.href, "blob:lbt-test");
  assert.equal(state.anchor.download, "account-backup.json");
  assert.equal(state.anchor.rel, "noopener");
  assert.deepEqual(state.events, ["create", "append", "click", "remove", "timer"]);
  assert.equal(state.timers.length, 1);
  assert.equal(state.timers[0].delay, 60_000);
  assert.deepEqual(state.revoked, []);
  state.timers[0].callback();
  assert.deepEqual(state.revoked, ["blob:lbt-test"]);
});

test("クリック開始に失敗したBlob URLは残さず、例外を呼び出し元へ返す", () => {
  const failure = new Error("download blocked");
  const state = loadDownloader({ clickError: failure });
  assert.throws(() => state.api.downloadBlob({ size: 123 }, "failed.json"), /download blocked/);
  assert.deepEqual(state.events, ["create", "append", "click", "revoke", "remove"]);
  assert.deepEqual(state.revoked, ["blob:lbt-test"]);
  assert.equal(state.timers.length, 0);
});

test("作業状態・所持ライブラリ・全アカウントJSON・共有HTMLは共通ダウンロードへ集約する", () => {
  const appExports = app.slice(app.indexOf("function exportState(state)"), app.indexOf("/* T26: セーブデータ"));
  const backupDownload = backup.slice(backup.indexOf("function downloadText("), backup.indexOf("function downloadSnapshot("));
  const shareDownload = generator.slice(generator.indexOf("async download() {"), generator.indexOf("async publish() {"));

  assert.match(core, /const DOWNLOAD_URL_REVOKE_DELAY_MS = 60_000/);
  assert.match(core, /window\.LBT_core = Object\.freeze\([\s\S]*?downloadBlob,/);
  assert.match(appExports, /window\.LBT_core\.downloadBlob\(blob, filename\)/);
  assert.equal(appExports.split(String.raw`<>|\\s]+`).length - 1, 0, "whitespace escape is not double-escaped");
  assert.equal(appExports.split(String.raw`<>|\s]+`).length - 1, 3, "all export filenames remove whitespace");
  assert.match(appExports, /window\.LBT_core\.downloadBlob\(blob, `\$\{cn\}_owned-library_lbt\.json`)/);
  assert.match(backupDownload, /window\.LBT_core\.downloadBlob\(blob, name\)/);
  assert.match(shareDownload, /window\.LBT_core\.downloadBlob\(blob, filename\)/);
  assert.doesNotMatch(appExports + backupDownload + shareDownload, /URL\.createObjectURL|URL\.revokeObjectURL/);
});
