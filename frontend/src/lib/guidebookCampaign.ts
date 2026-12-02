import { guidebook } from "../data/guidebookCover";

export const guidebookCampaignPath = "/api/guidebook-promo";
export const guidebookStagingHost = "staging.lexus-ec.pages.dev";
const coverUploadPath = /^\/api\/guidebook-promo\?cover=[a-f0-9]{64}$/;
const siteCoverPath = /^\/assets\/[a-zA-Z0-9_./-]+\.(?:webp|png|jpe?g)$/i;
const articlePath = /^\/(?:[^\s/?#]+\/)*[^\s/?#]+\/$/;

export interface GuidebookCampaign {
  enabled: boolean;
  title: string;
  description: string;
  notice: string;
  badge: string;
  buttonLabel: string;
  shortTitle: string;
  shortLabel: string;
  cover: { src: string; alt: string; width: number; height: number };
  excludedArticles: string[];
}

export const defaultGuidebookCampaign: GuidebookCampaign = {
  enabled: true,
  title: guidebook.title,
  description: guidebook.description,
  notice: guidebook.request.notice,
  badge: guidebook.request.badge,
  buttonLabel: guidebook.request.label,
  shortTitle: guidebook.shortTitle,
  shortLabel: guidebook.request.shortLabel,
  cover: { ...guidebook.cover },
  excludedArticles: [],
};

const limits = {
  title: 100,
  description: 650,
  notice: 170,
  badge: 40,
  buttonLabel: 36,
  shortTitle: 20,
  shortLabel: 22,
} as const;

export const normalizeGuidebookArticlePath = (path: string) => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(path.trim());
  } catch {
    return null;
  }
  const normalized = decoded.endsWith("/") ? decoded : decoded + "/";
  if (!articlePath.test(normalized) || normalized.includes("\\") || normalized.split("/").some((segment) => segment === ".." || segment === ".")) return null;
  return normalized;
};

export const validateGuidebookCampaign = (input: unknown): GuidebookCampaign | null => {
  if (!input || typeof input !== "object") return null;
  const data = input as GuidebookCampaign;
  if (typeof data.enabled !== "boolean") return null;
  for (const [key, length] of Object.entries(limits) as [keyof typeof limits, number][]) {
    if (typeof data[key] !== "string" || !data[key].trim() || data[key].length > length) return null;
  }
  const cover = data.cover;
  if (!cover || typeof cover.src !== "string" || cover.src.includes("..") ||
      !(siteCoverPath.test(cover.src) || coverUploadPath.test(cover.src))) return null;
  if (typeof cover.alt !== "string" || !cover.alt.trim() || cover.alt.length > 200) return null;
  if (!Number.isInteger(cover.width) || !Number.isInteger(cover.height) ||
      Math.min(cover.width, cover.height) < 1 || Math.max(cover.width, cover.height) > 4096) return null;
  if (!Array.isArray(data.excludedArticles) || data.excludedArticles.length > 100) return null;
  const paths = data.excludedArticles.map((path) => typeof path === "string" && path.length <= 300 ? normalizeGuidebookArticlePath(path) : null);
  if (paths.some((path) => !path)) return null;
  return {
    enabled: data.enabled,
    title: data.title.trim(), description: data.description.trim(), notice: data.notice.trim(),
    badge: data.badge.trim(), buttonLabel: data.buttonLabel.trim(),
    shortTitle: data.shortTitle.trim(), shortLabel: data.shortLabel.trim(),
    cover: { src: cover.src, alt: cover.alt.trim(), width: cover.width, height: cover.height },
    excludedArticles: [...new Set(paths.filter((path): path is string => path !== null))],
  };
};

export const hasEmbeddedGuidebookPromo = (html: string) =>
  /<[^>]+(?:\bdata-guidebook-promo(?:[\s=>]|$)|\bclass=["'][^"']*\bguidebook-promo(?:[\s"']|$))/i.test(html) ||
  (/(?:資料請求した方へ\s*プレゼント|医学部合格読本に関するご案内)/.test(html) &&
    /(?:PR用見本|読本[-_ ]?20\d{2}|medical-guidebook-20\d{2})/i.test(html));
