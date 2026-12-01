import { extractLegacyContentByPath } from "./fixedPageSource";
import { getLegacyRedirectByPath } from "./legacyRedirects";

const site = new URL("https://lexus-ec.com");
const directory = extractLegacyContentByPath("/top/information-kokuritsu/");

function internalPath(href: string) {
  try {
    const url = new URL(href, site);
    if (url.hostname !== site.hostname && url.hostname !== "www." + site.hostname) return null;
    const path = decodeURIComponent(url.pathname).replace(/\/+$/, "");
    return path ? path + "/" : null;
  } catch {
    return null;
  }
}

const paths = new Set<string>();
for (const match of (directory?.contentHtml ?? "").matchAll(/<a\b[^>]*\shref\s*=\s*["']([^"']+)["']/gi)) {
  const path = internalPath(match[1]);
  if (!path) continue;
  paths.add(path);
  const redirect = getLegacyRedirectByPath(path);
  const destination = redirect && internalPath(redirect.to);
  if (destination) paths.add(destination);
}

export function isNationalMedicalDirectoryArticle(path: string, categories: string[]) {
  return categories.includes("国公立医学部") || paths.has(internalPath(path) ?? "");
}
