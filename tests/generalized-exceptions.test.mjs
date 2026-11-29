import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../exports/リンバスTRPG_戦術スキル期待値ランキング.html", import.meta.url), "utf8");
const script = html.match(/<script>\s*("use strict";[\s\S]*?)<\/script>/)[1];

function load() {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { id, type: "text", value: "", checked: true, textContent: "", innerHTML: "", hidden: false, nextElementSibling: { textContent: "" }, classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, setAttribute() {}, dataset: {} });
    return elements.get(id);
  };
  const document = {
    getElementById: id => (id === "persona-data" || id === "appendix-data") ? { textContent: html.match(new RegExp('<script id="' + id + '" type="application/json">([\\s\\S]*?)</script>'))[1] } : element(id),
    querySelector: sel => element(sel.replace(/^#/, "")),
    querySelectorAll: () => [],
    createElement: () => ({ click() {} })
  };
  const ctx = { document };
  vm.createContext(ctx);
  vm.runInContext(script + "\nglobalThis.api={records,flatDamage,damageValue,deferredSkillBonus,conditionModifierEnabled};", ctx);
  return Object.assign(ctx.api,{element});
}

const api = load();
const find = (p, s) => api.records.find(r => r.persona.name === p && r.skill.name === s);
const candidates = r => [...(r?.effectCandidates || []), ...(r?.passCandidates || [])];

test("reviewed dice whitelist is scoped and does not inflate every skill", () => {
  // 一般化して全レコードへ適用すると資源前提の d値/d数 が基礎EVへ合算される。
  // EV反映は原典照合済みの明示ホワイトリストに限定する。
  for (const name of ["MANUAL_DEFERRED", "MANUAL_STATE_EXCLUSIONS"]) {
    assert.ok(!html.includes(name), `${name} still hardcodes exceptions`);
  }
  assert.ok(html.includes("MANUAL_DICE_CANDIDATES"), "reviewed dice whitelist must remain");
  assert.ok(/p\.name!==m\.persona\|\|skill\.name!==m\.skill/.test(html), "dice whitelist must be scoped");
  const r = find("ジア家家主候補", "赤鳳");
  assert.equal(api.element("critRate").value || "0", "0", "critical probability defaults to 0%");
  assert.equal(api.damageValue(r), 72, "at 0% critical chance, unrelated d値 clauses must not be added to EV");
  const aedd = find("LCE E.G.O::AEDD", "とぐろを巻く");
  assert.equal(api.damageValue(aedd), 16, "resource-dependent d値 must stay out of EV");
});

test("replacement-before clause is excluded by shared scaling pattern", () => {
  const r = api.records.find(x => x.persona.name === "蜘蛛の巣 親指の親方" && x.skill.name === "失せろ！");
  assert.ok(r);
  assert.deepEqual(Array.from(api.flatDamage(r).flatDice), [10, 10]);
});

test("cross-skill deferred bonuses are collected by the source attribute", () => {
  const cases = [
    ["終止符事務所フィクサー ジェフタ", "次へ", "貫通威力増加2", 2],
    ["送刃事務所フィクサー二対", "牙を避ける", "斬撃威力増加1", 1],
    ["N社握らんとする者", "やめ・・・", "打撃威力増加1", 1]
  ];
  for (const [p, s, source, value] of cases) {
    const hits = candidates(find(p, s)).filter(x => x.source === source);
    assert.equal(hits.length, 1, `${p}/${s}: ${source} missing`);
    assert.equal(hits[0].value, value);
    assert.equal(hits[0].afterResolution, false);
  }
});

test("reviewed d値/d数 candidates are recorded only for the six audited skills", () => {
  const cases = [
    ["南部ディエーチ協会4課フィクサー レヴィ", "探求への狂気", "d数", 2],
    ["群れたハイエナムジュンべ フロル", "首を掻っ切る", "d数", 3],
    ["群れたハイエナムジュンべ フロル", "一点突破", "d数", 2],
    ["ヴィリーブ工房フィクサー ガブナー", "蒸気圧力臨界点", "d数", 2],
    ["ダンダダダダ工房所属フィクサー ヴェリテ", "集中射撃", "d値", 3],
    ["東部シ協会3課フィクサー", "閃弓", "d値", 0]
  ];
  for (const [p, s, label, value] of cases) {
    const hits = candidates(find(p, s)).filter(x => x.label === label && Number.isFinite(x.value) && x.value === value && /最大/.test(x.source || ""));
    assert.equal(hits.length, 1, `${p}/${s}: ${label}+${value} missing`);
    assert.equal(!!hits[0].diceCount, label === "d数");
    if (p === "東部シ協会3課フィクサー") assert.ok(hits[0].manualEastShiAim);
  }
  for (const [p, s] of [["ダンダダダダ工房所属フィクサー", "ダダダダダン"], ["LCE E.G.O::AEDD", "とぐろを巻く"]]) {
    assert.ok(!candidates(find(p, s)).some(x => /^d[数値]$/.test(x.label)), `${p}/${s} must not enter EV`);
  }
});

test("explicit RYU state choices replace the generic mutually-exclusive offset; other branches remain guarded", () => {
  const r1 = find("ロボトミーE.G.O:涙で研ぎ澄まされた剣", "アルカナ・ピアース");
  assert.equal(r1.manualMatchOffset || 0, 0, "RYU's explicit Guard/Pierce selector must not use the old fixed offset");
  assert.ok(candidates(r1).some(x => x.manualStateChoice === "protect" && /マッチ威力/.test(x.label)), "Guard match-power candidate remains selectable");
  assert.ok(candidates(r1).some(x => x.manualStateChoice === "pierce" && /d数/.test(x.label)), "Pierce d-count candidate remains selectable");
  assert.equal(candidates(r1).filter(x => x.manualExcluded).length, 0);
  const r2 = find("南部リウ協会5課フィクサー アニス", "メイド道南部陸式-鼓腹撃壌");
  assert.equal(r2.manualMatchOffset, 3);
  assert.equal(candidates(r2).filter(x => x.manualExcluded).length, 1);
  const r3 = find("南部リウ協会6課フィクサー ハンク", "旋炎体脚");
  assert.equal(candidates(r3).filter(x => x.manualNotApplied && /d値/.test(x.label)).length, 1, "only the unprovided emotion-level d-value branch is excluded");
});

test("conditions phrased with 〜との / 対象と are not treated as recipient changes", () => {
  const r = find("カジノ警備員 トウテツ", "もしかして…");
  assert.ok(candidates(r).some(x => x.source === "マッチ威力+2" && x.value === 2));
  const h = find("南部センク協会4課フィクサー ハムレット", "アタックオフォール");
  assert.ok(candidates(h).some(x => x.source === "マッチ威力+1" && x.value === 1));
});

test("raw-JSON-only audit agrees on all base EVs, deferred bonuses and weapon scores", () => {
  const root = new URL("..", import.meta.url);
  const out = execFileSync(process.execPath, ["tools/raw-json-independent-audit.mjs"], { cwd: root, encoding: "utf8" });
  const r = JSON.parse(out);
  assert.equal(r.baseChecked, 2467);
  assert.equal(r.skipUnparsedRoll, 0);
  assert.equal(r.mismatch, 0);
  assert.deepEqual(r.weapon.scores, [-2, -2, 3, -1, -1, 4, 0, 0, 5]);
  assert.equal(r.weapon.sum, 6);
  assert.equal(r.weapon.average, 1);
});

test("conditional gate audit finds no unexplained enable/disable mismatch", () => {
  const root = new URL("..", import.meta.url);
  const out = execFileSync(process.execPath, ["tools/conditional-gate-independent-audit.mjs"], { cwd: root, encoding: "utf8" });
  const r = JSON.parse(out);
  assert.equal(r.checked, 2262);
  assert.equal(r.mismatch, 0);
});

test("UI condition filters and selected EV agree across all records", () => {
  const root = new URL("..", import.meta.url);
  const out = execFileSync(process.execPath, ["tools/ui-filter-consistency-audit.mjs"], { cwd: root, encoding: "utf8" });
  const r = JSON.parse(out);
  assert.equal(r.checked, 2467);
  assert.equal(r.mismatch, 0);
});

test("recipient cross-cutting audit finds no misattributed grants", () => {
  const root = new URL("..", import.meta.url);
  const out = execFileSync(process.execPath, ["tools/recipient-audit.mjs"], { cwd: root, encoding: "utf8" });
  const r = JSON.parse(out);
  assert.equal(r.applied, 0);
  assert.equal(r.outsourcedLeaks, 0);
  assert.ok(r.selfExcludeClauses > 0 && r.outsourcedChecked > 0);
});

test("next-round effects have their own condition filter", () => {
  for (const r of api.records) {
    const d = api.deferredSkillBonus(r.persona, r.skill);
    if (!d.candidates.length) continue;
    const c = d.candidates[0];
    assert.ok(c.conditionCategories.includes("deferred"));
    assert.equal(api.conditionModifierEnabled(c), true);
    api.element("condDeferred").checked = false;
    assert.equal(api.conditionModifierEnabled(c), false);
    api.element("condDeferred").checked = true;
    return;
  }
  assert.fail("no deferred candidate found");
});

test("raw-JSON match-power audit finds no missing or extra candidates", () => {
  const root = new URL("..", import.meta.url);
  const out = execFileSync(process.execPath, ["tools/match-power-independent-audit.mjs"], { cwd: root, encoding: "utf8" });
  const r = JSON.parse(out);
  assert.equal(r.checked, 2467);
  assert.equal(r.missing, 0);
  assert.equal(r.extra, 0);
});

test("代わりに exclusive branches exclude opposite match-power candidates", () => {
  const cases = [
    ["ロボトミーE.G.O:涙で研ぎ澄まされた剣", "色褪せた信条", 1],
    ["ロボトミーE.G.O:涙で研ぎ澄まされた剣", "アルカナ・ピアース", 2],
    ["ロボトミーE.G.O::後悔 ハイド", "骸の上でわだかまる悔恨", 3]
  ];
  for (const [p, s, offset] of cases) {
    const r = find(p, s);
    assert.equal(r.manualMatchOffset, offset, `${p}/${s} offset`);
    const excluded = candidates(r).filter(x => x.manualExcluded);
    assert.equal(excluded.length, 1, `${p}/${s} excluded candidate`);
    assert.match(excluded[0].label, /マッチ威力/);
  }
});
