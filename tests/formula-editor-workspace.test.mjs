import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function loadGenerator() {
  const context = { window: {}, console, setTimeout, clearTimeout, Blob, URL };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(read("../js/generator.js"), context);
  return context.window.LBT_gen;
}

test("custom formulas live in Build → Basic while Settings keeps only built-in formula controls", () => {
  const sections = read("../js/OtherSections.js");
  const harness = read("../tools/ui/harness.mjs");
  const app = read("../js/App.js");
  const persona = read("../js/PersonaCodex.js");
  const settings = sections.slice(sections.indexOf("const SettingsSection ="));
  assert.match(sections, /const CustomFormulaEditorPanel =/);
  assert.match(sections, /const buildParamTabIds = \["statuses", "labels", "formulas"\]/);
  assert.match(sections, /id: "build-params-tab-" \+ id/);
  assert.match(sections, /id: "build-params-panel-formulas"/);
  assert.match(sections, /h\(CustomFormulaEditorPanel, \{ state, dispatch \}\)/);
  assert.match(sections, /formula-custom-card/);
  assert.match(sections, /formula-reference-chip/);
  assert.match(sections, /formula-effective-preview/);
  assert.doesNotMatch(settings, /formula-custom-card|formulaReferenceLabels|formulaDiagnostics/);
  assert.match(settings, /formula-builtin-card/);
  assert.match(settings, /resetBuiltinFormulas/);
  assert.match(harness, /kind: "build-basic-formulas"/);
  assert.match(harness, /build-params-tab-formulas/);
  assert.match(harness, /\.build-formula-panel/);
  assert.match(app, /id: "formulas", title: "カスタム代入式"/);
  assert.match(app, /basicFormatTab: "formulas", focusBasicFormulaPanel: true/);
  assert.match(sections, /focusBasicFormulaPanel: true/);
  assert.match(persona, /focusBasicFormulaPanel !== true[\s\S]*?panel\.scrollIntoView[\s\S]*?focusBasicFormulaPanel: false/);
  assert.match(sections, /const canEdit = Boolean\(state\.personaSrc && state\.personaMode != null && state\.personaNo != null\)/);
  assert.match(sections, /disabled: !canEdit/);
  assert.match(settings, /setF\("builtinFormulasOverride", \{\}\)/);
  assert.doesNotMatch(settings, /setF\("formulas", \[\]\)/);
});

test("custom formulas and their ordering remain in the active Persona snapshot; shared builtin overrides remain account-level", () => {
  const source = read("../js/state.js");
  const start = source.indexOf("function createPersonaBuildSnapshot(state) {");
  const end = source.indexOf("\n}", start) + 2;
  assert.ok(start >= 0 && end > start, "Persona build snapshot helper exists");
  const context = {
    Date,
    cloneJSON: (value) => value == null ? value : JSON.parse(JSON.stringify(value)),
    captureEquipmentRefs: () => ({ supportUids: [], spiritUid: null })
  };
  vm.createContext(context);
  vm.runInContext(source.slice(start, end) + "\nglobalThis.snapshot = createPersonaBuildSnapshot;", context);
  const formulaRows = [
    { id: "fml-a", name: "追加威力", expr: "{共鳴}+{パワー}" },
    { id: "fml-b", name: "追加防御", expr: "({忍耐}+1)/2" }
  ];
  const snapshot = context.snapshot({
    personaSrc: { name: "人格A" }, personaMode: "n", personaNo: 1,
    formulas: formulaRows,
    builtinFormulasOverride: { DT: "{忍耐}" },
    customStatuses: [], uniqueBuffs: [], skills: [], supports: [],
    egoSlots: {}, enhancements: [], pas: {}, pas2: {}
  });
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot.formulas)), formulaRows);
  assert.equal(Object.hasOwn(snapshot, "builtinFormulasOverride"), false);
});

test("the editor preview uses the production formula resolver and preserves DT/MDT separation", () => {
  const generator = loadGenerator();
  const state = {
    personaSrc: null, supports: [], enhancements: [], uniqueBuffs: [],
    formulas: [{ id: "fml-x", name: "追加威力", expr: "floor(({共鳴}+{パワー})/2)" }],
    builtinFormulasOverride: {}
  };
  const resolved = generator.resolveFormulas(state);
  const dt = resolved.find((formula) => formula.name === "DT");
  const mdt = resolved.find((formula) => formula.name === "MDT");
  const custom = resolved.find((formula) => formula.name === "追加威力");
  assert.ok(dt && mdt && custom);
  assert.equal(dt.expr.includes("{マッチ威力増加}"), false);
  assert.equal(mdt.expr.includes("{マッチ威力増加}"), true);
  assert.equal(custom.expr, "(({共鳴}+{パワー})/2)");
});

test("the editor shows the effective output formula after builtin override and auto modifiers", () => {
  const generator = loadGenerator();
  const state = {
    personaSrc: null,
    supports: [{ name: "壊し砕く打撃" }],
    enhancements: [{ name: "燃え上がる闘志" }],
    uniqueBuffs: [],
    formulas: [],
    builtinFormulasOverride: { MT: "{共鳴}+{パワー}" }
  };
  const mt = generator.resolveFormulas(state).find((formula) => formula.name === "MT");
  assert.equal(mt.expr, "{共鳴}+{パワー}+{闘志}+{打撃補正}");
});

test("formula input diagnostics distinguish unfinished references, unsupported tokens and balanced arithmetic", () => {
  const source = read("../js/OtherSections.js");
  const start = source.indexOf("const formulaDiagnostics = (formula) => {");
  const end = source.indexOf("const appendFormulaToken =", start);
  assert.ok(start >= 0 && end > start);
  const context = { formulas: [] };
  vm.createContext(context);
  vm.runInContext(source.slice(start, end) + "\nglobalThis.checkFormula = formulaDiagnostics;", context);
  const check = context.checkFormula;
  const valid = { id: "f1", name: "追加威力", expr: "floor(({共鳴}+{パワー})/2)" };
  assert.equal(check(valid), "");
  assert.match(check({ ...valid, expr: "{共鳴}+{" }), /変数は/);
  assert.match(check({ ...valid, expr: "({共鳴}+1" }), /括弧/);
  assert.match(check({ ...valid, expr: "{共鳴}+unknown" }), /四則演算/);
  assert.match(check({ ...valid, expr: "{共鳴}+" }), /末尾に演算子/);
  context.formulas = [valid];
  assert.match(check({ ...valid, id: "f2" }), /同じ名前/);
});
