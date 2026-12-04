import test from "node:test";
import assert from "node:assert/strict";
import { isFestiveSeasonActive, selectBrandLogoVariant } from "../src/snowSeason.ts";

const localDate = (month, day) => new Date(2024, month - 1, day, 12);

test("auto mode follows the local December 1 through January 15 season", () => {
  assert.equal(isFestiveSeasonActive("auto", localDate(11, 30)), false);
  assert.equal(isFestiveSeasonActive("auto", localDate(12, 1)), true);
  assert.equal(isFestiveSeasonActive("auto", localDate(1, 15)), true);
  assert.equal(isFestiveSeasonActive("auto", localDate(1, 16)), false);
  assert.equal(isFestiveSeasonActive("auto", localDate(2, 29)), false);
});

test("explicit festive preference overrides the date", () => {
  assert.equal(isFestiveSeasonActive("enabled", localDate(6, 1)), true);
  assert.equal(isFestiveSeasonActive("disabled", localDate(12, 1)), false);
});

test("selectBrandLogoVariant follows the same festive mode function and theme", () => {
  assert.equal(selectBrandLogoVariant("auto", localDate(12, 5), "light"), "festive-light");
  assert.equal(selectBrandLogoVariant("auto", localDate(12, 5), "dark"), "festive-dark");
  assert.equal(selectBrandLogoVariant("auto", localDate(6, 1), "light"), "light");
  assert.equal(selectBrandLogoVariant("auto", localDate(6, 1), "dark"), "dark");
  assert.equal(selectBrandLogoVariant("enabled", localDate(6, 1), "light"), "festive-light");
  assert.equal(selectBrandLogoVariant("enabled", localDate(6, 1), "dark"), "festive-dark");
  assert.equal(selectBrandLogoVariant("disabled", localDate(12, 5), "light"), "light");
  assert.equal(selectBrandLogoVariant("disabled", localDate(12, 5), "dark"), "dark");
});
