import { memo, type CSSProperties, type MouseEvent, type RefObject } from 'react';
import { Doodle } from '../../components/Doodle';
import { severityColor } from '../../components/fieldInputs';
import { durationText } from '../../core/diary/activities';
import { FREE_PX, HOUR_PX, POINT_PX, STRIP_PX, clockText, slotAt, timelineY, type DayTimeline, type PlacedItem, type TimelineItem, type TimelineOverflow } from '../../core/diary/dayTimeline';

/** D-034: was gerade gezogen wird – Blase mit Uhrzeit, Linie im Raster, Eintrag als schwebende Kopie. */
export interface DragView {
  /** gezogener Eintrag (das Original bleibt blass stehen); fehlt beim Entwurf */
  id?: string;
  start: number;
  end?: number;
  /** Uhrzeit der gezogenen Kante (Linie, fette Stunde links) */
  edgeAt: number;
  label: string;
}

/** D-034: Entwurf eines neuen Eintrags (nur Oberfläche). */
export interface DraftView {
  start: number;
  end?: number;
  /** Farbe der gewählten Art */
  color?: string;
  /** Punkt unten zum Ziehen der Länge */
  handle: boolean;
}

/** Darf die Dauer am Beginn bzw. Ende gezogen werden? (nur Aktivitäten mit Dauer, nicht über die Achse hinaus) */
export const canResize = (it: TimelineItem, edge: 'start' | 'end') => it.kind === 'activity' && it.long && (edge === 'start' ? !it.fromBefore : !it.continues);

/**
 * Breite und Lage einer Karte (wie bei Google Calendar): rechts bleibt immer ein freier Rand zum
 * Antippen (FREE_PX); Karten neben langen Blöcken lassen deren Streifen links frei (STRIP_PX);
 * ein langer Block mit Karten darüber beginnt als Streifen und reicht als Hintergrund bis zum Rand.
 */
const laneStyle = (x: { top: number; height: number; lane: number; lanes: number; inset?: number; strip?: boolean }, color?: string): CSSProperties => {
  const inset = (x.inset ?? 0) * STRIP_PX;
  const room = `(100% - ${FREE_PX + inset}px)`;
  const pos = x.strip
    ? { left: x.lane * STRIP_PX, width: `calc(100% - ${FREE_PX + x.lane * STRIP_PX}px)` }
    : { left: `calc(${inset}px + ${x.lane} * ${room} / ${x.lanes})`, width: `calc(${room} / ${x.lanes} - 3px)` };
  return { top: x.top, height: x.height, ...pos, ...(color ? { '--cat': color } : {}) } as CSSProperties;
};

/** Unterzeile einer Karte: Notiz zur Beschwerde zuerst, dann Beschwerden, Angaben, eigene Worte. */
function subLines(it: TimelineItem): string[] {
  const out: string[] = [];
  // TAG-8: bei mehreren Beschwerden steht vor jeder Notiz, wozu sie gehört
  const many = it.complaints.length > 1;
  const notes = it.complaints.filter((c) => c.note).map((c) => (many ? `${c.label}: „${c.note}“` : `„${c.note}“`));
  if (it.kind !== 'complaint' && it.kind !== 'body' && it.complaints.length) out.push(it.complaints.map((c) => `${c.label} ${c.word}`).join(', '));
  out.push(...notes);
  if (it.facts.length) out.push(it.facts.join(' · '));
  if (it.note) out.push(`„${it.note}“`);
  return out;
}

/**
 * Schmale Karte (TAG-9): Beschwerde nur mit Namen (die Stärke zeigt der Punkt, mehrere als „+N“), Essen und
 * Medizin nur das Was (das Symbol sagt die Art). Alles Weitere steht im Fenster und in der Beschriftung zum Vorlesen.
 */
const narrowTitle = (it: TimelineItem) => it.short ?? it.headline;

/** Griffe oben und unten an einem ausgewählten Block (sichtbar 12 px, Tippfläche 44 px). */
function Handles({ it }: { it: PlacedItem }) {
  return (
    <>
      {canResize(it, 'start') && (
        <span className="dv-handle top" data-handle="start" data-entry={it.id} aria-hidden>
          <i />
        </span>
      )}
      {canResize(it, 'end') && (
        <span className="dv-handle bottom" data-handle="end" data-entry={it.id} aria-hidden>
          <i />
        </span>
      )}
    </>
  );
}

const Card = memo(function Card({ it, highlight, selected, lifted, onOpen }: { it: PlacedItem; highlight: boolean; selected: boolean; lifted: boolean; onOpen: (it: TimelineItem) => void }) {
  const lines = subLines(it);
  // TAG-2: kurzer Block (unter ~1 Std hoch) – Titel in einer Zeile, ohne Unterzeile (sonst ragt Text heraus)
  const low = it.long && it.height < HOUR_PX;
  // schmal: zwei Karten nebeneinander oder neben einem Streifen – Titel auf zwei Zeilen, ohne Uhrzeit (steht links);
  // R-3: auch ein kurzer Block, der sich die Zeile teilt (25 Min Fitness neben „Morgen“ – sonst „Fitne…“)
  const narrow = (!it.long || low) && (it.lanes > 1 || !!it.inset);
  // TAG-9: schmale Beschwerde-Karte ohne Gesicht – der farbige Punkt zeigt die Stärke, der Name bekommt den Platz
  const icon = !(narrow && it.strength !== undefined);
  const cls = `dv-item k-${it.kind} ${it.long ? 'long' : ''} ${low ? 'low' : ''} ${it.strip ? 'strip' : ''} ${narrow ? 'narrow' : ''} ${it.ongoing ? 'ongoing' : ''} ${highlight ? 'hl' : ''} ${selected ? 'sel' : ''} ${lifted ? 'lifted' : ''}`;
  if (it.strip) {
    // T2: Block mit Karten darüber – Hintergrund über die ganze Breite, antippbar nur der Streifen links
    const [name, ...rest] = it.headline.split(' · ');
    return (
      <div role="listitem" className={cls} style={laneStyle(it, it.color)} data-entry={it.id}>
        <i className="dv-strip-bg" aria-hidden />
        <button type="button" className="dv-card dv-strip" aria-label={it.aria} onClick={() => onOpen(it)}>
          <Doodle name={it.icon} size={18} />
          <span className="dv-vtext">
            <b>{name}</b>
            {rest[0] ? ` · ${rest[0]}` : ''}
          </span>
          {it.ongoing && <small className="dv-strip-run">läuft</small>}
        </button>
        {selected && <Handles it={it} />}
      </div>
    );
  }
  if (narrow) {
    // R-3: Name ganz (zwei Zeilen, richtig getrennt), „+N“ und Punkt rechts daneben; darunter eine Notiz – passt
    // der Name nicht in eine Zeile, hat er Vorrang (die Notiz steht im Fenster).
    // R2-1: nie unter der falschen Beschwerde (D-031): ohne Vorsatz nur die Notiz der Beschwerde im Titel;
    // auf anderen Karten (Mittag, Abend …) mit dem Namen der Beschwerde davor
    const many = (it.kind === 'complaint' || it.kind === 'body') && it.complaints.length > 1;
    const noted = it.complaints.find((c) => c.note);
    const note = it.kind === 'complaint' || it.kind === 'body' ? it.complaints[0]?.note : noted && `${noted.label}: „${noted.note}“`;
    return (
      <div role="listitem" className={cls} style={laneStyle(it, it.color)} data-entry={it.id}>
        <button type="button" className="dv-card" aria-label={it.aria} onClick={() => onOpen(it)}>
          {it.fromBefore && <small className="dv-flag">↑ seit gestern</small>}
          <span className="dv-card-top">
            {icon && <Doodle name={it.mood ? `face${it.mood}` : it.icon} size={16} />}
            <span className="dv-ntext">
              <span className="dv-title">{many ? it.complaints[0].label : narrowTitle(it)}</span>
              {note && !low && <span className="dv-nnote">{it.kind === 'complaint' || it.kind === 'body' ? `„${note}“` : note}</span>}
            </span>
            {(it.strength !== undefined || many) && (
              <span className="dv-side" aria-hidden>
                {it.strength !== undefined && <i className="dv-dot" style={{ background: severityColor(it.strength) }} />}
                {many && <small className="dv-plus">{`+${it.complaints.length - 1}`}</small>}
              </span>
            )}
          </span>
          {(it.ongoing || it.continues) && !low && <small className="dv-flag end">{it.ongoing ? 'läuft noch' : '↓ geht weiter'}</small>}
        </button>
        {selected && <Handles it={it} />}
      </div>
    );
  }
  return (
    <div role="listitem" className={cls} style={laneStyle(it, it.color)} data-entry={it.id}>
      <button type="button" className="dv-card" aria-label={it.aria} onClick={() => onOpen(it)}>
        {it.fromBefore && <small className="dv-flag">↑ seit gestern</small>}
        <span className="dv-card-top">
          <b className="dv-time">{clockText(it.at)}</b>
          {icon && <Doodle name={it.mood ? `face${it.mood}` : it.icon} size={16} />}
          <span className="dv-title">{it.headline}</span>
          {it.strength !== undefined && <i className="dv-dot" style={{ background: severityColor(it.strength) }} aria-hidden />}
        </span>
        {lines.length > 0 && !low && <span className={`dv-sub ${it.complaints.some((c) => c.note) ? 'has-note' : ''}`}>{lines.join(' · ')}</span>}
        {(it.ongoing || it.continues) && !low && <small className="dv-flag end">{it.ongoing ? 'läuft noch' : '↓ geht weiter'}</small>}
      </button>
      {selected && <Handles it={it} />}
    </div>
  );
});

/** Neuer Eintrag 15:30 – 16:30 (Text des Entwurfs) */
const draftText = (d: DraftView) => (d.end !== undefined ? `${clockText(d.start)} – ${clockText(d.end)}` : clockText(d.start));

/**
 * Das Raster der 24-Stunden-Ansicht: Stunden links, Bänder (Schlaf, liegen geblieben) hinten,
 * Karten in Spalten davor. Eine freie Stelle antippen = dort etwas eintragen.
 */
export function DayTimelineGrid({
  tl,
  highlight,
  draft,
  drag,
  selected,
  emptyAt,
  lanesRef,
  onOpen,
  onOverflow,
  onSlot,
  onSleep,
}: {
  tl: DayTimeline;
  highlight?: string | null;
  /** D-034: Entwurf eines neuen Eintrags (ersetzt den früheren Platzhalter) */
  draft?: DraftView | null;
  /** D-034: was gerade gezogen wird */
  drag?: DragView | null;
  /** D-034: ausgewählter Eintrag (Griffe sichtbar) */
  selected?: string | null;
  /** leerer Tag: so weit oben steht der Hinweis (Pixel) */
  emptyAt?: number;
  lanesRef?: RefObject<HTMLDivElement | null>;
  onOpen: (it: TimelineItem) => void;
  onOverflow: (o: TimelineOverflow) => void;
  /** Pixel ab dem oberen Rand des Rasters (die Seite rechnet Uhrzeit und Entwurf daraus) */
  onSlot: (slot: { clock: string; day: string; top: number; y: number }) => void;
  /** Tagebuch-Tag der angetippten Nacht (letzte oder nächste Nacht) */
  onSleep: (day: string) => void;
}) {
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    // nur freie Stellen (Hintergrund, Linien, Bänder) – Karten haben eigene Knöpfe; der Entwurf selbst nicht
    if ((e.target as Element).closest('button, a, .dv-draft, .dv-handle')) return;
    const box = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - box.top;
    const s = slotAt(tl, y);
    onSlot({ clock: s.clock, day: s.day, top: timelineY(tl, s.at), y });
  };
  const half = tl.hours.slice(0, -1).map((h) => h.top + HOUR_PX / 2);
  const dragged = drag?.id ? tl.items.find((x) => x.id === drag.id) : undefined;
  const y = (t: number) => timelineY(tl, t);
  const boldHour = drag ? tl.hours.findIndex((h, i) => drag.edgeAt >= h.at && (i === tl.hours.length - 1 || drag.edgeAt < tl.hours[i + 1].at)) : -1;
  return (
    <div className="dv-grid" style={{ height: tl.height + POINT_PX }}>
      <div className="dv-gutter" aria-hidden>
        {tl.hours.map((h, i) => (
          <span key={`${h.at}-${i}`} className={`dv-hour-label ${i === boldHour ? 'on' : ''}`} style={{ top: h.top }}>
            {h.label}
          </span>
        ))}
      </div>
      <div ref={lanesRef} className={`dv-lanes ${drag ? 'dragging' : ''}`} onClick={tap} role="list" aria-label="Der Tag nach Uhrzeit – freie Stelle antippen zum Eintragen, gedrückt halten und ziehen zum Verschieben">
        {tl.hours.map((h, i) => (
          <i key={`l-${h.at}-${i}`} className={`dv-line ${h.label === '04:00' ? 'day-start' : ''}`} style={{ top: h.top }} aria-hidden />
        ))}
        {half.map((top) => (
          <i key={`h-${top}`} className="dv-line half" style={{ top }} aria-hidden />
        ))}
        {tl.bands.map((b) => (
          <div key={b.key} className={`dv-band ${b.key} ${b.approx ? 'approx' : ''} ${b.labelAt === 'bottom' ? 'label-bottom' : ''}`} style={{ top: b.top, height: b.height }} aria-hidden={b.key === 'lieIn' ? true : undefined}>
            {b.key === 'lieIn' ? (
              <small className="dv-band-label">{b.label}</small>
            ) : (
              <button type="button" className="dv-band-label" onClick={() => onSleep(b.day ?? tl.day)} aria-label={`${b.label} – Schlaf ansehen`}>
                ☾ {b.label}
                {b.fromBefore ? ' · ↑' : ''}
                {b.continues ? ' · ↓ geht weiter' : ''}
              </button>
            )}
          </div>
        ))}
        {tl.marks.map((m) => (
          <div key={m.key} className={`dv-mark ${m.key}`} style={{ top: m.top }} aria-hidden>
            {/* TAG-7: liegt eine Karte darauf (Morgen sagt „Aufgestanden um …“), nur die gepunktete Linie */}
            {!m.quiet && <small>{m.label}</small>}
          </div>
        ))}
        {tl.items.map((it) => (
          <Card key={it.id} it={it} highlight={highlight === it.id} selected={selected === it.id} lifted={drag?.id === it.id} onOpen={onOpen} />
        ))}
        {tl.overflow.map((o) => (
          // „+N“ im freien Rand rechts – die Karten behalten ihre Breite
          <div key={o.key} role="listitem" className="dv-item dv-more" style={{ top: o.top, height: POINT_PX, right: 0, width: FREE_PX }}>
            <button type="button" className="dv-card" aria-label={`${o.items.length} weitere Einträge um ${clockText(o.start)}`} onClick={() => onOverflow(o)}>
              +{o.items.length}
            </button>
          </div>
        ))}
        {tl.nowAt !== undefined && (
          <div className="dv-now" style={{ top: timelineY(tl, tl.nowAt) }} aria-label={`Jetzt ${clockText(tl.nowAt)}`} role="presentation">
            <i />
          </div>
        )}
        {draft && (
          <div
            className={`dv-draft ${draft.end === undefined ? 'point' : ''} ${draft.color ? 'kind' : ''}`}
            style={{ top: y(draft.start), height: draft.end !== undefined ? Math.max(POINT_PX / 2, y(draft.end) - y(draft.start)) : POINT_PX, ...(draft.color ? { '--cat': draft.color } : {}) } as CSSProperties}
            aria-hidden
          >
            <span className="dv-draft-label">
              Neu · {draftText(draft)}
            </span>
            {draft.handle && draft.end !== undefined && (
              <span className="dv-handle bottom" data-handle="draft-end">
                <i />
              </span>
            )}
          </div>
        )}
        <span className="sr-only" aria-live="polite">
          {draft ? `Neuer Eintrag ${draft.end !== undefined ? `${clockText(draft.start)} bis ${clockText(draft.end)}` : clockText(draft.start)}` : ''}
        </span>
        {drag && dragged && (
          <div className={`dv-item dv-lift k-${dragged.kind} ${dragged.long ? 'long' : ''}`} style={{ top: y(drag.start), height: drag.end !== undefined ? Math.max(POINT_PX, y(drag.end) - y(drag.start)) : POINT_PX, '--cat': dragged.color } as CSSProperties} aria-hidden>
            <div className="dv-card">
              <span className="dv-card-top">
                <b className="dv-time">{clockText(drag.start)}</b>
                <Doodle name={dragged.mood ? `face${dragged.mood}` : dragged.icon} size={16} />
                <span className="dv-title">{dragged.kind === 'activity' ? dragged.headline.split(' · ')[0] : dragged.short ?? dragged.headline}</span>
              </span>
              {drag.end !== undefined && dragged.kind === 'activity' && <span className="dv-sub">{durationText((drag.end - drag.start) / 60000)}</span>}
            </div>
          </div>
        )}
        {drag && (
          <>
            <i className="dv-tick" style={{ top: y(drag.edgeAt) }} aria-hidden />
            <div className={`dv-bubble ${drag.end !== undefined && drag.edgeAt === drag.end ? 'below' : ''}`} style={{ top: y(drag.edgeAt) }} aria-hidden>
              {drag.label}
            </div>
          </>
        )}
        {tl.empty && (
          <p className="dv-empty muted" style={emptyAt !== undefined ? { top: emptyAt } : undefined}>
            Noch nichts an diesem Tag – auf eine Uhrzeit tippen, um etwas einzutragen
          </p>
        )}
      </div>
    </div>
  );
}
