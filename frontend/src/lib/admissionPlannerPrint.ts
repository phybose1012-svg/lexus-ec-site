import type { AdmissionPlanResult, PlannerCalendarEvent } from "./admissionPlannerEngine";

export type PlannerPrintFormat = "detail" | "month";

type Day = { date: string; day: number; weekday: number; events: PlannerCalendarEvent[] };
type Month = { year: number; month: number; days: Day[] };
type Sheet = { page: HTMLElement; body: HTMLElement };

export const plannerPrintImages = [
  "/assets/optimized/header-logo-900.webp",
  "/illustrations/admissions/planner-print-artwork.png",
] as const;

const weekdays = ["月", "火", "水", "木", "金", "土", "日"];
const cellLimit = 5;
const closingNote = "出願・受験前には各大学の最新の募集要項をご確認ください。";
const icons = {
  open: "M3 8v6h10V8M8 11V2M5 5l3-3 3 3",
  close: "M8 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8 4v4l3 2",
  exam: "M9 3H3v11h8v-4M6 11l.8-3L12 3l2 2-5 5z",
  second: "M9 3H3v11h8v-4M6 11l.8-3L12 3l2 2-5 5zM5 5h2",
  single: "M3 11l1-3 7-6 3 3-7 6zM9 4l3 3M3 14h10",
  notice: "M2 4h12v8H2zM2 4l6 5 6-5",
  result: "M8 2l2 4 4 .5-3 3 .7 4.5L8 12l-3.7 2 .7-4.5-3-3L6 6z",
  procedure: "M2.5 3h11v10h-11zM5 8l2 2 4-4",
} as const;

const eventTypes: Record<PlannerCalendarEvent["type"], [string, string, keyof typeof icons, string]> = {
  applicationStart: ["出願開始", "開始", "open", "green"],
  applicationDeadline: ["出願締切", "締切", "close", "red"],
  commonTest: ["共通テスト", "共テ", "exam", "blue"],
  firstExam: ["一次試験", "一次", "exam", "blue"],
  firstResult: ["一次合格発表", "一次発表", "notice", "purple"],
  secondExam: ["二次試験", "二次", "second", "blue"],
  singleExam: ["試験（段階区分なし）", "試験", "single", "blue"],
  finalResult: ["合格発表", "発表", "result", "purple"],
  procedureDeadline: ["入学手続締切", "手続", "procedure", "gold"],
};

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string) {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function icon(name: keyof typeof icons) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", icons[name]);
  svg.append(path);
  return svg;
}

function eventType(type: PlannerCalendarEvent["type"], short: boolean) {
  const [label, compact, shape, color] = eventTypes[type];
  const item = node("span", `planner-paper-type tone-${color}`);
  item.append(icon(shape), node("span", "", short ? compact : label));
  return item;
}

function groupMonths(events: AdmissionPlanResult["calendar"]): Month[] {
  const dates = new Map<string, PlannerCalendarEvent[]>();
  for (const event of events) {
    const list = dates.get(event.date) ?? [];
    list.push(event);
    dates.set(event.date, list);
  }
  const keys = [...new Set([...dates.keys()].map((date) => date.slice(0, 7)))].sort();
  return keys.map((key) => {
    const [year, month] = key.split("-").map(Number);
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days = Array.from({ length: count }, (_, index) => {
      const day = index + 1;
      const date = `${key}-${String(day).padStart(2, "0")}`;
      const weekday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
      return { date, day, weekday, events: dates.get(date) ?? [] };
    });
    return { year, month, days };
  });
}

function stateLabel(event: PlannerCalendarEvent, hardConflicts: Set<string>) {
  if (hardConflicts.has(event.id)) return ["同日重複", "重"];
  if (event.state === "decision") return ["要判断", "判"];
  if (event.state === "conditional") return ["要注意", "注"];
  if (event.state === "pending") return ["一部未公表", "未"];
  if (event.state === "alternative") return ["候補日", "候"];
  if (event.state === "selected") return [event.recommended ? "おすすめ" : "選択日", ""];
  return ["", ""];
}

const monthLabel = (month: Month) => `${month.year}年${month.month}月`;
const monthCount = (month: Month) => {
  const events = month.days.flatMap((day) => day.events);
  return `${new Set(events.map((event) => event.universityName)).size}大学・${events.length}件`;
};
const weekdayClass = (index: number) => index === 6 ? " is-sunday" : index === 5 ? " is-saturday" : "";

function image(src: string, className: string, alt: string) {
  const img = node("img", className);
  img.src = src;
  img.alt = alt;
  return img;
}

function makeSheet(root: HTMLElement, kind: string, title: string, year: number, month: Month | undefined, banner: boolean): Sheet {
  const page = node("article", `planner-paper planner-paper--${kind}`);
  page.dataset.plannerPrintSheet = kind;
  if (month) page.dataset.plannerPrintMonth = monthLabel(month);
  const brand = node("header", `planner-paper-brand${banner ? " has-artwork" : ""}`);
  const logo = image(plannerPrintImages[0], "planner-paper-logo", "レクサス教育センター");
  const heading = node("div", "planner-paper-heading");
  if (banner) heading.append(node("p", "planner-paper-year", `${year}年度 私立医学部受験`));
  heading.append(node("h1", "", title));
  if (month) heading.append(node("p", "planner-paper-month-label", `${monthLabel(month)}　${monthCount(month)}`));
  if (banner) {
    const artwork = image(plannerPrintImages[1], "planner-paper-artwork", "自分を信じろ！");
    brand.append(logo, heading, artwork);
  } else {
    brand.append(logo, heading);
  }

  const body = node("div", "planner-paper-body");
  const footer = node("footer", "planner-paper-footer");
  footer.append(node("small", "", closingNote), node("small", "planner-paper-page-number"));
  page.append(brand, body, footer);
  root.append(page);
  return { page, body };
}

function detailEvent(event: PlannerCalendarEvent, hardConflicts: Set<string>) {
  const row = node("li", "planner-paper-event");
  const copy = node("div", "planner-paper-event-copy");
  const title = node("div", "planner-paper-event-title");
  title.append(node("strong", "", event.universityName));
  const [state] = stateLabel(event, hardConflicts);
  if (state) title.append(node("small", "planner-paper-state", state));
  copy.append(title);
  if (event.routeNames.length) copy.append(node("p", "", event.routeNames.join("・")));
  if (event.detail) copy.append(node("p", "planner-paper-event-detail", event.detail));
  row.append(eventType(event.type, false), copy);
  return row;
}

function dateBlock(day: Day, events: PlannerCalendarEvent[], hardConflicts: Set<string>, continuation = false) {
  const block = node("section", `planner-paper-day${events.length ? "" : " is-empty"}`);
  block.dataset.plannerPrintDate = day.date;
  const label = node("time", `planner-paper-day-label${weekdayClass(day.weekday)}`);
  label.dateTime = day.date;
  label.append(node("strong", "", String(day.day).padStart(2, "0")), node("span", "", weekdays[day.weekday]));
  if (continuation) label.append(node("small", "", "続き"));
  const rows = node("ul", "planner-paper-events");
  rows.append(...events.map((event) => detailEvent(event, hardConflicts)));
  block.append(label, rows);
  return { block, rows };
}

function fits(block: HTMLElement, area: HTMLElement) {
  return block.getBoundingClientRect().bottom <= area.getBoundingClientRect().bottom - 1;
}

function paginateDays(days: Day[], hardConflicts: Set<string>, nextSheet: () => Sheet, columns = 1) {
  let sheet: Sheet;
  let area: HTMLElement;
  let areas: HTMLElement[] = [];
  let index = 0;
  const advance = () => {
    if (++index >= areas.length) {
      sheet = nextSheet();
      if (columns > 1) sheet.body.classList.add("planner-paper-columns");
      areas = Array.from({ length: columns }, () => node("div", "planner-paper-list"));
      sheet.body.append(...areas);
      index = 0;
    }
    area = areas[index];
  };
  advance();

  for (const day of days) {
    const full = dateBlock(day, day.events, hardConflicts);
    const hasPreviousDay = area!.childElementCount > 0;
    area!.append(full.block);
    if (fits(full.block, area!)) continue;
    full.block.remove();
    if (hasPreviousDay) {
      advance();
      area!.append(full.block);
      if (fits(full.block, area!)) continue;
      full.block.remove();
    }

    // A very busy day may span more than one printed column or page.
    let current = dateBlock(day, [], hardConflicts);
    current.block.classList.remove("is-empty");
    area!.append(current.block);
    for (const event of day.events) {
      const entry = detailEvent(event, hardConflicts);
      current.rows.append(entry);
      if (fits(current.block, area!)) continue;
      if (current.rows.childElementCount > 1) {
        entry.remove();
        advance();
        current = dateBlock(day, [], hardConflicts, true);
        current.block.classList.remove("is-empty");
        area!.append(current.block);
        current.rows.append(entry);
      }
      if (!fits(current.block, area!)) sheet!.page.classList.add("planner-paper--flow");
    }
  }
}

function drawMonthGrid(sheet: Sheet, month: Month, hardConflicts: Set<string>) {
  const legend = node("div", "planner-paper-legend");
  for (const type of Object.keys(eventTypes) as PlannerCalendarEvent["type"][]) legend.append(eventType(type, false));
  legend.append(node("small", "planner-paper-state-legend", "重 同日重複　判 要判断　注 要注意　候 候補日　未 一部未公表"));
  const table = node("div", "planner-paper-grid");
  const leading = month.days[0].weekday;
  const weeks = Math.ceil((leading + month.days.length) / 7);
  table.style.setProperty("--weeks", String(weeks));
  weekdays.forEach((day, index) => table.append(node("div", `planner-paper-weekday${weekdayClass(index)}`, day)));
  for (let i = 0; i < weeks * 7; i += 1) {
    const day = month.days[i - leading];
    const cell = node("div", `planner-paper-cell${weekdayClass(i % 7)}${day ? "" : " is-outside"}`);
    if (day) {
      cell.dataset.plannerPrintDate = day.date;
      const header = node("div", "planner-paper-cell-head");
      header.append(node("strong", "", String(day.day)));
      if (day.events.length > cellLimit) header.append(node("span", "planner-paper-more", `ほか${day.events.length - cellLimit}件`));
      cell.append(header);
      for (const event of day.events.slice(0, cellLimit)) {
        const [, , , color] = eventTypes[event.type];
        const row = node("div", `planner-paper-grid-event tone-${color}`);
        const [, state] = stateLabel(event, hardConflicts);
        row.append(eventType(event.type, true), node("span", "planner-paper-school-short", event.universityName.replace(/大学(?:医学部)?$/, "")));
        if (state) row.append(node("small", "planner-paper-grid-state", state));
        cell.append(row);
      }
    }
    table.append(cell);
  }
  sheet.body.classList.add("planner-paper-calendar-layout");
  sheet.body.append(legend, table, node("p", "planner-paper-to-list", "全日程の一覧は次ページへ"));
}

export function renderPlannerPrint(root: HTMLElement, result: AdmissionPlanResult, year: number, format: PlannerPrintFormat) {
  root.replaceChildren();
  root.dataset.plannerPrintFormat = format;
  const months = groupMonths(result.calendar);
  const conflicts = new Set(result.conflicts.filter((conflict) => conflict.severity === "hard").flatMap((conflict) =>
    [conflict.left, conflict.right].map((assignment) => `${assignment.groupId}--${conflict.date}`),
  ));

  if (!months.length) {
    const { body } = makeSheet(root, format, "受験日程表", year, undefined, true);
    body.append(node("p", "planner-paper-empty", "選択した方式は、現在カレンダーに載せられる日程がありません。"));
    const routes = node("ul", "planner-paper-selected-routes");
    result.selectedRoutes.forEach((route) => routes.append(node("li", "", `${route.universityName}｜${route.routeName}`)));
    body.append(routes);
  }

  for (const month of months) {
    if (format === "detail") {
      let first = true;
      paginateDays(month.days, conflicts, () => {
        const sheet = makeSheet(root, "detail", "受験日程表", year, month, first);
        first = false;
        return sheet;
      });
    } else {
      drawMonthGrid(makeSheet(root, "month", "月間カレンダー", year, month, true), month, conflicts);
      paginateDays(month.days.filter((day) => day.events.length > 0), conflicts,
        () => makeSheet(root, "appendix", "月間日程一覧", year, month, true), 2);
    }
  }
  const numbers = root.querySelectorAll<HTMLElement>(".planner-paper-page-number");
  numbers.forEach((number, index) => { number.textContent = `${index + 1} / ${numbers.length}`; });
}
