import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../js/OtherSections.js", import.meta.url), "utf8");

function between(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.notEqual(from, -1, `missing source anchor: ${start}`);
  assert.notEqual(to, -1, `missing source anchor: ${end}`);
  return source.slice(from, to);
}

test("proof generation does not try to deliver after asynchronous rendering", () => {
  const build = between("  const buildProofBlob = async (batch) => {", "  /* 配布は画像生成と分離する。");
  assert.match(build, /await I\.assessBatch/);
  assert.match(build, /await P\.canvasToBlob/);

  const prepare = between("  const makeProof = async (batch) => {", "  const verifyProofFile = async (event) => {");
  assert.match(prepare, /await buildProofBlob\(batch\)/);
  assert.match(prepare, /setProofArtifact\(/);
  assert.doesNotMatch(prepare, /navigator\.(?:share|clipboard)|saveProof\(|copyProof\(|shareProof\(/);
});

test("save, copy, and share delivery handlers are synchronous click actions", () => {
  const delivery = between("  const saveProof = (artifact) => {", "  const makeProof = async (batch) => {");
  for (const name of ["saveProof", "copyProof", "shareProof"]) {
    assert.match(delivery, new RegExp(`const ${name} = \\(artifact\\) => \\{\\s*if \\(!artifact`));
  }
  assert.doesNotMatch(delivery, /const (?:saveProof|copyProof|shareProof) = async/);
  assert.doesNotMatch(delivery, /\bawait\b/);
  assert.match(delivery, /a\.click\(\)/, "save starts the browser download from the click");
  assert.match(delivery, /navigator\.clipboard\.write\(/, "copy starts Clipboard API directly");
  assert.match(delivery, /navigator\.share\(/, "share starts Web Share API directly");
});

test("the ready artifact is delivered by separate user-triggered buttons", () => {
  assert.match(source, /onClick: \(\) => saveProof\(proofArtifact\)/);
  assert.match(source, /onClick: \(\) => copyProof\(proofArtifact\)/);
  assert.match(source, /onClick: \(\) => shareProof\(proofArtifact\)/);
  assert.match(source, /証明画像を準備/);
  assert.match(source, /先に画像を準備し、次の操作で端末へ保存・コピー・共有します。/);
  assert.match(source, /setTimeout\(\(\) => URL\.revokeObjectURL\(url\), 60000\)/);
});
