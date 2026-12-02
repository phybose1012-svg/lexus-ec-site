const edition = 2027;
const title = `私大医学部合格読本 ${edition}`;

export const guidebookDelivery = {
  name: "guidebookDelivery",
  label: `医学部合格読本${edition}年度版の送付（無料）`,
  choices: ["希望する", "希望しない"],
  notice: "送付をご希望の方に、無料でお届けします。",
} as const;

export const guidebook = {
  title,
  shortTitle: `${edition}合格読本`,
  description: "全国31大学の私立医学部について、入試日程、試験科目・時間、学費、過去の入試結果を大学別に掲載。地域枠や共通テスト利用選抜、面接のポイント、現役医大生の体験談も収録しています。",
  cover: {
    src: `/assets/optimized/medical-guidebook-${edition}-cover.webp`,
    alt: `${title}年版の表紙`,
    width: 960,
    height: 1356,
  },
  request: {
    href: "/request-documents/",
    label: "資料請求する",
    shortLabel: "無料で請求",
    notice: "資料請求いただいた方に、無料でお届けします。",
    badge: "無料でプレゼント中！",
  },
} as const;
