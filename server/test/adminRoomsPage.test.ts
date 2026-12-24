import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { adminCampaignPageHtml } from "../src/adminCampaignPage.js";
import { adminChatPageHtml } from "../src/adminChatPage.js";
import { adminCosmeticsPageHtml } from "../src/adminCosmeticsPage.js";
import { adminFeedbackPageHtml } from "../src/adminFeedbackPage.js";
import { adminHeaderPageHtml } from "../src/adminHeaderPage.js";
import { adminLandPageHtml } from "../src/adminLandPage.js";
import { adminModerationPageHtml } from "../src/adminModerationPage.js";
import { adminPricingPageHtml } from "../src/adminPricingPage.js";
import { adminRoomsPageHtml } from "../src/adminRoomsPage.js";
import { adminSettingsPageHtml } from "../src/adminSettingsPage.js";
import { adminSystemPageHtml } from "../src/adminSystemPage.js";
import { adminUserPageHtml } from "../src/adminUserPage.js";
import { analyticsAdminPageHtml } from "../src/analyticsAdminPage.js";

/** Page scripts live in template strings, so the type-check never sees a stray line break in one. */
for (const [name, html] of Object.entries({
  admin: analyticsAdminPageHtml,
  campaign: adminCampaignPageHtml,
  chat: adminChatPageHtml,
  cosmetics: adminCosmeticsPageHtml,
  feedback: adminFeedbackPageHtml,
  header: adminHeaderPageHtml,
  land: adminLandPageHtml,
  moderation: adminModerationPageHtml,
  pricing: adminPricingPageHtml,
  rooms: adminRoomsPageHtml,
  settings: adminSettingsPageHtml,
  system: adminSystemPageHtml,
  user: adminUserPageHtml,
})) {
  test(`admin ${name} page scripts parse`, () => {
    const scripts = [...html().matchAll(/<script(?![^>]*(?:src=|type="(?:module|importmap)"))[^>]*>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length > 0);
    for (const [, code] of scripts) assert.doesNotThrow(() => new vm.Script(code!));
  });
}
