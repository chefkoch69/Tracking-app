import { dayKey } from '../model/dates';
import type { HealthDay } from '../model/types';

/**
 * Rohdaten aus Apple Health, wie sie ein Kurzbefehl Zeile für Zeile schickt – für mehrere Tage
 * auf einmal (damit Tage ohne Handy rückwirkend nachkommen):
 *
 *   S|<Beginn>|<Ende>|<Wert>|<Quelle>    Schlafanalyse (Wert z. B. Core, Deep, REM, Asleep, In Bed, Awake)
 *   T|<Beginn>|<Ende>|<Anzahl>|<Quelle>  Schritte
 *   H|<Beginn>|<Ende>|<Puls>|<Quelle>    Herzfrequenz (optional)
 *   V|<Beginn>|<Ende>|<ms>|<Quelle>      Herzfrequenzvariabilität (optional)
 *   R|<Beginn>|<Ende>|<Puls>|<Quelle>    Ruheherzfrequenz (optional, geht vor dem Wert aus H)
 *   E|<Beginn>|<Ende>|<min>|<Quelle>     Trainingsminuten (optional)
 *   A|<Beginn>|<Ende>|<kcal>|<Quelle>    Aktive Energie (optional)
 *   W|<Beginn>|<Ende>|<kg>|<Quelle>      Gewicht (optional)
 *
 * Statt des Buchstabens darf auch der Name des Health-Typs stehen (englisch oder deutsch,
 * z. B. „Resting Heart Rate“, „Trainingsminuten“), falls ein Kurzbefehl die Eigenschaft „Typ“ nutzt.
 *
 * Daraus wird je Nacht Einschlafen, Aufwachen und Schlafdauer, je Tag die Schritte und ein
 * Ruhepuls. Bei mehreren Quellen (iPhone + Armband) zählt je Tag die Quelle mit den meisten Daten,
 * damit nichts doppelt gezählt wird.
 */

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, mär: 2, apr: 3, may: 4, mai: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, okt: 9, nov: 10, dec: 11, dez: 11,
};

/** Datum in den Formaten, die Kurzbefehle erzeugen (ISO, englisch, deutsch). */
export function parseShortcutDate(raw: string): Date | null {
  const s = raw.trim().replace(/ | /g, ' ');
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(s.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const time = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
  let h = time ? Number(time[1]) : 0;
  const min = time ? Number(time[2]) : 0;
  if (time?.[4]) {
    const pm = time[4].toUpperCase() === 'PM';
    if (pm && h < 12) h += 12;
    if (!pm && h === 12) h = 0;
  }
  let m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/); // 30.11.2026
  if (m) return new Date(Number(m[3].length === 2 ? `20${m[3]}` : m[3]), Number(m[2]) - 1, Number(m[1]), h, min);
  m = s.match(/(\d{1,2})\.?\s+([A-Za-zäÄ]{3})[a-zä]*\.?\s+(\d{4})/); // 30. Nov. 2026
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) return new Date(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]), h, min);
  m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/); // Nov 30, 2026
  if (m && MONTHS[m[1].toLowerCase()] !== undefined) return new Date(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2]), h, min);
  return null;
}

interface Sample {
  kind: string;
  start: Date;
  end: Date;
  value: string;
  source: string;
}

/** Kennbuchstabe einer Zeile: Buchstabe selbst oder Name des Health-Typs (englisch/deutsch). */
export function sampleKind(raw: string): string | null {
  const t = raw.trim().toLowerCase();
  if (/^[sthvrewa]$/.test(t)) return t.toUpperCase();
  if (/sleep|schlaf/.test(t)) return 'S';
  if (/^steps?\b|step count|schritte/.test(t)) return 'T';
  if (/variab/.test(t)) return 'V';
  if (/resting|ruhe/.test(t)) return 'R';
  if (/heart rate|herzfrequenz|^puls/.test(t)) return 'H';
  if (/exercise|training/.test(t)) return 'E';
  if (/active energy|aktive energie|aktivenergie/.test(t)) return 'A';
  if (/weight|body mass|gewicht/.test(t)) return 'W';
  return null;
}

export const looksLikeSamples = (text: string) => text.split(/\r?\n/).some((l) => {
  const parts = l.split('|');
  return parts.length >= 4 && sampleKind(parts[0]) !== null;
});

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/** Ganze Zahl (Schritte, Puls): Tausenderpunkte/-kommas ignorieren, Nachkommastellen abschneiden. */
const num = (s: string) => {
  const t = s.trim().replace(/[.,]\d{1,2}$/, '');
  const n = Number(t.replace(/[^\d-]/g, ''));
  return t && Number.isFinite(n) ? n : null;
};
/** Kommazahl (Gewicht, Minuten): „72,5“, „72.5“, „1.234,5“, Einheit dahinter ignorieren. */
const dec = (s: string) => {
  let t = s.trim().replace(/[^\d.,-]/g, '');
  if (/,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  const n = Number(t);
  return t && Number.isFinite(n) ? n : null;
};

export function parseHealthSamples(text: string): HealthDay[] {
  const samples: Sample[] = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.split('|').map((x) => x.trim());
    const kind = parts.length >= 4 ? sampleKind(parts[0]) : null;
    if (!kind) continue;
    const start = parseShortcutDate(parts[1]);
    const end = parseShortcutDate(parts[2]) ?? start;
    if (!start || !end) continue;
    samples.push({ kind, start, end, value: parts[3], source: parts[4] || '' });
  }
  const days = new Map<string, HealthDay>();
  const day = (k: string) => {
    let d = days.get(k);
    if (!d) days.set(k, (d = { date: k, source: 'health' }));
    return d;
  };

  // Eine Quelle wählen: die mit den meisten Einträgen (Armband statt iPhone, keine Doppelzählung)
  const bestSource = (list: Sample[]) => {
    const count = new Map<string, number>();
    for (const x of list) count.set(x.source, (count.get(x.source) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  };

  // --- Schlaf: Phasen zu Nächten zusammenfassen (Lücke > 3 h = neue Nacht)
  const sleepAll = samples.filter((x) => x.kind === 'S');
  const src = bestSource(sleepAll);
  const sleep = sleepAll.filter((x) => x.source === src).sort((a, b) => a.start.getTime() - b.start.getTime());
  const asleep = (v: string) => !/bed|bett|awake|wach/i.test(v);
  const hasStages = sleep.some((x) => asleep(x.value));
  const used = hasStages ? sleep.filter((x) => asleep(x.value)) : sleep;
  const sessions: Sample[][] = [];
  for (const x of used) {
    const cur = sessions[sessions.length - 1];
    const lastEnd = cur ? Math.max(...cur.map((y) => y.end.getTime())) : 0;
    if (cur && x.start.getTime() - lastEnd < 3 * 3600e3) cur.push(x);
    else sessions.push([x]);
  }
  for (const ses of sessions) {
    // Dauer ohne Überlappungen
    let total = 0;
    let curEnd = 0;
    for (const x of ses) {
      const a = Math.max(x.start.getTime(), curEnd);
      const b = x.end.getTime();
      if (b > a) total += b - a;
      curEnd = Math.max(curEnd, b);
    }
    const hours = total / 3600e3;
    if (hours < 2) continue; // Nickerchen
    const wake = new Date(Math.max(...ses.map((x) => x.end.getTime())));
    const startAt = new Date(Math.min(...ses.map((x) => x.start.getTime())));
    const d = day(dayKey(wake));
    d.wake = hhmm(wake);
    d.sleepStart = hhmm(startAt);
    d.sleepHours = Math.round(hours * 100) / 100;
  }

  // --- Schritte je Tag (eine Quelle je Tag)
  const steps = samples.filter((x) => x.kind === 'T');
  const byDay = new Map<string, Map<string, number>>();
  for (const x of steps) {
    const v = num(x.value);
    if (v === null) continue;
    const k = dayKey(x.start);
    const m = byDay.get(k) ?? new Map<string, number>();
    m.set(x.source, (m.get(x.source) ?? 0) + v);
    byDay.set(k, m);
  }
  for (const [k, m] of byDay) day(k).steps = Math.round(Math.max(...m.values()));

  // Summe je Tag, eine Quelle je Tag (die mit der größten Summe) – für Trainingsminuten und aktive Energie
  const sumPerDay = (kind: string) => {
    const per = new Map<string, Map<string, number>>();
    for (const x of samples.filter((s) => s.kind === kind)) {
      const v = dec(x.value);
      if (v === null || v < 0) continue;
      const k = dayKey(x.start);
      const m = per.get(k) ?? new Map<string, number>();
      m.set(x.source, (m.get(x.source) ?? 0) + v);
      per.set(k, m);
    }
    return [...per].map(([k, m]) => [k, Math.round(Math.max(...m.values()))] as const);
  };
  for (const [k, v] of sumPerDay('E')) day(k).exerciseMin = v;
  for (const [k, v] of sumPerDay('A')) day(k).activeKcal = v;

  // --- Ruhepuls: niedrige Werte der Nacht (0–6 Uhr), 10. Perzentil
  const hr = new Map<string, number[]>();
  for (const x of samples.filter((s) => s.kind === 'H')) {
    const v = num(x.value);
    if (v === null || v < 30 || v > 200 || x.start.getHours() >= 6) continue;
    const k = dayKey(x.start);
    hr.set(k, [...(hr.get(k) ?? []), v]);
  }
  for (const [k, list] of hr) day(k).restingHr = [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.1)];

  // --- Ruheherzfrequenz direkt aus Health (genauer als die Schätzung aus H): Mittel je Tag
  const rest = new Map<string, number[]>();
  for (const x of samples.filter((s) => s.kind === 'R')) {
    const v = dec(x.value);
    if (v === null || v < 25 || v > 150) continue;
    const k = dayKey(x.start);
    rest.set(k, [...(rest.get(k) ?? []), v]);
  }
  for (const [k, list] of rest) day(k).restingHr = Math.round(list.reduce((a, b) => a + b, 0) / list.length);

  // --- Gewicht: letzte Messung des Tages
  const weights = samples.filter((s) => s.kind === 'W').sort((a, b) => a.start.getTime() - b.start.getTime());
  for (const x of weights) {
    const v = dec(x.value);
    if (v === null || v < 20 || v > 400) continue;
    day(dayKey(x.start)).weight = Math.round(v * 10) / 10;
  }

  // --- HRV: Mittel je Tag
  const hrv = new Map<string, number[]>();
  for (const x of samples.filter((s) => s.kind === 'V')) {
    const v = num(x.value);
    if (v === null || v <= 0 || v > 400) continue;
    const k = dayKey(x.start);
    hrv.set(k, [...(hrv.get(k) ?? []), v]);
  }
  for (const [k, list] of hrv) day(k).hrv = Math.round(list.reduce((a, b) => a + b, 0) / list.length);

  return [...days.values()]
    .filter((d) => d.wake || [d.steps, d.restingHr, d.hrv, d.exerciseMin, d.activeKcal, d.weight].some((v) => v !== undefined))
    .sort((a, b) => a.date.localeCompare(b.date));
}
