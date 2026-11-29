import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../exports/リンバスTRPG_戦術スキル期待値ランキング.html", import.meta.url), "utf8");
const script = html.match(/<script>\s*("use strict";[\s\S]*?)<\/script>/)?.[1];
assert.ok(script, "ranking script exists");
const arr = value => Array.from(value, n => Math.round(n * 100) / 100);

const defaults = {
  sort: { type: "select-one", value: "selected" },
  critRate: { type: "number", value: "0" },
  targetCount: { type: "number", value: "1" },
  ryuStateScenario: { type: "select-one", value: "pierce" },
  mentalStateScenario: { type: "select-one", value: "normal" },
  appendixRyuStateScenario: { type: "select-one", value: "unknown" },
  matchlockResistanceScenario: { type: "select-one", value: "unknown" },
  eastShiAimCount: { type: "number", value: "0" },
  includePassive: { type: "checkbox", checked: true },
  includeEffect: { type: "checkbox", checked: true },
  includeExtra: { type: "checkbox", checked: true },
  includeConditional: { type: "checkbox", checked: true },
  condStatus: { type: "checkbox", checked: true },
  condResource: { type: "checkbox", checked: true },
  condStats: { type: "checkbox", checked: true },
  condTeam: { type: "checkbox", checked: true },
  condTargetStatus: { type: "checkbox", checked: true },
  condTargetStats: { type: "checkbox", checked: true },
  condTargetType: { type: "checkbox", checked: true },
  condTargetAffiliation: { type: "checkbox", checked: true },
  condTrigger: { type: "checkbox", checked: true },
  condDeferred: { type: "checkbox", checked: true },
  condOther: { type: "checkbox", checked: true }
};

function load() {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      id,
      type: defaults[id]?.type || "text",
      value: defaults[id]?.value ?? "",
      checked: !!defaults[id]?.checked,
      textContent: "",
      innerHTML: "",
      hidden: false,
      nextElementSibling: { textContent: "" },
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener() {},
      setAttribute() {},
      dataset: {}
    });
    return elements.get(id);
  };
  const document = {
    getElementById: id => (id === "persona-data" || id === "appendix-data")
      ? (() => { const tag = '<script id="' + id + '" type="application/json">'; const start = html.indexOf(tag); const end = html.indexOf('</script>', start + tag.length); assert.ok(start >= 0 && end > start, id + ' JSON block exists'); return { textContent: html.slice(start + tag.length, end) }; })()
      : element(id),
    querySelector: sel => element(sel.replace(/^#/, "")),
    querySelectorAll: () => [],
    createElement: () => ({ click() {} })
  };
  const ctx = { document };
  vm.createContext(ctx);
  vm.runInContext(script + "\nglobalThis.api={records,flatDamage,conditionalPerDie,conditionalBonus,dieMetric,candidateValue,conditionModifierEnabled,matchPowerPerDie,critRateValue};", ctx);
  return { api: ctx.api, element };
}

const find = (api, persona, skill) => api.records.find(r => r.persona.name === persona && r.skill.name === skill);

test("critical probability is explicit and clamped; keywords do not imply 100%", () => {
  const { api, element } = load();
  assert.equal(api.critRateValue(), 0);
  element("critRate").value = "25";
  assert.equal(api.critRateValue(), 0.25);
  element("critRate").value = "100";
  assert.equal(api.critRateValue(), 1);
  element("critRate").value = "150";
  assert.equal(api.critRateValue(), 1);
});

test("d-value changes are converted using dice count and sign", () => {
  const { api } = load();
  const make = (roll, value) => ({
    dieRows: [{ roll, base: 0 }],
    passCandidates: [],
    effectCandidates: [{
      label: "d値", value, diceValue: true, diceCount: false,
      conditional: true, targets: [0], afterResolution: false,
      excludedRecipient: false, recipientUnresolved: false,
      conditionCategories: ["stats"], targetConditions: []
    }]
  });
  assert.equal(api.conditionalPerDie(make("3d6", 1), 0), 1);
  assert.equal(api.conditionalPerDie(make("4d4", 4), 0), 4);
  assert.equal(api.conditionalPerDie(make("-2d6", 1), 0), 1);
});

test("d-count changes retain their die-face expectation on additive and subtractive dice", () => {
  const { api } = load();
  const make = (roll, value) => ({
    dieRows: [{ roll, base: 0 }],
    passCandidates: [],
    effectCandidates: [{
      label: "d数", value, diceValue: false, diceCount: true,
      conditional: true, targets: [0], afterResolution: false,
      excludedRecipient: false, recipientUnresolved: false,
      conditionCategories: ["stats"], targetConditions: []
    }]
  });
  assert.equal(api.conditionalPerDie(make("3d6", 1), 0), 3.5);
  assert.equal(api.conditionalPerDie(make("-2d6", -1), 0), 3.5);
});

test("East Shi aim count applies damage, replacement critical damage, and d-value together", () => {
  const { api } = load();
  const r = find(api, "東部シ協会3課フィクサー", "閃弓");
  assert.ok(r);
  r.manualEastShiAimCount = 4;
  const damage = api.flatDamage(r);
  assert.deepEqual(arr(damage.flatDice), [30], "base 狙撃姿勢 +14 plus aim +16");
  assert.deepEqual(arr(damage.critDice), [60], "base critical +16 plus replacement aim +44");
  assert.equal(api.conditionalPerDie(r, 0), 4, "skill d値+4 adds four to the skill die value");
  r.manualEastShiAimCount = 0;
  const zero = api.flatDamage(r);
  assert.deepEqual(arr(zero.flatDice), [14]);
  assert.deepEqual(arr(zero.critDice), [16]);
  assert.equal(api.conditionalPerDie(r, 0), 0);
});

test("Eshka confusion adds the explicit cumulative +4 per die", () => {
  const { api } = load();
  const r = find(api, "ロボトミーE.G.O::提灯 エシュカ", "強迫性猛襲捕食");
  assert.ok(r);
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [0, 0, 0, 0]);
  r.manualMentalStateScenario = "morale";
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [2, 2, 2, 2]);
  r.manualMentalStateScenario = "confused";
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [4, 4, 4, 4]);
});

test("base RYU state-dependent match power is exclusive", () => {
  const { api } = load();
  const guarded = find(api, "ロボトミーE.G.O:涙で研ぎ澄まされた剣", "色褪せた信条");
  assert.ok(guarded);
  guarded.manualStateScenario = "protect";
  assert.equal(api.matchPowerPerDie(guarded, 0), 1);
  guarded.manualStateScenario = "pierce";
  assert.equal(api.matchPowerPerDie(guarded, 0), 0);

  const pierceSkill = find(api, "ロボトミーE.G.O:涙で研ぎ澄まされた剣", "アルカナ・ピアース");
  assert.ok(pierceSkill);
  pierceSkill.manualStateScenario = "protect";
  assert.equal(api.matchPowerPerDie(pierceSkill, 0), 2);
  pierceSkill.manualStateScenario = "pierce";
  assert.equal(api.matchPowerPerDie(pierceSkill, 0), 0);
});

test("Appendix RYU fixed HP damage is not assumed without Pierce state", () => {
  const { api } = load();
  const r = find(api, "ロボトミーE.G.O::涙で研ぎ澄まされた剣 RYU", "絶望に笑みが零れ");
  assert.ok(r);
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [0, 0]);
  r.manualAppendixRyuStateScenario = "guard";
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [0, 0]);
  r.manualAppendixRyuStateScenario = "pierce";
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [7, 7]);
});

test("Matchlock Ege uses fixed 10 or replacement 25, never both", () => {
  const { api } = load();
  const r = find(api, "マッチロック工房代表 エーゲ", "心臓破りの一撃");
  assert.ok(r);
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [0]);
  r.manualTargetResistanceScenario = "normal";
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [10]);
  r.manualTargetResistanceScenario = "weak";
  assert.deepEqual(arr(api.flatDamage(r).flatDice), [25]);
});

test("Flame Fist fuel replacement and W Corp B hit-count branch stay out of baseline EV", () => {
  const { api } = load();
  const flame = find(api, "炎拳事務所フィクサー", "焼き尽くす");
  assert.ok(flame);
  assert.deepEqual(arr(api.flatDamage(flame).flatDice), [5, 5], "independent fixed damage remains; fuel +1/+3 replacement is excluded");

  const wcorp = find(api, "W社3級整理要員B", "空間切断");
  assert.ok(wcorp);
  const values = api.flatDamage(wcorp).flatDice;
  assert.ok(values.every(value => value === 0), `unexpected baseline damage branch: ${values}`);
});

test("Yuro Momo target-vibration match modifier is preserved while self-vibration branch is unresolved", () => {
  const { api } = load();
  const r = find(api, "20区ユロージヴィ団長 モモ", "あなたが犯人だね！");
  assert.ok(r);
  const all = [...(r.passCandidates || []), ...(r.effectCandidates || [])];
  const target = all.filter(x => /マッチ威力/.test(String(x.label || "")) && /対象の振動/.test(String(x.context || "") + String(x.source || "")));
  const self = all.filter(x => /自分の振動|自身の振動/.test(String(x.context || "") + String(x.source || "")));
  assert.ok(target.length > 0, "target vibration candidate exists");
  assert.ok(target.every(x => !x.manualNotApplied), "target-side candidate is retained");
  assert.ok(self.length > 0, "self-vibration candidate exists");
  assert.ok(self.every(x => x.manualNotApplied), "self-side resource branch is marked uncalculated");
});

test("Anis +45 conditional bonus is classified as die power, not skill power", () => {
  const { api } = load();
  const r = find(api, "南部シ協会4課部長 アニス", "決死の境界線");
  assert.ok(r);
  const candidates = [...(r.passCandidates || []), ...(r.effectCandidates || [])];
  const bonus = candidates.find(x => /威力\+45/.test(String(x.source || "")));
  assert.ok(bonus);
  assert.equal(bonus.label, "ダイス威力");
});
