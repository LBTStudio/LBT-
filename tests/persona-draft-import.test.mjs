import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const parserSource = readFileSync(new URL("../js/persona-draft-import.js", import.meta.url), "utf8");
const stateSource = readFileSync(new URL("../js/state.js", import.meta.url), "utf8");

/* 注意：このファイルの全フィクスチャは同期データである。
 * 実在の硝子窓ドキュメントや草案テキストの写しではなく、
 * 実DBと同じ規則で手書きしたテスト用の値である。
 * したがって、ここに書かれたスキル番号(code)や構造を
 * 公式・原典の番号体系の根拠として引用してはならない。 */

const labeledDraft = `同期MAX草案（作成中）
人格名：「草案テスト人格」
RANK：000
HP：160 SAN：55 速度：1d5+2 弾丸：10
斬撃：普通 貫通：抵抗 打撃：弱点
パッシブ名：白紙の演算
発動条件：憤怒×3保有
常時効果：舞台開始時、予知眼30を得る。
R開始時、予知眼を1減少する。
効果：マッチ開始時、スキル威力+2
パッシブ名：第二の演算
発動条件：心を保有
効果：ダイスd値+1
【戦術スキル１】
スキル名：切断
斬撃：傲慢
使用時：呼吸2を得る
2d9+1：的中時、火傷2を付与
20-1d15：破壊不能ダイス。的中時、振動爆発
【戦術スキル３−２】
スキル名：派生切断
防御：憤怒
6d2：防御成功時、保護1を得る
固有-同期MAX
[予知眼] 中立バフ 最大値:30
効果：数値が0になると過熱状態へ変換する`;

const compactDraft = `「簡略草案人格」
【ステータス】
HP：184 SAN：62 速度：2d2+1 弾丸：22
【パッシブ】
限定型砲剣
発動条件：嫉妬x2保有
常時発動：弾丸を維持する
効果：受けるダメージ-3
0-1：心得 マッチ可能斬撃反撃：嫉妬
2d10
2d10：的中時、出血1を付与
4-4：オーバードライブ 斬撃：嫉妬 広域：3枠
6d6：銃撃。的中時、弾丸を5消費
固有
[オーバーヒート状態] 最大15 中立バフ
効果：R終了時に1減少`;

const fencedGoogleDraft = "```「人差し指伝令：【紙片】 マスカの人格」ランク:000\n【ステータス】\nHP:150 SAN:55 速度:2d3+1\n斬撃:抵抗 貫通:普通 打撃:弱点\n```\n【パッシブ1】\n歪んでしまった伝令/愉悦\n発動条件：傲慢x3 憂鬱x2 保有\n常時発動：R開始時、指令対象を付与\n効果：唯一スキルを1つ捨てる\n【パッシブ2】\n指令に背く者への応援と嘲笑を。\n発動条件：味方に人差し指所属が3人以上\n効果：味方のカルマ獲得量を1増加\n```【戦術】\n0-1：さぁ興じようか 回避：憂鬱\n2d10：回避成功時、ダルタニャンへ通知しない\n1：目を逸らすな 斬撃：傲慢\n2d10：的中時、沈潜3を付与\n4-2：君と云う名の即興劇 斬撃：傲慢\n24-3d7：破壊不能ダイス。的中時、沈潜1を付与\n```\n[指令] 最大1 中立バフ\n特定条件によって指令[紙片]が与えられる\n[指令の加護] 最大9 バフ\n数値/3だけダメージ量増加";

const pdfTableExcerpt = `「旧G社兵士 アリスの人格」 RANK\nHP 150 SAN 45 速度 4d2 斬撃 弱点 貫通 抵抗 打撃 普通 弾丸 ×\n名称 つわものどもが夢の跡\nパッシブ 発動条件 憂鬱x2 保有\n効果 死亡時、両隣の味方にパワー3を付与\n0\n危機予測 回避：憂鬱\n2d10：回避成功時、沈潜2を付与`;

const bareRankDraft = `人格名：「単独ランク草案人格」
HP：165 SAN：50 速度：1d2+2
パッシブ名：確認用
効果：確認
戦術
0
ファウヌス
マッチ可能防御：怠惰
6d2：防御成功時、確認
0-2
ラブポーション
貫通：怠惰
4d3+3：的中時、確認
固有
[空式施術]最大3 デバフ
確認`;

const colonOnlyRankDraft = `人格名：「番号コロン草案人格」
HP：160 SAN：55 速度：1d5+2
パッシブ名：確認用
効果：確認
0：
先制の一撃
斬撃：傲慢
2d9：的中時、確認
０－２ ：
追撃
貫通：嫉妬
3d6：的中時、確認
固有
[確認] 最大1 バフ
確認`;

const completedSections = {
  name: `人差し指ミケの完成人格`,
  status: `RANK：000
HP：160 SAN：55 速度：1d5+2
斬撃：普通 貫通：抵抗 打撃：弱点
パッシブ名：完成用パッシブ
発動条件：傲慢x3保有
効果：確認`,
  skills: `0：
指令を遂行する
斬撃：傲慢
2d9：的中時、確認`,
  uniques: `[指令] 最大1 中立バフ
R開始時、対象を指定する。
[指令の加護] 最大9 バフ
数値に応じて効果が変化する。`
};

/* 同期テストデータ：硝子窓の実公開ドキュメントの写しではない。
 * 個人情報を含まないよう実在の人格名・スキル名だけを借りた合成データで、
 * tactics の code（0-2/4-2 など）も公式の番号体系を写したものではない。
 * 番号体系の一次根拠は原典PDFと docs/derivative-skill-audit.md を参照すること。 */
const garasumadoSyncedDocument = {
  fields: {
    isPublic: { booleanValue: true },
    name: { stringValue: "ロボトミーE.G.O::涙で研ぎ澄まされた剣 ユサの人格 000 同期MAX" },
    status: { mapValue: { fields: {
      hp: { stringValue: "152" }, san: { stringValue: "63" }, speed: { stringValue: "1d7" }, bullet: { integerValue: "0" },
      slash: { stringValue: "普通" }, pierce: { stringValue: "抵抗" }, blunt: { stringValue: "弱点" }
    } } },
    passives: { arrayValue: { values: [{ mapValue: { fields: {
      name: { stringValue: "空虚に堕した心に" }, condition: { stringValue: "傲慢 ×3 保有" }, alwaysEffect: { stringValue: "希望を1得る" }, effect: { stringValue: "守る剣を得る" }
    } } }] } },
    tactics: { arrayValue: { values: [
      { mapValue: { fields: { code: { stringValue: "0-2" }, name: { stringValue: "あなたに勝利を" }, attr: { stringValue: "マッチ可能貫通反撃" }, sin: { stringValue: "憂鬱" }, effect: { stringValue: "2d10+1\n8d2+1" } } } },
      { mapValue: { fields: { code: { stringValue: "4-2" }, name: { stringValue: "小さな希望を灯した我が主よ" }, attr: { stringValue: "貫通" }, sin: { stringValue: "傲慢" }, effect: { stringValue: "25-2d10：的中時、沈潜3付与" } } } }
    ] } },
    uniques: { arrayValue: { values: [{ mapValue: { fields: {
      name: { stringValue: "守る剣" }, type: { stringValue: "バフ" }, maxCount: { integerValue: "1" }, effect: { stringValue: "戦闘開始時、保護2を得る" }
    } } }] } },
    ownerId: { stringValue: "移行しない所有者ID" },
    memo: { stringValue: "移行しないメモ" },
    chatPaletteManual: { stringValue: "移行しないパレット" }
  }
};

function loadParser() {
  const context = { window: {}, console };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(parserSource, context);
  return context.window.LBT_parsePersonaDraft;
}

function loadParserApi() {
  const context = { window: {}, console };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(parserSource, context);
  return context.window;
}

function loadStateReducer(db = {}) {
  const context = { window: { DB: { normal_personas: [], tokui_personas: [], default_statuses: [], ...db } }, console };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(stateSource, context);
  return { reducer: context.window.appReducer, initState: context.window.INIT_STATE };
}

test("ラベル形式の同期人格草案は基本能力・二つのパッシブ・派生スキル・固有を保持して解析する", () => {
  const parse = loadParser();
  const result = parse(labeledDraft);

  assert.equal(result.ok, true);
  assert.equal(result.persona.name, "草案テスト人格");
  assert.equal(result.persona.hp, 160);
  assert.equal(result.persona.san, 55);
  assert.equal(result.persona.speed, "1d5+2");
  assert.equal(result.persona.bullets, "10");
  assert.equal(result.persona.res_pierce, "抵抗");
  assert.equal(result.secondaryPassive.name, "第二の演算");
  assert.equal(result.persona.skills.length, 2);
  assert.equal(result.persona.skills[1].rank, "スキル3-2");
  assert.equal(result.persona.skills[0].dice[1].roll, "20-1d15");
  assert.equal(result.persona.unique_buffs[0].name, "予知眼");
  assert.equal(result.persona.unique_buffs[0].max, 30);
  assert.equal(result.syncRank, "000");
  assert.equal(result.suggestSyncMax, true);
});

test("簡略形式の同期人格草案も戦術ランク・大罪・ダイス・固有を解析する", () => {
  const parse = loadParser();
  const result = parse(compactDraft);

  assert.equal(result.ok, true);
  assert.equal(result.persona.name, "簡略草案人格");
  assert.equal(result.persona.skills[0].rank, "スキル0-1");
  assert.equal(result.persona.skills[0].type, "マッチ可能斬撃反撃");
  assert.equal(result.persona.skills[0].sin, "嫉妬");
  assert.equal(result.persona.skills[1].aoe, "広域");
  assert.equal(result.persona.skills[1].aoeCount, "3");
  assert.equal(result.persona.unique_buffs[0].max, 15);
});

test("コードフェンス・行内引用名・番号付きパッシブ・見出しなし固有を含むGoogle草案を解析する", () => {
  const result = loadParser()(fencedGoogleDraft);

  assert.equal(result.ok, true);
  assert.equal(result.persona.name, "人差し指伝令：【紙片】 マスカの人格");
  assert.equal(result.persona.hp, 150);
  assert.equal(result.persona.san, 55);
  assert.equal(result.persona.skills.length, 3);
  assert.equal(result.persona.skills[0].rank, "スキル0-1");
  assert.equal(result.persona.skills[2].rank, "スキル4-2");
  assert.equal(result.persona.passive_name, "歪んでしまった伝令/愉悦");
  assert.equal(result.secondaryPassive.name, "指令に背く者への応援と嘲笑を。");
  assert.equal(result.persona.unique_buffs.length, 2);
  assert.equal(result.persona.unique_buffs[0].name, "指令");
  assert.equal(result.syncRank, "000");
});

test("PDF抽出で表構造が崩れた人格データは草案として誤作成せず、基本能力不足で停止する", () => {
  const result = loadParser()(pdfTableExcerpt);

  assert.equal(result.ok, false);
  assert.equal(result.persona.name, "旧G社兵士 アリスの人格");
  assert.equal(result.errors.some((message) => message.includes("HP・SAN・速度")), true);
});

test("速度が文章や未指定の草案は成功扱いにせず、基本能力の記法を明示して停止する", () => {
  const result = loadParser()(`人格名：「ダルタニャン専用テスト人格」
HP：100 SAN：45 速度：早い 3dy希望
パッシブ名：確認用
効果：確認
1：確認スキル 斬撃：傲慢
2d10：的中時、確認`);

  assert.equal(result.ok, false);
  assert.equal(result.errors.some((message) => message.includes("HP・SAN・速度")), true);
});

test("単独ランク行と裸スキル名の草案を解析し、人格名が欠ける実草案は安全停止できる", () => {
  const result = loadParser()(bareRankDraft);

  assert.equal(result.ok, true);
  assert.equal(result.persona.skills.length, 2);
  assert.equal(result.persona.skills[0].rank, "スキル0");
  assert.equal(result.persona.skills[0].name, "ファウヌス");
  assert.equal(result.persona.skills[0].type, "マッチ可能防御");
  assert.equal(result.persona.skills[1].rank, "スキル0-2");
  // 見出し語の「戦術」行がパッシブ効果欄へ吸収されないこと。
  // 吸収されると passive_effect に「確認\n戦術\n0\nファウヌス…」が混入する。
  assert.equal(result.persona.passive_effect, "確認");
});

test("全角半角の番号コロンだけで始まる戦術一覧を、次行のスキル名と属性から解析する", () => {
  const result = loadParser()(colonOnlyRankDraft);

  assert.equal(result.ok, true);
  assert.equal(result.persona.skills.length, 2);
  assert.equal(result.persona.skills[0].rank, "スキル0");
  assert.equal(result.persona.skills[0].name, "先制の一撃");
  assert.equal(result.persona.skills[1].rank, "スキル0-2");
  assert.equal(result.persona.skills[1].name, "追撃");
  assert.equal(result.persona.skills[1].type, "貫通");
});

test("硝子窓の公開人格データは草案の4区分へ変換し、同期ランク・MAX候補と派生反撃を保持する", () => {
  const api = loadParserApi();
  const result = api.LBT_parseGarasumadoPersonaDocument(garasumadoSyncedDocument, "https://lbt-garasumado.vercel.app/persona/view/XY6v8SWFWwJ7Y1VWTlM1");

  assert.equal(result.ok, true);
  assert.equal(result.source.kind, "garasumado");
  assert.equal(result.source.id, "XY6v8SWFWwJ7Y1VWTlM1");
  assert.equal(result.persona.name, garasumadoSyncedDocument.fields.name.stringValue);
  assert.equal(result.persona.hp, 152);
  assert.equal(result.persona.san, 63);
  assert.equal(result.persona.speed, "1d7");
  assert.equal(result.persona.bullets, "×");
  assert.equal(result.persona.res_pierce, "抵抗");
  assert.equal(result.persona.passive_name, "空虚に堕した心に");
  assert.equal(result.persona.skills.length, 2);
  assert.equal(result.persona.skills[0].rank, "スキル0-2");
  assert.equal(result.persona.skills[0].type, "マッチ可能貫通反撃");
  assert.equal(result.persona.skills[1].rank, "スキル4-2");
  assert.equal(result.persona.unique_buffs[0].name, "守る剣");
  assert.equal(result.persona.unique_buffs[0].max, 1);
  assert.equal(result.syncRank, "000");
  assert.equal(result.suggestSyncMax, true);
});

test("硝子窓の括弧付きダイス式（10d2(1d26)）は人格ごと落とさずロールとして保持する", () => {
  const api = loadParserApi();
  const document = structuredClone(garasumadoSyncedDocument);
  document.fields.tactics.arrayValue.values[0].mapValue.fields.effect.stringValue = "10d2(1d26)";
  document.fields.tactics.arrayValue.values[1].mapValue.fields.effect.stringValue = "6d3(1d24) ：的中時、対象が味方なら[満腹]1を得る。";

  const result = api.LBT_parseGarasumadoPersonaDocument(document, "https://lbt-garasumado.vercel.app/persona/view/XY6v8SWFWwJ7Y1VWTlM1");

  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.persona.skills[0].dice[0].roll, "10d2(1d26)");
  assert.equal(result.persona.skills[1].dice[0].effect, "的中時、対象が味方なら[満腹]1を得る。");
});

test("硝子窓URL移行は非公開データと非対応URLを解析済み人格へ変換せず、安全に停止する", () => {
  const api = loadParserApi();
  const privateDocument = structuredClone(garasumadoSyncedDocument);
  privateDocument.fields.isPublic.booleanValue = false;
  const privateResult = api.LBT_parseGarasumadoPersonaDocument(privateDocument, "https://lbt-garasumado.vercel.app/persona/view/XY6v8SWFWwJ7Y1VWTlM1");
  const invalidUrl = api.LBT_parseGarasumadoPersonaUrl("https://example.com/persona/view/XY6v8SWFWwJ7Y1VWTlM1");

  assert.equal(privateResult.ok, false);
  assert.equal(privateResult.persona, null);
  assert.match(privateResult.errors[0], /公開されていない/);
  assert.equal(invalidUrl.ok, false);
  assert.match(invalidUrl.errors[0], /硝子窓の公開人格URL/);
});

test("完成データを区分別に統合し、固有見出しのない指令も明示した固有一覧から登録する", () => {
  const parseSections = loadParser();
  const context = { window: {}, console };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(parserSource, context);
  const result = context.window.LBT_parsePersonaDraftSections(completedSections);

  assert.equal(typeof context.window.LBT_composePersonaDraftSections, "function");
  assert.equal(result.ok, true);
  assert.equal(result.persona.name, "人差し指ミケの完成人格");
  assert.equal(result.persona.skills[0].name, "指令を遂行する");
  assert.equal(result.persona.unique_buffs.length, 2);
  assert.equal(result.persona.unique_buffs[0].name, "指令");
  assert.equal(result.persona.unique_buffs[1].name, "指令の加護");
  assert.equal(result.syncRank, "000");
  assert.equal(typeof parseSections, "function");
});

test("四欄の部分入力は人格名と戦術スキルが空でも、記入済みのステータス・パッシブ・固有だけを解析する", () => {
  const context = { window: {}, console };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(parserSource, context);
  const result = context.window.LBT_parsePersonaDraftSections({
    name: "",
    status: "パッシブ名：部分入力パッシブ\n発動条件：確認\n効果：確認",
    skills: "",
    uniques: "[指令] 最大1 中立バフ\n確認"
  });

  assert.equal(result.ok, true);
  assert.equal(result.provided.name, false);
  assert.equal(result.provided.skills, false);
  assert.equal(result.provided.passives, true);
  assert.equal(result.provided.uniques, true);
  assert.equal(result.persona.name, "テキスト反映人格");
  assert.equal(result.persona.unique_buffs[0].name, "指令");
});

test("ファイル名側の蜘蛛の巣を除外し、同期草案本文の東部親指元アンダーボスを人格名として採用する", () => {
  const parse = loadParser();
  const result = parse(`人格名：【蜘蛛の巣 親指の親方 ユサの人格】
同期 ＭＡＸ　草案 （作成中）
人格 名 ： 「東部親指元アンダーボス ユサの人格」
ＲＡＮＫ：０００
ＨＰ：１６０　ＳＡＮ：５５　速度：１ｄ５＋２　弾丸：１０
斬撃：普通　貫通：抵抗　打撃：弱点
パッシブ 名：本文パッシブ
発動 条件：憤怒×３保有
効果：本文の効果
【 戦術 スキル １ 】
スキル 名：本文スキル
斬撃：傲慢
２ｄ９：的中時、火傷２を付与
固有 − 同期ＭＡＸ
[本文固有] バフ 最大値：３０
効果：本文の固有効果`);

  assert.equal(result.ok, true);
  assert.equal(result.nameSource, "sync-draft");
  assert.equal(result.persona.name, "東部親指元アンダーボス ユサの人格");
  assert.equal(result.persona.hp, 160);
  assert.equal(result.persona.skills[0].name, "本文スキル");
  assert.equal(result.persona.unique_buffs[0].name, "本文固有");
  assert.equal(result.syncRank, "000");
  assert.equal(result.suggestSyncMax, true);
});

test("解析済み草案は既存人格を消さず、閲覧可能なカスタム人格として装備する", () => {
  const parse = loadParser();
  const parsed = parse(labeledDraft);
  const { reducer, initState } = loadStateReducer();
  const existing = { ...initState, roster: { personas: [{ uid: "keep", mode: "n", no: 1, equipped: true }], egos: [] } };
  const next = reducer(existing, { type: "IMPORT_PERSONA_DRAFT", persona: parsed.persona, secondaryPassive: parsed.secondaryPassive, syncRank: parsed.syncRank, syncMax: true });

  assert.equal(next.personaMode, "custom");
  assert.equal(next.syncedManual, false);
  assert.equal(next.personaSrc.name, "草案テスト人格");
  assert.equal(next.extraPassives.length, 1);
  assert.equal(next.extraPassives[0].name, "第二の演算");
  assert.equal(next.pas2Enabled, false);
  assert.equal(next.skills.length, 2);
  assert.equal(next.roster.personas.length, 2);
  assert.equal(next.roster.personas[0].equipped, false);
  assert.equal(next.roster.personas[1].syncRank, "000");
  assert.equal(next.roster.personas[1].syncMax, true);
});

test("草案取込の失敗は人格名または戦術スキルがない場合に適用前で止まる", () => {
  const parse = loadParser();
  const result = parse("HP：100\nSAN：45\n速度：1d5");

  assert.equal(result.ok, false);
  assert.equal(result.errors.length >= 2, true);
});

test("草案を同期すると既存人格はそのまま残し、草案データの新規複製を別人格として装備する", () => {
  const parse = loadParser();
  const parsed = parse(labeledDraft);
  const official = { no: 17, name: "既存の通常人格", hp: 100, san: 45, speed: "1d5", bullets: "×", skills: [], unique_buffs: [], keywords: [] };
  const { reducer, initState } = loadStateReducer({ normal_personas: [official] });
  const existing = {
    ...initState,
    roster: { personas: [{ uid: "official-17", mode: "n", no: 17, equipped: false, notes: "既存メモ", syncRank: "0", syncMax: false }], egos: [] }
  };
  const next = reducer(existing, { type: "IMPORT_PERSONA_DRAFT", persona: parsed.persona, secondaryPassive: parsed.secondaryPassive, syncRank: parsed.syncRank, syncMax: true, affiliation: { mode: "n", no: 17 } });

  // 元人格は一切変更されない
  const original = next.roster.personas.find((p) => p.uid === "official-17");
  assert.ok(original, "元人格が残る");
  assert.equal(original.notes, "既存メモ");
  assert.equal(original.syncRank, "0");
  assert.equal(original.syncMax, false);
  assert.equal(original.equipped, false);
  assert.ok(!original.build, "元人格のbuildは置き換えられない");

  // 新規複製が別人格として追加され、装備される
  assert.equal(next.roster.personas.length, 2);
  const copy = next.roster.personas.find((p) => p.uid !== "official-17");
  assert.ok(copy, "新規複製が存在する");
  assert.equal(copy.mode, "custom");
  assert.equal(copy.equipped, true);
  assert.equal(copy.build.personaSrc.name, "草案テスト人格");
  assert.equal(next.personaMode, "custom");
  assert.equal(next.personaNo, copy.no);
  assert.equal(next.personaSrc.name, "草案テスト人格");
  assert.equal(next.syncedManual, false);
  assert.equal(next.personaSrc.__custom, true);
  assert.equal(next.personaSrc.__draftImported, true);
  assert.equal(next.personaSrc.__affiliation.mode, "n");
  assert.equal(next.personaSrc.__affiliation.no, 17);
  assert.equal(official.name, "既存の通常人格");

  const restored = reducer(next, { type: "EQUIP_PERSONA", mode: "custom", no: copy.no, src: next.personaSrc });
  assert.equal(restored.personaMode, "custom");
  assert.equal(restored.personaSrc.name, "草案テスト人格");
  assert.equal(restored.syncedManual, false);
  assert.equal(restored.skills[0].name, "切断");
});

test("既存人格へ同期草案を取り込んでも元の同期ランクとMAXは元人格に残り、複製にも引き継がれる", () => {
  const parse = loadParser();
  const parsed = parse(labeledDraft);
  const official = { no: 17, name: "既存の通常人格", hp: 100, san: 45, speed: "1d5", bullets: "×", skills: [], unique_buffs: [], keywords: [] };
  const { reducer, initState } = loadStateReducer({ normal_personas: [official] });
  const existing = {
    ...initState,
    roster: { personas: [{ uid: "official-17", mode: "n", no: 17, equipped: true, syncRank: "000", syncMax: true }], egos: [] }
  };

  const next = reducer(existing, { type: "IMPORT_PERSONA_DRAFT", persona: parsed.persona, secondaryPassive: parsed.secondaryPassive, syncRank: null, syncMax: false, affiliation: { mode: "n", no: 17 } });

  const original = next.roster.personas.find((p) => p.uid === "official-17");
  assert.equal(original.syncRank, "000");
  assert.equal(original.syncMax, true);
  const copy = next.roster.personas.find((p) => p.uid !== "official-17");
  assert.equal(copy.syncRank, "000", "複製が元の同期ランクを引き継ぐ");
  assert.equal(copy.syncMax, true, "複製が元のMAXを引き継ぐ");
  assert.equal((next.entries || []).length, (existing.entries || []).length);

  const upgradeBase = { ...existing, roster: { personas: [{ uid: "official-17", mode: "n", no: 17, equipped: true, syncRank: "0", syncMax: false }], egos: [] } };
  const upgraded = reducer(upgradeBase, { type: "IMPORT_PERSONA_DRAFT", persona: parsed.persona, secondaryPassive: parsed.secondaryPassive, syncRank: "000", syncMax: true, affiliation: { mode: "n", no: 17 } });
  const upCopy = upgraded.roster.personas.find((p) => p.uid !== "official-17");
  assert.equal(upgraded.roster.personas.find((p) => p.uid === "official-17").syncRank, "0", "元は変更されない");
  assert.equal(upCopy.syncRank, "000");
  assert.equal(upCopy.syncMax, true);
});

test("人格名と戦術が空の部分入力を既存人格へ同期反映すると、未入力区分を維持して固有だけを更新する", () => {
  const context = { window: {}, console };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(parserSource, context);
  const partial = context.window.LBT_parsePersonaDraftSections({ name: "", status: "", skills: "", uniques: "[指令] 最大1 中立バフ\n確認" });
  const official = { no: 18, name: "手動帰属人格", hp: 111, san: 44, speed: "2d2", bullets: "8", res_slash: "抵抗", res_pierce: "普通", res_blunt: "弱点", passive_name: "既存パッシブ", skills: [{ rank: "スキル0", name: "既存戦術", dice: [] }], unique_buffs: [], keywords: [] };
  const { reducer, initState } = loadStateReducer({ normal_personas: [official] });
  const next = reducer({ ...initState, roster: { personas: [], egos: [] } }, { type: "IMPORT_PERSONA_DRAFT", persona: partial.persona, secondaryPassive: partial.secondaryPassive, provided: partial.provided, affiliation: { mode: "n", no: 18 } });

  assert.equal(next.personaMode, "custom", "同期しても新規複製として分離する");
  assert.equal(next.personaSrc.name, "手動帰属人格");
  assert.equal(next.hp, "111");
  assert.equal(next.skills[0].name, "既存戦術");
  assert.equal(next.uniqueBuffs[0].name, "指令");
});

test("旧方式の同期編集データは読み込み時に新規複製へ移行され、編集中身が消えない", () => {
  const context = { window: { DB: { normal_personas: [{ no: 17, name: "既存人格", hp: 100, san: 45, speed: "1d5", bullets: "×", skills: [{ name: "元スキル" }], unique_buffs: [], keywords: [] }], tokui_personas: [], egos: [] } }, console };
  context.globalThis = context; vm.createContext(context); vm.runInContext(stateSource, context);
  const normalize = context.window.LBT_normalizeStateShape;

  // 旧方式: personaMode n / syncedManual / 装備 personaSrc は DB元と同名 / roster build に草案データ
  const legacy = {
    schemaVersion: 2, personaMode: "n", personaNo: 17, syncedManual: true,
    personaSrc: { no: 17, name: "既存人格", hp: 100, skills: [{ name: "元スキル" }] },
    hp: "100", san: "45", speed: "1d5", bullets: "×", skills: [{ name: "元スキル" }], uniqueBuffs: [],
    roster: { personas: [{ uid: "old-17", mode: "n", no: 17, equipped: true, syncRank: "000", syncMax: true,
      build: { personaSrc: { name: "既存人格", hp: "160", speed: "1d5+2", skills: [{ name: "草案スキル" }] }, skills: [{ name: "草案スキル" }], hp: "160" } }], egos: [], supports: [], spirits: [] },
    results: [], entries: [], inventory: []
  };
  const next = normalize(legacy);

  // 元人格は build を外して残る（同期ランク/MAXは保持）
  const original = next.roster.personas.find((p) => p.uid === "old-17");
  assert.ok(original, "元人格が残る");
  assert.equal(original.syncRank, "000");
  assert.equal(original.syncMax, true);
  assert.ok(!original.build, "元人格の build は外れる");

  // 新規複製が追加され、草案データが保持される
  const copy = next.roster.personas.find((p) => p.uid !== "old-17");
  assert.ok(copy, "新規複製が追加される");
  assert.equal(copy.mode, "custom");
  assert.equal(copy.build.personaSrc.hp, "160");
  assert.equal(copy.build.personaSrc.skills[0].name, "草案スキル");
  assert.equal(next.personaMode, "custom");
  assert.equal(next.personaNo, copy.no);
  assert.equal(next.personaSrc.hp, "160", "編集中身がDB上書きで消えない");
  assert.equal(next.skills[0].name, "草案スキル");
  assert.equal(next.personaSrc.__affiliation.mode, "n");
  assert.equal(next.personaSrc.__affiliation.no, 17);

  // 冪等: 移行済みデータを再読込しても複製は増えない
  const again = normalize(next);
  assert.equal(again.roster.personas.length, next.roster.personas.length, "再読込で複製が増えない");
  assert.equal(again.personaSrc.hp, "160", "再読込でも編集中身が保持される");
});

test("草案で名前を変更した旧同期データも新規複製へ移行され編集中身が消えない", () => {
  const context = { window: { DB: { normal_personas: [{ no: 17, name: "既存人格", hp: 100, san: 45, speed: "1d5", bullets: "×", skills: [], unique_buffs: [], keywords: [] }], tokui_personas: [], egos: [] } }, console };
  context.globalThis = context; vm.createContext(context); vm.runInContext(stateSource, context);
  const normalize = context.window.LBT_normalizeStateShape;
  const legacy = {
    schemaVersion: 2, personaMode: "n", personaNo: 17, syncedManual: true,
    personaSrc: { no: 17, name: "改名後人格", hp: 160, skills: [{ name: "草案スキル" }] },
    hp: "160", san: "55", speed: "1d5+2", bullets: "10", skills: [{ name: "草案スキル" }], uniqueBuffs: [],
    roster: { personas: [{ uid: "old-17", mode: "n", no: 17, equipped: true, syncRank: "000", syncMax: true,
      build: { personaSrc: { name: "改名後人格", hp: "160", skills: [{ name: "草案スキル" }] }, skills: [{ name: "草案スキル" }] } }], egos: [], supports: [], spirits: [] },
    results: [], entries: [], inventory: []
  };
  const next = normalize(legacy);
  assert.equal(next.personaMode, "custom", "新規複製へ移行される");
  assert.equal(next.personaSrc.name, "改名後人格", "改名後の草案名が保持される");
  assert.equal(Number(next.personaSrc.hp), 160, "編集中身が消えない");
  assert.equal(next.skills[0].name, "草案スキル");
  assert.equal(next.roster.personas.length, 2, "元＋複製");
  const original = next.roster.personas.find((p) => p.uid === "old-17");
  assert.ok(!original.build, "元ビルドは外される");
  const copy = next.roster.personas.find((p) => p.uid !== "old-17");
  assert.equal(copy.build.personaSrc.name, "改名後人格");
});

test("既に新方式のcustom複製データは移行処理の影響を受けない", () => {
  const context = { window: { DB: { normal_personas: [], tokui_personas: [], egos: [] } }, console };
  context.globalThis = context; vm.createContext(context); vm.runInContext(stateSource, context);
  const normalize = context.window.LBT_normalizeStateShape;
  const state = {
    schemaVersion: 2, personaMode: "custom", personaNo: "custom-123", syncedManual: true,
    personaSrc: { name: "複製人格", __custom: true, __draftImported: true, __affiliation: { mode: "n", no: 17 } },
    hp: "160", san: "55", speed: "1d5", bullets: "×", skills: [], uniqueBuffs: [],
    roster: { personas: [{ uid: "custom-123", no: "custom-123", mode: "custom", equipped: true, build: { personaSrc: { name: "複製人格" } } }], egos: [], supports: [], spirits: [] },
    results: [], entries: [], inventory: []
  };
  const next = normalize(state);
  assert.equal(next.personaMode, "custom");
  assert.equal(next.personaNo, "custom-123");
  assert.equal(next.roster.personas.length, 1, "複製が増えない");
  assert.equal(next.roster.personas[0].build.personaSrc.name, "複製人格");
});

test("rosterに帰属先が無い旧同期データも編集中身を守って複製へ移行する", () => {
  const context = { window: { DB: { normal_personas: [{ no: 17, name: "既存人格", hp: 100, san: 45, speed: "1d5", bullets: "×", skills: [{ name: "元スキル" }], unique_buffs: [], keywords: [] }], tokui_personas: [], egos: [] } }, console };
  context.globalThis = context; vm.createContext(context); vm.runInContext(stateSource, context);
  const normalize = context.window.LBT_normalizeStateShape;
  const legacy = {
    schemaVersion: 2, personaMode: "n", personaNo: 17, syncedManual: true,
    personaSrc: { no: 17, name: "既存人格", hp: 160, skills: [{ name: "草案スキル" }] },
    hp: "160", san: "55", speed: "1d5+2", bullets: "10", skills: [{ name: "草案スキル" }], uniqueBuffs: [],
    roster: { personas: [], egos: [], supports: [], spirits: [] },
    results: [], entries: [], inventory: []
  };
  const next = normalize(legacy);
  assert.equal(next.personaMode, "custom");
  assert.equal(Number(next.personaSrc.hp), 160, "編集中身がDB上書きで消えない");
  assert.deepEqual(next.personaSrc.skills.map((s) => s.name), ["草案スキル"]);
  assert.deepEqual(next.skills.map((s) => s.name), ["草案スキル"], "トップレベルスキルとpersonaSrcが一致する");
  assert.equal(next.roster.personas.length, 1);
});

test("不正なbuildを持つ旧同期データでもクラッシュせず元データを保持する", () => {
  const context = { window: { DB: { normal_personas: [{ no: 17, name: "既存人格", hp: 100, san: 45, speed: "1d5", bullets: "×", skills: [], unique_buffs: [], keywords: [] }], tokui_personas: [], egos: [] } }, console };
  context.globalThis = context; vm.createContext(context); vm.runInContext(stateSource, context);
  const normalize = context.window.LBT_normalizeStateShape;
  const legacy = {
    schemaVersion: 2, personaMode: "n", personaNo: 17, syncedManual: true,
    personaSrc: { no: 17, name: "既存人格", hp: 100, skills: [] },
    hp: "100", san: "45", speed: "1d5", bullets: "×", skills: [], uniqueBuffs: [],
    roster: { personas: [{ uid: "old-17", mode: "n", no: 17, equipped: true, build: "壊れた文字列" }], egos: [], supports: [], spirits: [] },
    results: [], entries: [], inventory: []
  };
  const next = normalize(legacy);
  assert.ok(next, "正規化が完了する");
  assert.equal(next.roster.personas.length, 1);
  assert.equal(next.personaSrc.name, "既存人格");
});

test("人格図鑑は草案の解析・プレビュー・確認後の適用入口を提供する", () => {
  const source = readFileSync(new URL("../js/PersonaCodex.js", import.meta.url), "utf8");
  assert.match(source, /PersonaDraftImportDialog/);
  assert.match(source, /LBT_parsePersonaDraft/);
  assert.match(source, /IMPORT_PERSONA_DRAFT/);
  assert.match(source, /テキスト流し込み反映/);
  assert.match(source, /表記は多少異なっても読み込みます/);
  assert.match(source, /０－２：/);
  assert.match(source, /完成データを分けて入力/);
  assert.match(source, /人格名（任意）/);
  assert.match(source, /ステータス・パッシブ（任意）/);
  assert.match(source, /固有一覧（明示登録）/);
  assert.match(source, /LBT_parsePersonaDraftSections/);
  assert.match(source, /同期元を検索して選択/);
  assert.match(source, /人格名・No.で検索（クイック検索と同じ）/);
  assert.match(source, /persona-draft-affiliation-search/);
  assert.match(source, /persona-draft-affiliation-results/);
  assert.match(source, /draftAffiliationOptions/);
  assert.match(source, /findDraftAffiliationCandidates/);
  assert.match(source, /解析した人格名と一致した/);
  assert.match(source, /硝子窓URLから移行/);
  assert.match(source, /persona-draft-garasumado-url/);
  assert.match(source, /LBT_fetchGarasumadoPersona/);
  assert.match(source, /所有者・メモ・チャットパレット・強化一覧は移行しません/);
  assert.match(source, /draftSyncMaxLocked/);
  assert.match(source, /既に同期MAX/);
  assert.match(source, /自我の欠片が足りないため同期は未設定/);
});

test("破損疑いマークはDB原典データのみに表示し、同期・カスタム人格には出さない", () => {
  const source = readFileSync(new URL("../js/PersonaCodex.js", import.meta.url), "utf8");
  assert.match(source, /!p\.__custom && !p\.__draftImported && personaHasIssue\(p\)/);
});
