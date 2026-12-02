import {
  defaultGuidebookCampaign,
  guidebookCampaignPath,
  guidebookStagingHost,
  validateGuidebookCampaign,
  type GuidebookCampaign,
} from "../../src/lib/guidebookCampaign";

interface CampaignStorage {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface CampaignContext {
  request: Request;
  env: { ADMIN_CONTENT_KV?: CampaignStorage; ADMIN_API_TOKEN?: string };
}

interface CampaignRecord {
  settings: GuidebookCampaign;
  version: string;
}

const settingsKey = "guidebook-promo:staging:v1";
const coverKey = "guidebook-promo:staging:cover:";
const maxCoverBytes = 1024 * 1024;
const maxEncodedCover = Math.ceil(maxCoverBytes / 3) * 4;
const maxRequestBytes = maxEncodedCover + 85_000;
const coverIdPattern = /^[a-f0-9]{64}$/;
const defaultRecord = { settings: defaultGuidebookCampaign, version: "default" };

const json = (body: object, status = 200) => Response.json(body, {
  status,
  headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});

async function getCampaign(kv?: CampaignStorage): Promise<CampaignRecord> {
  const raw = await kv?.get(settingsKey);
  if (raw == null) return defaultRecord;
  const record = JSON.parse(raw);
  const settings = validateGuidebookCampaign(record.settings);
  if (!settings || typeof record.version !== "string") throw new Error("Invalid campaign record");
  return { settings, version: record.version };
}

function readCover(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const { mime, data } = input as { mime?: string; data?: string };
  if (typeof data !== "string" || data.length > maxEncodedCover || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = Uint8Array.from(atob(data), (value) => value.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length > maxCoverBytes) return null;
  const prefix = (signature: string, offset = 0) => [...signature].every((value, index) => bytes[offset + index] === value.charCodeAt(0));
  const valid =
    (mime === "image/png" && prefix("\x89PNG\r\n\x1a\n")) ||
    (mime === "image/jpeg" && prefix("\xff\xd8\xff")) ||
    (mime === "image/webp" && prefix("RIFF") && prefix("WEBP", 8));
  return valid ? { mime, data, bytes } : null;
}

export async function onRequestGet({ request, env }: CampaignContext) {
  const url = new URL(request.url);
  const isPreview = url.hostname.endsWith(".lexus-ec.pages.dev");
  const kv = isPreview ? env.ADMIN_CONTENT_KV : undefined;
  const id = url.searchParams.get("cover");
  try {
    if (id !== null) {
      if (!kv || !coverIdPattern.test(id)) return json({ error: "表紙が見つかりません。" }, 404);
      const raw = await kv.get(coverKey + id);
      if (!raw) return json({ error: "表紙が見つかりません。" }, 404);
      const cover = readCover(JSON.parse(raw));
      if (!cover) throw new Error("Invalid stored cover");
      return new Response(cover.bytes, {
        headers: {
          "Content-Type": cover.mime ?? "application/octet-stream",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    const record = await getCampaign(kv);
    return json({ ...record, editable: Boolean(kv && env.ADMIN_API_TOKEN && url.hostname === guidebookStagingHost) });
  } catch {
    return json({ error: "読本PRの設定を取得できませんでした。" }, 503);
  }
}

export async function onRequestPost({ request, env }: CampaignContext) {
  const url = new URL(request.url);
  if (url.origin !== `https://${guidebookStagingHost}` || request.headers.get("Origin") !== url.origin) {
    return json({ error: "保存はステージングの管理画面から操作してください。" }, 403);
  }
  const kv = env.ADMIN_CONTENT_KV;
  if (!kv || !env.ADMIN_API_TOKEN) return json({ error: "ステージングの保存先または管理用トークンが未設定です。" }, 503);
  if (request.headers.get("Authorization") !== `Bearer ${env.ADMIN_API_TOKEN}`) {
    return json({ error: "管理用トークンを確認してください。" }, 401);
  }
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
    return json({ error: "保存形式に誤りがあります。" }, 415);
  }
  if (Number(request.headers.get("Content-Length")) > maxRequestBytes) return json({ error: "送信データが大きすぎます。" }, 413);

  let input: { settings?: unknown; coverUpload?: unknown; expectedVersion?: string } | null;
  try {
    const body = await request.text();
    if (body.length > maxRequestBytes) return json({ error: "送信データが大きすぎます。" }, 413);
    input = JSON.parse(body);
  } catch {
    return json({ error: "送信データを読み取れませんでした。" }, 400);
  }
  const settings = validateGuidebookCampaign(input?.settings);
  if (!settings) return json({ error: "文言、表紙または掲載除外URLを確認してください。" }, 400);

  try {
    const current = await getCampaign(kv);
    if (input?.expectedVersion !== current.version) {
      return json({ error: "別の操作で設定が更新されました。ページを開き直してから編集してください。" }, 409);
    }
    if (input?.coverUpload !== undefined) {
      const cover = readCover(input.coverUpload);
      if (!cover) return json({ error: "表紙は1 MiB以下のWebP、JPEG、PNGを指定してください。" }, 400);
      const bytes = await crypto.subtle.digest("SHA-256", cover.bytes);
      const id = Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, "0")).join("");
      if (!await kv.get(coverKey + id)) await kv.put(coverKey + id, JSON.stringify({ mime: cover.mime, data: cover.data }));
      settings.cover.src = `${guidebookCampaignPath}?cover=${id}`;
    } else if (settings.cover.src.startsWith(guidebookCampaignPath)) {
      const id = settings.cover.src.split("=")[1];
      if (!await kv.get(coverKey + id)) return json({ error: "指定した表紙が見つかりません。" }, 400);
    }
    const record = { settings, version: crypto.randomUUID() };
    await kv.put(settingsKey, JSON.stringify(record));
    return json({ ...record, editable: true });
  } catch {
    return json({ error: "読本PRの設定を保存できませんでした。時間を置いてから再度お試しください。" }, 503);
  }
}
