export type FestivePreference = "auto" | "enabled" | "disabled";
export type BrandLogoVariant = "light" | "dark" | "festive-light" | "festive-dark";

export function isFestiveSeasonActive(preference: FestivePreference, date: Date): boolean {
  if (preference === "enabled") return true;
  if (preference === "disabled") return false;
  const month = date.getMonth();
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 15);
}

export function selectBrandLogoVariant(
  preference: FestivePreference,
  date: Date,
  theme: "light" | "dark",
): BrandLogoVariant {
  const festive = isFestiveSeasonActive(preference, date);
  if (theme === "dark") return festive ? "festive-dark" : "dark";
  return festive ? "festive-light" : "light";
}
