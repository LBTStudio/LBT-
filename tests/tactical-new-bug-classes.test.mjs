import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../exports/リンバスTRPG_戦術スキル期待値ランキング.html", import.meta.url), "utf8");
const script = html.match(/<script>\s*("use strict";[\s\S]*?)<\/script>/)[1];
const arr = value => Array.from(value, n => Math.round(n * 100) / 100);
const defaults = {
  sort: { type: "select-one", value: "selected" },
  critRate: { type: "number", value: "0" },
  ryuStateScenario: { type: "select-one", value: "protect" },
  mentalStateScenario: { type: "select-one", value: "normal" },
  appendixRyuStateScenario: { type: "select-one", value: "unknown" },
  matchlockResistanceScenario: { type: "select-one", value: "unknown" },
  eastShiAimCount: { type: "number", value: "0" },
  targetCount: { type: "number", value: "1" },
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
    if (!elements.has(id)) elements.set(id, { id, type: defaults[id]?.type || "text", value: defaults[id]?.value || "", checked: !!defaults[id]?.checked, textContent: "", innerHTML: "", hidden: false, nextElementSibling: { textContent: "" }, classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, setAttribute() {}, dataset: {} });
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
  vm.runInContext(script + "\nglobalThis.api={records,flatDamage,conditionalPerDie,conditionalBonus,dieMetric,candidateValue,conditionModifierEnabled,matchPowerPerDie,damageValue,critRateValue};", ctx);
  return { ctx, element };
}

const find = (api, p, s) => api.records.find(r => r.persona.name === p && r.skill.name === s);

test("速度d値 is not applied to skill dice", () => {
  const { ctx } = load();
  const A = ctx.api;
  for (const r of A.records) {
    for (const field of ["passCandidates", "effectCandidates"]) {
      for (const x of (r[field] || [])) {
        if (!A.conditionModifierEnabled(x, true)) continue;
        assert.ok(!/^速度d値/.test(String(x.source || "")), `${r.persona.name}/${r.skill.name} still applies 速度d値`);
      }
    }
  }
});

test("対象数1名ごとにダメージ量+4 is counted once, not doubled by generic dmg regex", () => {
  const { ctx } = load();
  const r = find(ctx.api, "蜘蛛の巣 小指の子方", "落星一殺");
  assert.ok(r);
  assert.deepEqual(arr(ctx.api.flatDamage(r).flatDice), [4]);
});

test("Anis S4 keeps critical failure damage outside match power and classifies +45 as die power", () => {
  const { ctx } = load();
  const A = ctx.api;
  const r = find(A, "南部シ協会4課部長 アニス", "決死の境界線");
  assert.ok(r);
  assert.equal(A.matchPowerPerDie(r, 0), 0, "failure-only -44 is not match power");
  assert.deepEqual(Array.from(A.flatDamage(r).flatDice), [0], "failure-only -44 is not ordinary damage");
  assert.equal(A.critRateValue(r), 0, "critical event text is not a 100% critical rate");
  const diePower = r.effectCandidates.find(x => x.label === "ダイス威力" && x.value === 45);
  assert.ok(diePower, "conditional +45 remains a die-power modifier");
  assert.deepEqual(Array.from(diePower.conditionCategories), ["stats"]);
  assert.ok(!r.effectCandidates.some(x => /-44/.test(String(x.source || ""))));
  assert.ok(r.passCandidates.find(x => x.manualNotApplied), "unverified Quick supply must be explicitly excluded");
  assert.equal(A.conditionalPerDie(r, 0, "all"), 45, "only the verified conditional die-power modifier is included");
});

test("critical damage uses the explicit probability input rather than text mentions", () => {
  const { ctx, element } = load();
  const r = find(ctx.api, "南部シ協会4課部長 アニス", "決死の境界線");
  assert.ok(r);
  element("critRate").value = "50";
  assert.equal(ctx.api.critRateValue(r), 0.5);
});

test("core RYU treats Guard and Pierce as mutually exclusive selectable scenarios", () => {
  const { ctx, element } = load();
  const A = ctx.api;
  const persona = "ロボトミーE.G.O:涙で研ぎ澄まされた剣";
  const s1 = find(A, persona, "色褪せた信条");
  const s2 = find(A, persona, "悲痛の宿る剣");
  const s4 = find(A, persona, "アルカナ・ピアース");
  assert.ok(s1 && s2 && s4);

  element("includeConditional").checked = true;
  element("includePassive").checked = true;
  element("includeEffect").checked = true;
  element("ryuStateScenario").value = "protect";
  assert.equal(A.matchPowerPerDie(s1, 0), 1, "Guard S1 match power only");
  assert.equal(A.matchPowerPerDie(s4, 0), 2, "Guard S4 match power only");
  assert.deepEqual(Array.from(A.flatDamage(s2).flatDice), [0, 0], "Guard does not receive Pierce-only fixed HP damage");
  assert.deepEqual(Array.from(s4.dieRows, (_, i) => A.dieMetric(s4, i).all), [15, 15, 15], "Guard includes +2 match power and target-Sinking power, but excludes the subtractive d-count modifier");

  element("ryuStateScenario").value = "pierce";
  for (const r of A.records) if (r.persona.name === persona) r.manualStateScenario = "pierce";
  assert.equal(A.matchPowerPerDie(s1, 0), 0, "Pierce excludes Guard S1 match power");
  assert.equal(A.matchPowerPerDie(s4, 0), 0, "Pierce excludes Guard S4 match power");
  assert.deepEqual(Array.from(A.flatDamage(s2).flatDice), [7, 7], "Pierce applies two conditional fixed HP effects");
  assert.deepEqual(Array.from(s4.dieRows, (_, i) => A.dieMetric(s4, i).all), [18.5, 18.5, 18.5], "Pierce d-count modifier adds 5.5 per die alongside target-Sinking power");
});

test("Eshka S4 morale and confusion are mutually exclusive damage branches", () => {
  const { ctx, element } = load();
  const A = ctx.api;
  const persona = "ロボトミーE.G.O::提灯 エシュカ";
  const r = find(A, persona, "強迫性猛襲捕食");
  assert.ok(r);
  assert.deepEqual(Array.from(A.flatDamage(r).flatDice), [0, 0, 0, 0], "no mental-state assumption means no conditional +2");
  element("mentalStateScenario").value = "morale";
  r.manualMentalStateScenario = "morale";
  assert.deepEqual(Array.from(A.flatDamage(r).flatDice), [2, 2, 2, 2], "low morale selects only its +2 branch");
  element("mentalStateScenario").value = "confused";
  r.manualMentalStateScenario = "confused";
  assert.deepEqual(Array.from(A.flatDamage(r).flatDice), [4, 4, 4, 4], "confusion uses the additional +2 clause for cumulative +4");
});

test("Appendix RYU fixed HP damage requires an explicitly selected Pierce state", () => {
  const { ctx } = load();
  const r = find(ctx.api, "ロボトミーE.G.O::涙で研ぎ澄まされた剣 RYU", "絶望に笑みが零れ");
  assert.ok(r);
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).flatDice), [0, 0], "unknown initial SAN state is not guessed");
  r.manualAppendixRyuStateScenario = "guard";
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).flatDice), [0, 0], "Guard does not receive Pierce-only fixed damage");
  r.manualAppendixRyuStateScenario = "pierce";
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).flatDice), [7, 7], "Pierce applies +7 on each hit");
});

test("Matchlock Ege fixed damage uses one resistance branch, never both", () => {
  const { ctx } = load();
  const r = find(ctx.api, "マッチロック工房代表 エーゲ", "心臓破りの一撃");
  assert.ok(r);
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).flatDice), [0], "unknown resistance adds neither branch");
  r.manualTargetResistanceScenario = "normal";
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).flatDice), [10], "ordinary resistance applies fixed 10");
  r.manualTargetResistanceScenario = "weak";
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).flatDice), [25], "weak resistance replaces 10 with fixed 25");
});

test("East Shi S4 aim count selects flat and critical branches independently", () => {
  const { ctx, element } = load();
  const r = find(ctx.api, "東部シ協会3課フィクサー", "閃弓");
  assert.ok(r);
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).flatDice), [14], "default aim count zero does not assume maximum aim");
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).critDice), [0]);
  const aimDValue=[...(r.passCandidates||[]),...(r.effectCandidates||[])].find(x=>x.manualEastShiAim);
  assert.ok(aimDValue,"aim-derived d-value remains a manually reviewed candidate");
  element("includeConditional").checked=true;
  element("includeEffect").checked=true;
  element("condStats").checked=true;
  r.manualEastShiAimCount = 0;
  const zeroAimConditional=ctx.api.conditionalPerDie(r,0,"all");
  r.manualEastShiAimCount = 4;
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).flatDice), [30], "four aim stacks add flat +16 plus the stance bonus");
  assert.deepEqual(Array.from(ctx.api.flatDamage(r).critDice), [44], "four aim stacks replace critical +16 with +44");
  const fourAimConditional=ctx.api.conditionalPerDie(r,0,"all");
  assert.equal(fourAimConditional-zeroAimConditional,4,"four selected aim counts add +4 d-value per die");
});

test("Fuel and hit-count clauses stay out of baseline EV without the required state", () => {
  const { ctx } = load();
  const flame = find(ctx.api, "炎拳事務所フィクサー", "焼き尽くす");
  const wcorp = find(ctx.api, "W社3級整理要員B", "空間切断");
  assert.ok(flame && wcorp);
  assert.deepEqual(Array.from(ctx.api.flatDamage(flame).flatDice), [5, 5], "unresolved fuel replacement does not add +1 and +3");
  assert.deepEqual(Array.from(ctx.api.flatDamage(wcorp).flatDice), [0, 0, 0, 0], "majority-hit final-die bonus is not applied to every die");
});

test("resource exclusions do not erase independent target-condition candidates", () => {
  const {ctx}=load();
  const A=ctx.api;
  const mom=find(A,"20区ユロージヴィ団長 モモ","あなたが犯人だね！");
  assert.ok(mom);
  const candidates=[...(mom.passCandidates||[]),...(mom.effectCandidates||[])];
  const ownVibration=candidates.find(x=>/自分の振動/.test(String(x.source||"")+" "+String(x.context||""))&&/(?:d値|d数)/.test(String(x.label||"")+" "+String(x.source||"")+" "+String(x.context||"")));
  assert.ok(ownVibration?.manualNotApplied,"unprovided self-vibration d-value branch is held out");
  const targetMatch=candidates.find(x=>x.label==="マッチ威力"&&/対象の振動/.test(String(x.source||"")+" "+String(x.context||"")));
  assert.ok(targetMatch&&!targetMatch.manualNotApplied,"target-side vibration remains separate");
});

test("conditional skill EV delta is spread over all dice, not just the first", () => {
  const { ctx } = load();
  const r = find(ctx.api, "ワザリングハイツ・ワイルドハント", "レクイエム");
  assert.ok(r?.conditionalSkill);
  const per = Array.from(r.dieRows, (_, i) => ctx.api.dieMetric(r, i).all);
  assert.deepEqual(per, [44, 44], "one die must not absorb the whole conditional delta");
});

test("no excluded clause leaks into enabled candidates", () => {
  const { ctx } = load();
  const A = ctx.api;
  // doc 35: 除外されるのは「味方への威力付与」。味方の数だけ自分を強化する効果は対象外。
  const excluded = [/^速度d値/, /^(?:次のR|次R)/, /味方(?:に|の)(?:威力|ダメージ量|クリティカル)/, /マッチ勝利時[^\u3002]{0,40}固定/, /受ける/, /被ダメージ/, /[%％]/, /回復/, /SAN/];
  for (const r of A.records) {
    for (const field of ["passCandidates", "effectCandidates"]) {
      for (const x of (r[field] || [])) {
        if (!A.conditionModifierEnabled(x, true)) continue;
        const src = String(x.source || "");
        assert.ok(!excluded.some(re => re.test(src)), `${r.persona.name}/${r.skill.name}: excluded ${src}`);
      }
    }
  }
});
