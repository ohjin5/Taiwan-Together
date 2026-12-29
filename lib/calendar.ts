import { dateAt, type Entry } from "./alpha.ts";
import { duration } from "./smart.ts";
const clean = (s: string) => s.replace(/[\r\n\u0000-\u001f]/g, " ").trim();
function escapeText(s: string) {
  return clean(s).replace(/[\\;,]/g, (c) => "\\" + c);
}
function wrap(s: string) {
  let out = "",
    used = 0;
  const encoder = new TextEncoder();
  for (const ch of s) {
    let len = encoder.encode(ch).length;
    if (used + len > 75) {
      out += "\r\n ";
      used = 1;
    }
    out += ch;
    used += len;
  }
  return out;
}
export function shareText(rows: Entry[], start: string) {
  let day = -1;
  return rows
    .map((r) => {
      const header =
        day !== r.day
          ? (day === -1 ? "" : "\n") +
            dateAt(start, r.day) +
            " · Day " +
            (r.day + 1) +
            "\n"
          : "";
      day = r.day;
      return header + (r.time || "시간 미정") + "  " + clean(r.name);
    })
    .join("\n");
}
export function ics(rows: Entry[], start: string) {
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Trip Together//Travel//KO",
    "CALSCALE:GREGORIAN",
  ];
  for (const r of rows) {
    const date = dateAt(start, r.day).replaceAll("-", "");
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + crypto.randomUUID() + "@trip-together",
      "DTSTAMP:" + stamp,
    );
    if (r.time && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) {
      lines.push(
        "DTSTART:" + date + "T" + r.time.replace(":", "") + "00",
        "DURATION:PT" + Math.max(1, duration(r)) + "M",
      );
    } else lines.push("DTSTART;VALUE=DATE:" + date);
    lines.push("SUMMARY:" + escapeText(r.name), "END:VEVENT");
  }
  return [...lines, "END:VCALENDAR"].map(wrap).join("\r\n") + "\r\n";
}
