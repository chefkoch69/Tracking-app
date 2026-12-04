import { useEffect, useMemo, useRef, useState } from 'react';
import { visibleArea } from '../../app/keepInView';
import { scrollBehavior } from '../../app/motion';
import { cameBack, dayViewPath, goBack, navigate, replacePath } from '../../app/router';
import { Doodle } from '../../components/Doodle';
import { askConfirm } from '../../components/confirm';
import { LastNightProvider } from '../../components/entryContext';
import { Sheet } from '../../components/Sheet';
import { UndoBar, useUndo } from '../../components/UndoBar';
import { useDaySwipe } from '../../components/useDaySwipe';
import { entriesByDay } from '../../core/analysis/verlauf';
import { activityEnd } from '../../core/diary/activities';
import { HOUR_PX, clockText, diaryDayRange, slotAt, timelineY, buildDayTimeline, type TimelineItem, type TimelineOverflow } from '../../core/diary/dayTimeline';
import { clockOnDiaryDay } from '../../core/diary/entryTime';
import { mainTracker } from '../../core/diary/mainTracker';
import {
  EDGE_GRAB_PX,
  UNDO_CHANGED,
  undoAddBlocked,
  HANDLE_HIT,
  changeText,
  draftFromDraw,
  draftFromTap,
  draftMove,
  draftResize,
  dragLabel,
  moveEntry,
  resizeActivity,
  retimeDraft,
  snap,
  undoFields,
  undoTimes,
  yToTime,
  type Clamp,
  type DragResult,
} from '../../core/diary/timelineDrag';
import { addDays, dayKey, diaryDay, parseDayKey } from '../../core/model/dates';
import type { Entry, Tracker } from '../../core/model/types';
import { useNow } from '../../platform/reminders';
import { useStore } from '../../state/store';
import { SleepPanel } from '../today/DayCards';
import { DayTimelineGrid, canResize, type DragView } from './DayTimelineGrid';
import { KINDS, QuickAddSheet, type QuickDraft } from './QuickAddSheet';
import { TimelineItemSheet, shortTitle } from './TimelineItemSheet';
import { useTimelineGestures, type GestureHandlers } from './useTimelineGestures';
import { readMemory, writeMemory } from './viewMemory';

/** D-034: Entwurf eines neuen Eintrags – nur Oberfläche, gespeichert wird erst mit dem Formular. */
type Draft = QuickDraft & { day: string; source: 'tap' | 'draw' | 'fab'; drawing?: boolean };
/** Was die laufende Geste gerade tut. */
type Session =
  | { kind: 'draw'; y0: number }
  | { kind: 'draft-move'; base: Draft; y0: number }
  | { kind: 'draft-end'; base: Draft }
  | { kind: 'move' | 'start' | 'end' | 'select'; id: string; entry: Entry; y0: number; res: DragResult | null };
const msOfPx = (px: number) => (px / HOUR_PX) * 3600e3;
/** Oberkante eines offenen kleinen Fensters unten (ohne die Einblend-Bewegung) */
const peekTop = () => {
  const sheet = document.querySelector<HTMLElement>('.sheet-layer.is-peek .sheet');
  return sheet ? window.innerHeight - sheet.offsetHeight : undefined;
};

/** Gemerkte Stelle beim Verlassen zum Bearbeiten (nur dieser Tab). */
const KEY = 'verlauf:tag';
const NONE: Entry[] = [];
const HIGHLIGHT_MS = 1500;

/**
 * D-032 Verlauf › Tag: der Tag wie in einem Kalender (Google Calendar) – 04:00 bis 04:00, oben bis
 * zum Einschlafen verlängert. Alles Eingetragene steht automatisch zu seiner Uhrzeit; eine freie
 * Stelle antippen trägt dort etwas ein (dieselben Eingaben wie auf „Heute“). ‹ › oder Wischen
 * wechseln den Tag; „Übersicht“ führt zurück an dieselbe Stelle im Verlauf.
 */
export function DayViewPage({ day: wanted, entryId }: { day?: string; entryId?: string }) {
  const { data, dispatch } = useStore();
  const now = useNow(60000);
  const today = diaryDay(now);
  const [day] = useState(() => (wanted && wanted <= diaryDay(new Date()) ? wanted : diaryDay(new Date())));
  const isToday = day === today;
  const prev = dayKey(addDays(parseDayKey(day), -1));
  const next = dayKey(addDays(parseDayKey(day), 1));

  // ein Durchgang über alle Einträge (Index je Tag), danach kostet ein Tag nur seine Einträge
  const trackers = useMemo(() => data.trackers.filter((t) => !t.archived), [data.trackers]);
  const byDay = useMemo(() => entriesByDay(data.entries), [data.entries]);
  const own = byDay.get(day) ?? NONE;
  const before = byDay.get(prev) ?? NONE;
  const hp = data.health?.[prev];
  const dp = data.days?.[prev];
  const h0 = data.health?.[day];
  const h1 = data.health?.[next];
  const d0 = data.days?.[day];
  const d1 = data.days?.[next];
  const w0 = data.weather?.[day];
  const profile = data.profile;
  const features = data.bodyFeatures;
  const minute = isToday ? Math.floor(now.getTime() / 60000) : 0;
  const tl = useMemo(
    () =>
      buildDayTimeline(
        {
          trackers,
          entries: before.length ? [...before, ...own] : own,
          // der Vortag für Einträge vom Abend davor (oberer Teil der Achse): ihr Befinden, ihre Aufwachzeit
          health: { [prev]: hp, [day]: h0, [next]: h1 },
          days: { [prev]: dp, [day]: d0, [next]: d1 },
          weather: { [day]: w0 },
          profile,
          bodyFeatures: features,
        },
        day,
        minute ? new Date(minute * 60000) : new Date(),
      ),
    [trackers, own, before, hp, dp, h0, h1, d0, d1, w0, profile, features, day, prev, next, minute],
  );
  const main = useMemo(() => mainTracker(trackers) ?? trackers[0], [trackers]);

  const [open, setOpen] = useState<TimelineItem | null>(null);
  const [more, setMore] = useState<TimelineOverflow | null>(null);
  /** Tagebuch-Tag der geöffneten Nacht (letzte Nacht = `day`, nächste Nacht = Folgetag) */
  const [sleep, setSleep] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragView | null>(null);
  const undo = useUndo();
  const [highlight, setHighlight] = useState<string | null>(entryId ?? null);
  useEffect(() => {
    if (!highlight) return;
    const t = window.setTimeout(() => setHighlight(null), entryId === highlight ? 2500 : HIGHLIGHT_MS);
    return () => window.clearTimeout(t);
  }, [highlight, entryId]);

  const gridRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  /**
   * TAG-6: Uhrzeit oben im sichtbaren Raster – als Abstand zum Tagesbeginn (04:00), damit der nächste Tag
   * dieselbe Stunde zeigt (wie Google Calendar), auch wenn seine Achse woanders beginnt.
   */
  const topRel = (): number | undefined => {
    const grid = gridRef.current;
    const head = headRef.current;
    if (!grid || !head) return undefined;
    const yPx = head.getBoundingClientRect().bottom + 8 - grid.getBoundingClientRect().top;
    if (yPx <= 0) return undefined;
    return tl.from + (yPx / HOUR_PX) * 3600e3 - diaryDayRange(day).start;
  };
  /** Tag wechseln: Adresse ersetzen (Zurück führt weiter zum Verlauf), keine Zukunft. ‹ › und Wischen behalten die Uhrzeit, „Heute“ geht zu jetzt. */
  const goDay = async (k: string, keepClock = true) => {
    if (k > today || k === day) return;
    const rel = keepClock ? topRel() : undefined;
    // KALENDER T2: ein Entwurf mit Eingaben geht nicht still verloren
    if (!(await mayDiscard())) return;
    writeMemory(KEY, rel !== undefined ? { day: k, rel } : { day: k });
    replacePath(dayViewPath(k));
  };
  const shift = (n: number) => void goDay(dayKey(addDays(parseDayKey(day), n)));

  // ---------------------------------------------------------------------------
  // D-034: Ziehen wie bei Google Calendar (Entwurf, Verschieben, Dauer)
  const lanesRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  /** KALENDER T2: im Fenster des Entwurfs schon etwas gewählt oder getippt (nicht nur die Art) */
  const draftDirty = useRef(false);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const dragRef = useRef(drag);
  const session = useRef<Session | null>(null);
  /** nach dem Anlegen bzw. Wählen der Art den Entwurf über dem Fenster zeigen */
  const revealDraft = useRef(false);
  /** Blase, Linie und schwebende Kopie – neu gezeichnet nur, wenn sich der eingerastete Wert ändert */
  const showDrag = (v: DragView | null) => {
    const o = dragRef.current;
    if (o === v || (o && v && o.id === v.id && o.start === v.start && o.end === v.end && o.edgeAt === v.edgeAt && o.label === v.label)) return;
    dragRef.current = v;
    setDrag(v);
  };
  const patchDraft = (start: number, end: number | undefined, sized = false, clamp?: Clamp) => {
    const d = draftRef.current;
    if (!d || (d.start === start && d.end === end && (!sized || d.sized))) return;
    const next = retimeDraft(d, { start, end, day: diaryDay(new Date(start)), ...(sized ? { sized: true } : {}) }, clamp);
    draftRef.current = next;
    setDraft(next);
  };
  /** Entwurf verwerfen (Fenster zu) */
  const dropDraft = () => {
    draftDirty.current = false;
    draftRef.current = null;
    setDraft(null);
  };
  /** KALENDER T2: offenen Entwurf aufgeben dürfen? Ohne Eingaben sofort, sonst nach Rückfrage. */
  const mayDiscard = async () => !draftRef.current || !draftDirty.current || (await askConfirm('Neuen Eintrag verwerfen?', { okLabel: 'Verwerfen' }));
  const realEnd = (e: Entry) => (e.activity ? activityEnd(e, new Date()).end.getTime() : undefined);
  /** Verschieben bzw. Dauer übernehmen – auf den AKTUELLEN Eintrag (inzwischen getippte Notizen bleiben), mit Rückgängig */
  const commit = (id: string, res: DragResult) => {
    const before = dataRef.current.entries.find((e) => e.id === id);
    if (!before) return;
    const next = undoFields(before, res.entry);
    dispatch({ type: 'entry/save', entry: next });
    setHighlight(id);
    const it = tlRef.current.items.find((x) => x.id === id);
    // #76 §2-4: nur zurück, solange der Eintrag noch so ist wie nach dieser Änderung (`next`)
    undo.show(changeText(before, next, it ? shortTitle(it) : 'Eintrag'), () => {
      const back = undoTimes(dataRef.current.entries.find((e) => e.id === id), next, before);
      if (typeof back === 'string') return back;
      dispatch({ type: 'entry/save', entry: back });
    });
  };
  /** Löschen im Fenster: „Eintrag gelöscht · Rückgängig“ bringt dieselbe ID zurück – #76 §2-4: nicht, wenn es sie inzwischen wieder gibt (Abgleich) */
  const undoDelete = (snapshot: Entry) =>
    undo.show('Eintrag gelöscht', () => {
      if (dataRef.current.entries.some((e) => e.id === snapshot.id)) return UNDO_CHANGED;
      dispatch({ type: 'entry/save', entry: snapshot });
    });
  const handlers: GestureHandlers = {
    classify: (el, _x, cy) => {
      if (!main || !el) return null;
      const d = draftRef.current;
      const handle = el.closest<HTMLElement>('[data-handle]');
      if (handle) {
        const which = handle.dataset.handle;
        if (which === 'draft-end') return d ? { type: 'draft', edge: 'end' } : null;
        const id = handle.dataset.entry;
        if (!id || d || (which !== 'start' && which !== 'end')) return null;
        return { type: 'item', id, edge: which, instant: true };
      }
      if (el.closest('.dv-draft')) return d && !d.drawing ? { type: 'draft' } : null;
      const card = el.closest<HTMLElement>('.dv-item[data-entry]');
      if (card) {
        // KALENDER T2: ein Entwurf ohne Eingaben weicht dem Eintrag (wie Google Calendar), mit Eingaben bleibt er
        if (d && draftDirty.current) return null;
        const id = card.dataset.entry!;
        const it = tlRef.current.items.find((x) => x.id === id);
        if (!it) return null;
        let edge: 'start' | 'end' | undefined;
        if (it.kind === 'activity' && it.long && it.end - it.start >= 30 * 60e3) {
          const r = card.getBoundingClientRect();
          if (cy - r.top <= EDGE_GRAB_PX && canResize(it, 'start')) edge = 'start';
          else if (r.bottom - cy <= EDGE_GRAB_PX && canResize(it, 'end')) edge = 'end';
        }
        return { type: 'item', id, ...(edge ? { edge } : {}), instant: selectedRef.current === id };
      }
      if (el.closest('button, a, .dv-more')) return null;
      // Fenster offen: Antippen versetzt den Entwurf, Gedrückthalten zeichnet keinen zweiten
      if (d) return null;
      return { type: 'empty' };
    },
    lift: (t, y, held) => {
      const now = new Date();
      const tlx = tlRef.current;
      if (t.type === 'empty') {
        if (!held) return false;
        setSelected(null);
        const s = draftFromDraw(tlx, y, y, now, isToday);
        session.current = { kind: 'draw', y0: y };
        const d: Draft = { day: diaryDay(new Date(s.start)), start: s.start, end: s.end, sized: true, source: 'draw', drawing: true };
        draftRef.current = d;
        setDraft(d);
        showDrag({ start: s.start, end: s.end, edgeAt: s.end, label: dragLabel(s.start, s.end) });
        return true;
      }
      if (t.type === 'draft') {
        const d = draftRef.current;
        if (!d) return false;
        if (t.edge === 'end') {
          if (d.end === undefined) return false;
          session.current = { kind: 'draft-end', base: d };
          showDrag({ start: d.start, end: d.end, edgeAt: d.end, label: dragLabel(d.start, d.end) });
        } else {
          session.current = { kind: 'draft-move', base: d, y0: y };
          showDrag({ start: d.start, end: d.end, edgeAt: d.start, label: dragLabel(d.start, d.end) });
        }
        return true;
      }
      const entry = dataRef.current.entries.find((e) => e.id === t.id);
      const it = tlx.items.find((x) => x.id === t.id);
      if (!entry || !it) return false;
      // ein Eintrag hebt ab: der Entwurf (ohne Eingaben, siehe classify) geht
      if (draftRef.current) dropDraft();
      const kind = t.edge ?? (it.fromBefore ? 'select' : 'move');
      session.current = { kind, id: t.id, entry, y0: y, res: null };
      const start = new Date(entry.timestamp).getTime();
      const end = realEnd(entry);
      showDrag({ id: t.id, start, end, edgeAt: kind === 'end' && end !== undefined ? end : start, label: dragLabel(start, end) });
      return true;
    },
    move: (y) => {
      const s = session.current;
      if (!s) return;
      const now = new Date();
      const tlx = tlRef.current;
      if (s.kind === 'draw') {
        const r = draftFromDraw(tlx, s.y0, y, now, isToday);
        patchDraft(r.start, r.end, true);
        showDrag({ start: r.start, end: r.end, edgeAt: y < s.y0 ? r.start : r.end, label: dragLabel(r.start, r.end) });
        return;
      }
      if (s.kind === 'draft-end') {
        const r = draftResize(s.base, yToTime(tlx, y), tlx, now, isToday);
        patchDraft(s.base.start, r.end, true);
        showDrag({ start: s.base.start, end: r.end, edgeAt: r.end, label: dragLabel(s.base.start, r.end, r.clamp) });
        return;
      }
      if (s.kind === 'draft-move') {
        const r = draftMove(s.base, msOfPx(y - s.y0), tlx, now, isToday);
        patchDraft(r.start, r.end, false, r.clamp);
        showDrag({ start: r.start, end: r.end, edgeAt: r.start, label: dragLabel(r.start, r.end, r.clamp) });
        return;
      }
      if (s.kind === 'select') return;
      const res = s.kind === 'move' ? moveEntry(s.entry, msOfPx(y - s.y0), now) : resizeActivity(s.entry, s.kind, yToTime(tlx, y), now);
      s.res = res;
      const start = res?.start ?? new Date(s.entry.timestamp).getTime();
      const end = res ? res.end : realEnd(s.entry);
      showDrag({ id: s.id, start, end, edgeAt: s.kind === 'end' && end !== undefined ? end : start, label: dragLabel(start, end, res?.clamp) });
    },
    drop: (moved) => {
      const s = session.current;
      session.current = null;
      showDrag(null);
      if (!s) return;
      if (s.kind === 'draw') {
        if (!moved) {
          // nur gedrückt gehalten: wie Antippen
          const t = draftFromTap(tlRef.current, s.y0, new Date(), isToday);
          setDraft({ day: diaryDay(new Date(t.start)), start: t.start, end: t.end, ...(t.atNow ? { atNow: true } : {}), source: 'tap' });
        } else {
          // gezeichnet: Aktivität ist schon gewählt (nur sie hat eine Dauer)
          const d = draftRef.current;
          if (d) setDraft({ ...d, drawing: false, kind: 'activity' });
        }
        revealDraft.current = true;
        return;
      }
      if (s.kind === 'draft-end' || s.kind === 'draft-move') return;
      setSelected(s.id);
      if (moved && s.res && s.kind !== 'select') commit(s.id, s.res);
    },
    cancel: () => {
      const s = session.current;
      session.current = null;
      showDrag(null);
      if (s?.kind === 'draw') setDraft(null);
      else if (s?.kind === 'draft-end' || s?.kind === 'draft-move') setDraft(s.base);
    },
    area: () => {
      const a = visibleArea();
      const top = Math.max(a.top, headRef.current?.getBoundingClientRect().bottom ?? 0);
      return { top, bottom: Math.min(a.bottom, peekTop() ?? Infinity) };
    },
  };
  const gestures = useTimelineGestures(lanesRef, handlers);
  // KALENDER T2: mit Eingaben im Entwurf wechselt Wischen den Tag nicht (ohne Eingaben geht der Entwurf mit)
  const swipe = useDaySwipe(shift, () => gestures.claimed() || !!selectedRef.current || (!!draftRef.current && draftDirty.current));

  // Beim Öffnen einmal an die passende Stelle (sofort, ohne Flug): gemerkte Stelle, angetippter Eintrag,
  // beim Blättern dieselbe Uhrzeit wie am Tag davor (TAG-6), heute jetzt − 2 Std, sonst Aufwachen bzw.
  // erster Eintrag des wachen Tages − 30 Min (TAG-1, nicht die Nacht davor), sonst 07:00.
  const tlRef = useRef(tl);
  tlRef.current = tl;
  useEffect(() => {
    // per „Zurück“ hierher: der Router stellt die alte Stelle wieder her (AUSKLAPPEN-1)
    if (cameBack()) return;
    const saved = readMemory<{ day: string; rel?: number }>(KEY, (m) => m.day === day);
    const target = (): number | null => {
      const grid = gridRef.current;
      if (!grid) return null;
      if (saved?.scrollY !== undefined) return saved.scrollY;
      const t = tlRef.current;
      const top = grid.getBoundingClientRect().top + window.scrollY;
      const offset = (headRef.current?.getBoundingClientRect().height ?? 0) + (document.querySelector('.backbar')?.getBoundingClientRect().height ?? 0) + 8;
      if (entryId) {
        const it = t.items.find((x) => x.id === entryId) ?? t.overflow.find((o) => o.items.some((x) => x.id === entryId));
        if (it) return Math.max(0, top + it.top + it.height / 2 - (window.innerHeight + offset) / 2);
      }
      const at =
        typeof saved?.rel === 'number'
          ? diaryDayRange(day).start + saved.rel
          : t.nowAt !== undefined
            ? t.nowAt - 2 * 3600e3
            : t.dayAt !== undefined
              ? t.dayAt - 30 * 60e3
              : clockOnDiaryDay(day, '07:00').getTime();
      return Math.max(0, top + Math.max(0, timelineY(t, at)) - offset);
    };
    let stop = false;
    const quit = () => {
      stop = true;
    };
    const until = Date.now() + 1500;
    let timer = 0;
    const tick = () => {
      const y = target();
      if (stop || y === null) return;
      window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
      if (Math.abs(window.scrollY - y) > 2 && Date.now() < until) timer = window.setTimeout(tick, 50);
      else if (saved?.scrollY !== undefined || saved?.rel !== undefined) writeMemory(KEY, { day });
    };
    timer = window.setTimeout(tick, 0);
    window.addEventListener('touchstart', quit, { passive: true });
    window.addEventListener('wheel', quit, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('touchstart', quit);
      window.removeEventListener('wheel', quit);
    };
    // nur beim Öffnen des Tages
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Seite zum Bearbeiten verlassen – „Zurück“ führt an dieselbe Stelle dieses Tages. */
  const leave = (path: string) => {
    writeMemory(KEY, { day, scrollY: window.scrollY });
    navigate(path);
  };
  const edit = (t: Tracker, e: Entry) => leave(`/t/${t.id}/entry/${e.id}`);
  const nowClock = () => {
    const d = new Date();
    d.setMinutes(Math.floor(d.getMinutes() / 5) * 5, 0, 0);
    return clockText(d);
  };
  /** TAG-3: ＋ an einem vergangenen Tag – die Uhrzeit in der Mitte des sichtbaren Rasters (nicht immer 12:00); heute „jetzt“. D-034: als Entwurf (Zeitpunkt). */
  const openAdd = () => {
    setSelected(null);
    const lanes = lanesRef.current;
    if (!isToday && lanes) {
      const area = visibleArea();
      const s = slotAt(tl, (area.top + area.bottom) / 2 - lanes.getBoundingClientRect().top);
      setDraft({ day: s.day, start: s.at, source: 'fab' });
    } else {
      const start = isToday ? clockOnDiaryDay(day, nowClock()).getTime() : clockOnDiaryDay(day, '12:00').getTime();
      setDraft({ day, start, ...(isToday ? { atNow: true } : {}), source: 'fab' });
    }
    revealDraft.current = true;
  };
  /**
   * D-034: freie Stelle antippen legt einen Entwurf an (auf 15 Min, 1 Std lang, heute höchstens bis jetzt;
   * TAG-4: in der Zukunft „jetzt“). Ist schon ein Entwurf offen, wandert er hierher (Länge und Angefangenes
   * bleiben). Ist ein Eintrag ausgewählt, hebt das Antippen nur die Auswahl auf.
   */
  const onSlot = (s: { clock: string; day: string; top: number; y: number }) => {
    if (!main) return;
    if (selectedRef.current) {
      setSelected(null);
      return;
    }
    const now = new Date();
    const d = draftRef.current;
    if (d) {
      const r = draftMove(d, snap(yToTime(tl, s.y), 'floor') - d.start, tl, now, isToday);
      setDraft(retimeDraft(d, { start: r.start, end: r.end, day: diaryDay(new Date(r.start)) }, r.clamp));
      revealDraft.current = true;
      return;
    }
    const t = draftFromTap(tl, s.y, now, isToday);
    setDraft({ day: diaryDay(new Date(t.start)), start: t.start, end: t.end, ...(t.atNow ? { atNow: true } : {}), source: 'tap' });
    revealDraft.current = true;
  };
  /**
   * KALENDER T2: Karte antippen öffnet den Eintrag, auch bei offenem Entwurf (wie Google Calendar): ohne
   * Eingaben geht der Entwurf sofort, mit Eingaben erst nach Rückfrage. Ebenso „+N“ und die Nacht.
   */
  const onOpen = async (it: TimelineItem) => {
    if (draftRef.current) {
      if (!(await mayDiscard())) return;
      dropDraft();
    }
    setSelected(null);
    setOpen(it);
  };
  const onOverflow = async (o: TimelineOverflow) => {
    if (draftRef.current) {
      if (!(await mayDiscard())) return;
      dropDraft();
    }
    setMore(o);
  };
  const onSleep = async (d: string) => {
    if (draftRef.current) {
      if (!(await mayDiscard())) return;
      dropDraft();
    }
    setSleep(d);
  };
  // D-034: der Entwurf bleibt über dem kleinen Fenster sichtbar (einmal rollen, nicht bei jedem Ziehen)
  useEffect(() => {
    if (!draft || !revealDraft.current || draft.drawing) return;
    revealDraft.current = false;
    const raf = window.requestAnimationFrame(() => {
      const lanes = lanesRef.current;
      const d = draftRef.current;
      if (!lanes || !d) return;
      const area = handlers.area();
      const y0 = lanes.getBoundingClientRect().top;
      const top = y0 + timelineY(tl, d.start);
      // KALENDER T1: mit Länge zählt das ENDE samt Griff (halbe Tippfläche darunter) – dort zieht man weiter
      const sized = d.end !== undefined && (!d.kind || d.kind === 'activity');
      const bottom = sized ? y0 + timelineY(tl, d.end!) + HANDLE_HIT / 2 : top + 44;
      const pad = 8;
      if (top >= area.top + pad && bottom <= area.bottom - pad) return;
      // passt alles hinein: so wenig wie möglich rollen; sonst das Ende samt Griff unten über dem Fenster
      const fits = bottom - top <= area.bottom - area.top - 2 * pad;
      const dy = fits && top < area.top + pad ? top - (area.top + pad) : bottom - (area.bottom - pad);
      window.scrollTo({ top: Math.max(0, window.scrollY + dy), behavior: scrollBehavior() });
    });
    return () => window.cancelAnimationFrame(raf);
    // nur nach einem neuen Entwurf bzw. einer gewählten Art
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);
  // Auswahl endet beim Tag-Wechsel bzw. wenn der Eintrag verschwindet
  useEffect(() => {
    if (selected && !tl.items.some((x) => x.id === selected)) setSelected(null);
  }, [tl, selected]);
  // gezogen wird nur ohne Rubber-Band (iOS) – die Klasse setzt der Gesten-Haken
  useEffect(() => () => document.documentElement.classList.remove('dv-dragging'), []);

  /** #76 §2-2: der gerade angelegte Eintrag, wie er direkt nach dem Speichern im Speicher steht */
  const added = useRef<{ id: string; saved?: Entry } | null>(null);
  // IDs, die es schon gab, als der Entwurf aufging: „Beenden“ einer laufenden Aktivität im Formular meldet einen
  // vorhandenen Eintrag zurück – dafür kein „Eingetragen · Rückgängig“, das sonst einen alten Eintrag löschen könnte
  const idsAtDraft = useRef<Set<string> | null>(null);
  const draftOpen = !!draft;
  useEffect(() => {
    idsAtDraft.current = draftOpen ? new Set(dataRef.current.entries.map((x) => x.id)) : null;
  }, [draftOpen]);
  useEffect(() => {
    const a = added.current;
    if (a && !a.saved) a.saved = data.entries.find((e) => e.id === a.id);
  }, [data.entries]);

  /** TAG-3: nach dem Speichern den neuen Eintrag ins Bild holen, falls er außerhalb liegt (der Puls soll zu sehen sein). */
  const showNew = useRef<string | null>(null);
  useEffect(() => {
    const id = showNew.current;
    if (!id) return;
    const it = tl.items.find((x) => x.id === id) ?? tl.overflow.find((o) => o.items.some((x) => x.id === id));
    const lanes = gridRef.current?.querySelector('.dv-lanes');
    if (!it || !lanes) return;
    showNew.current = null;
    const raf = window.requestAnimationFrame(() => {
      const area = visibleArea();
      const top = lanes.getBoundingClientRect().top + it.top;
      const h = Math.min(it.height, area.bottom - area.top - 16);
      if (top >= area.top + 4 && top + h <= area.bottom - 4) return;
      window.scrollTo({ top: Math.max(0, window.scrollY + top + h / 2 - (area.top + area.bottom) / 2), behavior: scrollBehavior() });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [tl]);

  // R5-16 §9: leerer Tag – der Hinweis liegt nie auf der Jetzt-Linie (heute knapp darüber, sonst beim Tagesbeginn)
  const emptyAt = !tl.empty ? undefined : tl.nowAt !== undefined ? Math.max(8, timelineY(tl, tl.nowAt) - 128) : timelineY(tl, tl.dayAt ?? clockOnDiaryDay(day, '08:00').getTime());
  const title = isToday ? 'Heute' : day === dayKey(addDays(parseDayKey(today), -1)) ? 'Gestern' : parseDayKey(day).toLocaleDateString('de-DE', { weekday: 'long' });

  return (
    <div className={`page dv-page ${draft ? 'has-peek' : ''}`}>
      <div className="seg dv-mode" role="tablist" aria-label="Verlauf-Ansicht">
        <button type="button" role="tab" aria-selected={false} onClick={() => goBack('/data')}>
          Übersicht
        </button>
        <button type="button" role="tab" aria-selected className="active">
          Tag
        </button>
      </div>
      <header className="dv-head" ref={headRef} {...swipe}>
        <div className="day-nav dv-nav">
          <button type="button" className="dn-btn" aria-label="Tag davor" onClick={() => shift(-1)}>
            ‹
          </button>
          <h1>
            {title}
            <small>{parseDayKey(day).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</small>
          </h1>
          {!isToday && (
            <button type="button" className="dv-today" onClick={() => goDay(today, false)}>
              Heute
            </button>
          )}
          <button type="button" className="dn-btn" aria-label="Tag danach" disabled={isToday} onClick={() => shift(1)}>
            ›
          </button>
        </div>
        {tl.allDay.length > 0 && (
          <div className="dv-allday" role="list" aria-label="Den ganzen Tag">
            {tl.allDay.map((c) =>
              c.action ? (
                <button
                  key={c.key}
                  type="button"
                  role="listitem"
                  className={`dv-chip ${c.key} tap`}
                  onClick={async () => {
                    if (c.action === 'sleep') return onSleep(day);
                    if (await mayDiscard()) leave(day === today ? '/' : `/?d=${day}`);
                  }}
                >
                  {c.key !== 'sleep' && <Doodle name={c.icon} size={16} />}
                  {c.text}
                  <span aria-hidden> ›</span>
                </button>
              ) : (
                <span key={c.key} role="listitem" className={`dv-chip ${c.key}`}>
                  <Doodle name={c.icon} size={16} />
                  {c.text}
                </span>
              ),
            )}
          </div>
        )}
      </header>

      {/* T4: auch auf dem Raster selbst wischen wechselt den Tag (nur deutlich waagerecht, Scrollen bleibt) */}
      <div ref={gridRef} className="dv-swipe" {...swipe}>
        <DayTimelineGrid
          tl={tl}
          highlight={highlight}
          draft={
            draft
              ? {
                  start: draft.start,
                  // eine Art ohne Dauer: der Entwurf schrumpft auf den Beginn (die gezogene Länge bleibt gemerkt)
                  end: draft.kind && draft.kind !== 'activity' ? undefined : draft.end,
                  color: KINDS.find((k) => k.key === draft.kind)?.color,
                  handle: !draft.atNow && (!draft.kind || draft.kind === 'activity'),
                }
              : null
          }
          drag={drag}
          selected={selected}
          emptyAt={emptyAt}
          lanesRef={lanesRef}
          onOpen={onOpen}
          onOverflow={onOverflow}
          onSlot={onSlot}
          onSleep={onSleep}
        />
      </div>

      {main && (
        <button type="button" className="dv-fab" aria-label="Eintragen" onClick={openAdd}>
          ＋
        </button>
      )}

      {open && <TimelineItemSheet item={open} onClose={() => setOpen(null)} onEdit={edit} onDeleted={undoDelete} />}
      {more && (
        <Sheet title={`Um ${clockText(more.start)} · ${more.items.length} weitere`} icon="calendar" onClose={() => setMore(null)}>
          <ul className="dv-more-list">
            {more.items.map((it) => (
              <li key={it.id}>
                <button
                  type="button"
                  className="dv-more-row"
                  style={{ '--cat': it.color } as React.CSSProperties}
                  onClick={() => {
                    setMore(null);
                    setOpen(it);
                  }}
                >
                  <b>{clockText(it.at)}</b>
                  <Doodle name={it.mood ? `face${it.mood}` : it.icon} size={18} />
                  <span>{it.headline}</span>
                  <span aria-hidden>›</span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
      {sleep && (
        <Sheet title={sleep === day ? 'Schlaf (letzte Nacht)' : 'Schlaf (nächste Nacht)'} icon="moon" color="#8C9BE0" onClose={() => setSleep(null)}>
          {/* D-039: Handy/Wecker gehören zur Nacht vor `sleep` – „jetzt“ nur, wenn dieser Abend heute ist */}
          <LastNightProvider day={sleep}>
            <SleepPanel tracker={main} day={sleep} />
          </LastNightProvider>
        </Sheet>
      )}
      {draft && main && !draft.drawing && (
        <QuickAddSheet
          tracker={main}
          day={draft.day}
          pageDay={day}
          draft={draft}
          notAfterNow={isToday}
          tappedLater={draft.source === 'tap' && !!draft.atNow}
          onClose={dropDraft}
          onSaved={(e) => {
            dropDraft();
            showNew.current = e.id;
            setHighlight(e.id);
            if (idsAtDraft.current?.has(e.id) ?? true) return;
            // #76 §2-2: „Eingetragen · 18:30 · Rückgängig“ – entfernt denselben Eintrag, solange er unverändert ist
            // so, wie ihn der Speicher abgelegt hat (mit `updatedAt`) – steht er schon im letzten Stand, gleich merken, sonst beim nächsten
            added.current = { id: e.id, saved: dataRef.current.entries.find((x) => x.id === e.id) };
            undo.show(`Eingetragen · ${clockText(new Date(e.timestamp).getTime())}`, () => {
              const blocked = undoAddBlocked(dataRef.current.entries.find((x) => x.id === e.id), added.current?.id === e.id ? added.current.saved : undefined);
              if (blocked) return blocked;
              dispatch({ type: 'entry/delete', id: e.id });
            });
          }}
          onInput={() => {
            draftDirty.current = true;
          }}
          onKind={(kind) => {
            // ein anderes Formular: das Angefangene ist weg
            draftDirty.current = false;
            revealDraft.current = true;
            setDraft((d) => (d ? { ...d, kind } : d));
          }}
          onDraft={({ start, end }) =>
            setDraft((d) => {
              if (!d) return d;
              const len = d.end !== undefined ? d.end - d.start : undefined;
              const nextEnd = end === null ? undefined : end !== undefined ? end : len !== undefined ? start + len : undefined;
              // KALENDER C2: neue Uhrzeit → nicht mehr „jetzt“ (sonst nähme die Aktivität die aktuelle Zeit)
              return retimeDraft(d, { start, end: nextEnd, day: diaryDay(new Date(start)) });
            })
          }
        />
      )}
      <UndoBar undo={undo} />
    </div>
  );
}
