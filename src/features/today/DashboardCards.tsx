import { useState, type ReactElement } from 'react';
import { navigate } from '../../app/router';
import { diaryDay, entryDay, formatClock } from '../../core/model/dates';
import { useStore } from '../../state/store';
import { EntryRow } from '../../components/EntryRow';

const STORAGE_KEY = 'byot:dashboard-layout';
const TRACKER_PREFIX = 'tracker:';

interface Layout {
  order: string[];
  hidden: string[];
  trackers: string[];
}

function readLayout(): Layout {
  try {
    const raw: Partial<Layout> | null = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    const ids = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === 'string'))] : [];
    return { order: ids(raw?.order), hidden: ids(raw?.hidden), trackers: ids(raw?.trackers) };
  } catch {
    return { order: [], hidden: [], trackers: [] };
  }
}

export function DashboardCards({ cards, primaryTrackerId, day }: {
  cards: (ReactElement<{ id: string; title: string }> | false)[];
  primaryTrackerId?: string;
  day: string;
}) {
  const { data } = useStore();
  const [layout, setLayout] = useState(readLayout);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState('');
  const [storageError, setStorageError] = useState(false);
  const dateQuery = day === diaryDay(new Date()) ? '' : `?d=${day}`;
  const trackers = data.trackers.filter((tracker) => !tracker.archived && tracker.id !== primaryTrackerId);
  const available = trackers.filter((tracker) => !layout.trackers.includes(tracker.id));
  const items = new Map<string, { title: string; content: ReactElement; trackerId?: string }>();
  for (const card of cards) {
    if (card) items.set(card.props.id, { title: card.props.title, content: card });
  }
  for (const tracker of trackers.filter((item) => layout.trackers.includes(item.id))) {
    const latest = data.entries.filter((entry) => entry.trackerId === tracker.id && entryDay(entry.timestamp) === day)
      .reduce<(typeof data.entries)[number] | undefined>((best, entry) => !best || entry.timestamp > best.timestamp ? entry : best, undefined);
    items.set(TRACKER_PREFIX + tracker.id, {
      title: tracker.name,
      trackerId: tracker.id,
      content: (
        <section className="card dashboard-tracker">
          <h3>{tracker.name}</h3>
          {latest ? (
            <>
              <p className="muted small">Letzter Eintrag · {formatClock(new Date(latest.timestamp))}</p>
              <ul className="entry-list"><EntryRow tracker={tracker} entry={latest} /></ul>
            </>
          ) : <p className="muted small">Noch kein Eintrag für diesen Tag.</p>}
          <button type="button" className="btn small" onClick={() => navigate(`/t/${tracker.id}/entry${dateQuery}`)}>Wert eintragen</button>
        </section>
      ),
    });
  }
  const order = [...new Set([...layout.order, ...items.keys()])].filter((id) => items.has(id));
  const shown = order.filter((id) => !layout.hidden.includes(id));

  const update = (next: Layout) => {
    setLayout(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  };
  const move = (index: number, direction: number) => {
    const next = [...order];
    const other = index + direction;
    [next[other], next[index]] = [next[index], next[other]];
    update({ ...layout, order: next });
  };

  return (
    <section className="dashboard-cards" aria-labelledby="dashboard-cards-title">
      <div className="dashboard-heading">
        <h2 id="dashboard-cards-title">Tageskarten</h2>
        <button type="button" className="btn ghost small" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {editing ? 'Fertig' : 'Anpassen'}
        </button>
      </div>
      {storageError && <p role="status">Die Anordnung konnte auf diesem Gerät nicht gespeichert werden.</p>}
      {editing && (
        <section className="card dashboard-editor" aria-label="Tageskarten anpassen">
          <ul>
            {order.map((id, index) => {
              const item = items.get(id)!;
              return (
                <li key={id}>
                  <label>
                    <input type="checkbox" checked={!layout.hidden.includes(id)} onChange={(event) => update({
                      ...layout, hidden: event.target.checked ? layout.hidden.filter((key) => key !== id) : [...layout.hidden, id],
                    })} />
                    {item.title}
                  </label>
                  <div className="dashboard-order">
                    <button type="button" className="btn ghost small" aria-label={`${item.title} nach oben`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
                    <button type="button" className="btn ghost small" aria-label={`${item.title} nach unten`} disabled={index === order.length - 1} onClick={() => move(index, 1)}>↓</button>
                    {item.trackerId && (
                      <button type="button" className="btn ghost small" aria-label={`${item.title} als Karte entfernen`} onClick={() => update({
                        order: layout.order.filter((key) => key !== id),
                        hidden: layout.hidden.filter((key) => key !== id),
                        trackers: layout.trackers.filter((trackerId) => trackerId !== item.trackerId),
                      })}>×</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {available.length > 0 && (
            <div className="dashboard-add">
              <select aria-label="Tracker als Karte" value={selected} onChange={(event) => setSelected(event.target.value)}>
                <option value="">Tracker als Karte wählen</option>
                {available.map((tracker) => <option key={tracker.id} value={tracker.id}>{tracker.name}</option>)}
              </select>
              <button type="button" className="btn small" disabled={!available.some((tracker) => tracker.id === selected)} onClick={() => {
                update({ ...layout, trackers: [...layout.trackers, selected] });
                setSelected('');
              }}>Hinzufügen</button>
            </div>
          )}
          <button type="button" className="btn ghost small" onClick={() => navigate('/new')}>Neuen Tracker erstellen</button>
        </section>
      )}
      <div className="day-cards">
        {shown.map((id) => <div key={id}>{items.get(id)?.content}</div>)}
        {!shown.length && <p className="muted small">Unter „Anpassen“ kannst du Karten einblenden oder Tracker hinzufügen.</p>}
      </div>
    </section>
  );
}
