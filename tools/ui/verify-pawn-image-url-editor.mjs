import assert from "node:assert/strict";
import { loadPlaywright, openApp, BASE_URL } from "./harness.mjs";

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ headless: true });
const profiles = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 }
];

async function activate(page, locator, width) {
  await locator.waitFor({ state: "visible", timeout: 10000 });
  if (width <= 640) await locator.tap({ timeout: 5000 });
  else await locator.click({ timeout: 5000 });
}

async function openBaseEditor(page, width) {
  if (width <= 640) {
    const build = page.locator(".btype-mobile-bottom-nav")
      .getByRole("button", { name: "ビルド", exact: true });
    await activate(page, build, width);
  } else {
    const build = page.locator('.rail-item[title="ビルド"]').first();
    await activate(page, build, width);
  }
  const baseTab = page.locator("#btab-baseinfo");
  await activate(page, baseTab, width);
  const details = page.locator(".piece-image-details").first();
  await details.waitFor({ state: "visible", timeout: 10000 });
  if (!(await details.evaluate((element) => element.open))) {
    await activate(page, details.locator(":scope > summary"), width);
  }
  const input = page.locator("#piece-image-urls");
  await input.waitFor({ state: "visible", timeout: 10000 });
  return input;
}

try {
  for (const profile of profiles) {
    const { context, page, errors } = await openApp(browser, {
      url: BASE_URL,
      width: profile.width,
      height: profile.height
    });
    try {
      const input = await openBaseEditor(page, profile.width);
      const baseUrl = "https://portrait.example.test/base.png";
      const faceUrl = "https://portrait.example.test/face.png";

      // Enter must preserve the trailing blank line, allowing the next URL to be typed.
      await input.fill(baseUrl);
      await input.focus();
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.type(faceUrl);
      const expected = baseUrl + "\n" + faceUrl;
      assert.equal(await input.inputValue(), expected, profile.name + ": Enterで2件目を入力できる");
      assert.deepEqual(
        await page.evaluate((value) => window.LBT_gen.normalizeImageUrls(value), expected),
        [baseUrl, faceUrl],
        profile.name + ": プレビュー／出力側は2件のURLとして正規化される"
      );
      assert.match(await page.locator(".piece-url-count").innerText(), /登録 2件/);

      // The explicit add-line control must focus the textarea at its end.
      await input.fill(baseUrl);
      const addLine = page.locator(".piece-url-add-line");
      await activate(page, addLine, profile.width);
      await page.waitForFunction(() => document.activeElement?.id === "piece-image-urls", null, { timeout: 3000 });
      await page.keyboard.type(faceUrl);
      assert.equal(await input.inputValue(), expected, profile.name + ": 追加ボタンから2件目を入力できる");
      assert.deepEqual(
        await page.evaluate((value) => window.LBT_gen.normalizeImageUrls(value), await input.inputValue()),
        [baseUrl, faceUrl]
      );

      console.log("[pawn-url-editor] " + profile.name + ": Enter / 追加ボタン / 2件正規化 OK");
      if (errors.length) {
        throw new Error(profile.name + ": app console/network errors: " + errors.slice(0, 5).join(" | "));
      }
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
