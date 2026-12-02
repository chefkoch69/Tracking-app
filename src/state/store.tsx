import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { emptyData } from '../core/model/storage';
import { localStorageAdapter, type LoadProblem, type StorageAdapter } from '../platform/localStore';
import { correctEntry } from '../core/diary/autocorrect';
import { mergeHealth } from '../core/diary/health';
import { mergeTrackers } from '../core/fields/trackerEdit';
import type { AppData, DayNote, DocFile, Entry, Experiment, HealthDay, HistoryEvent, Profile, ReminderState, Tracker } from '../core/model/types';

export type Action =
  | { type: 'tracker/save'; tracker: Tracker }
  | { type: 'tracker/delete'; id: string }
  | { type: 'tracker/archive'; id: string; archived: boolean }
  | { type: 'tracker/reorder'; ids: string[] }
  | { type: 'tracker/merge'; sourceId: string; targetId: string }
  | { type: 'entry/save'; entry: Entry }
  | { type: 'entries/autocorrect' }
  | { type: 'entry/delete'; id: string }
  | { type: 'entries/renameOption'; trackerId: string; fieldId: string; from: string; to: string }
  | { type: 'reminder/update'; trackerId: string; patch: Partial<ReminderState> }
  | { type: 'profile/update'; patch: Partial<Profile> }
  | { type: 'data/replace'; data: AppData }
  | { type: 'data/merge'; trackers: Tracker[]; entries: Entry[]; health?: Record<string, HealthDay> }
  | { type: 'health/upsert'; days: HealthDay[] }
  | { type: 'health/delete'; date: string }
  | { type: 'demo/remove' }
  | { type: 'experiment/save'; experiment: Experiment }
  | { type: 'experiment/delete'; id: string }
  | { type: 'day/update'; date: string; patch: DayNote }
  | { type: 'bodyFavorite/toggle'; region: string; feature: string }
  | { type: 'bodyFeature/add'; id: string; label: string }
  | { type: 'meta/patch'; patch: Partial<Pick<AppData, 'weather' | 'weatherLoc' | 'labs'>> }
  | { type: 'history/save'; event: HistoryEvent }
  | { type: 'history/delete'; id: string }
  | { type: 'doc/add'; doc: DocFile }
  | { type: 'doc/delete'; id: string };

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i === -1) return [...list, item];
  const copy = list.slice();
  copy[i] = item;
  return copy;
}

export function reducer(state: AppData, action: Action): AppData {
  switch (action.type) {
    case 'tracker/save':
      return { ...state, trackers: upsert(state.trackers, action.tracker) };
    case 'tracker/delete': {
      const { [action.id]: _removed, ...reminders } = state.reminders;
      return {
        ...state,
        trackers: state.trackers.filter((t) => t.id !== action.id),
        entries: state.entries.filter((e) => e.trackerId !== action.id),
        reminders,
      };
    }
    case 'tracker/merge': {
      const source = state.trackers.find((t) => t.id === action.sourceId);
      const target = state.trackers.find((t) => t.id === action.targetId);
      if (!source || !target || source.id === target.id) return state;
      const merged = mergeTrackers(target, source, state.entries);
      const { [source.id]: _gone, ...reminders } = state.reminders;
      return {
        ...state,
        trackers: state.trackers.filter((t) => t.id !== source.id).map((t) => (t.id === target.id ? merged.tracker : t)),
        entries: merged.entries,
        reminders,
      };
    }
    case 'tracker/archive':
      return {
        ...state,
        trackers: state.trackers.map((t) => (t.id === action.id ? { ...t, archived: action.archived } : t)),
      };
    case 'tracker/reorder': {
      const order = new Map(action.ids.map((id, i) => [id, i]));
      return {
        ...state,
        trackers: [...state.trackers].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)),
      };
    }
    case 'entry/save':
      // Essen, Trinken, Medikamente automatisch ausbessern („Mod Kartoffeln“ → „mit Kartoffeln“).
      return {
        ...state,
        entries: upsert(state.entries, { ...correctEntry(state.trackers.find((t) => t.id === action.entry.trackerId), action.entry), updatedAt: new Date().toISOString() }),
      };
    case 'entries/autocorrect': {
      let changed = false;
      const entries = state.entries.map((e) => {
        const c = correctEntry(state.trackers.find((t) => t.id === e.trackerId), e);
        if (c !== e) changed = true;
        return c;
      });
      return changed ? { ...state, entries } : state;
    }
    case 'entries/renameOption': {
      const { trackerId, fieldId, from, to } = action;
      return {
        ...state,
        entries: state.entries.map((e) => {
          if (e.trackerId !== trackerId) return e;
          const v = e.values[fieldId];
          if (v === from) return { ...e, values: { ...e.values, [fieldId]: to } };
          if (Array.isArray(v) && v.includes(from)) return { ...e, values: { ...e.values, [fieldId]: v.map((x) => (x === from ? to : x)) } };
          return e;
        }),
      };
    }
    case 'entry/delete':
      return { ...state, entries: state.entries.filter((e) => e.id !== action.id) };
    case 'reminder/update':
      return {
        ...state,
        reminders: {
          ...state.reminders,
          [action.trackerId]: { ...state.reminders[action.trackerId], ...action.patch },
        },
      };
    case 'profile/update':
      return { ...state, profile: { ...state.profile, ...action.patch } };
    case 'data/replace':
      return action.data;
    case 'demo/remove': {
      const ids = new Set(state.trackers.filter((t) => t.demo).map((t) => t.id));
      return {
        ...state,
        trackers: state.trackers.filter((t) => !ids.has(t.id)),
        entries: state.entries.filter((e) => !ids.has(e.trackerId)),
        health: Object.fromEntries(Object.entries(state.health ?? {}).filter(([, d]) => d.source !== 'demo')),
      };
    }
    case 'data/merge':
      return {
        ...state,
        trackers: [...state.trackers, ...action.trackers],
        entries: [...state.entries, ...action.entries],
        // Eigene (nicht-Demo) Health-Werte haben Vorrang.
        health: action.health ? { ...action.health, ...state.health } : state.health,
      };
    case 'bodyFavorite/toggle': {
      const list = state.bodyFavorites ?? [];
      const has = list.some((f) => f.region === action.region && f.feature === action.feature);
      return { ...state, bodyFavorites: has ? list.filter((f) => !(f.region === action.region && f.feature === action.feature)) : [...list, { region: action.region, feature: action.feature }] };
    }
    case 'bodyFeature/add':
      return (state.bodyFeatures ?? []).some((f) => f.id === action.id) ? state : { ...state, bodyFeatures: [...(state.bodyFeatures ?? []), { id: action.id, label: action.label }] };
    case 'meta/patch':
      return { ...state, ...action.patch };
    case 'history/save':
      return { ...state, history: upsert(state.history ?? [], action.event) };
    case 'history/delete':
      return { ...state, history: (state.history ?? []).filter((x) => x.id !== action.id) };
    case 'doc/add':
      return { ...state, docs: upsert(state.docs ?? [], action.doc) };
    case 'doc/delete':
      // Verweise aus der Vorgeschichte gleich mit entfernen
      return {
        ...state,
        docs: (state.docs ?? []).filter((d) => d.id !== action.id),
        history: (state.history ?? []).map((h) => (h.docIds?.includes(action.id) ? { ...h, docIds: h.docIds.filter((x) => x !== action.id) } : h)),
      };
    case 'day/update': {
      const cur = { ...(state.days?.[action.date] ?? {}), ...action.patch };
      const empty = cur.mood === undefined && cur.moodScore === undefined && !cur.feelings?.length && !cur.moodNote?.trim() && cur.energy === undefined && cur.sleepHours === undefined && !Object.keys(cur.strength ?? {}).length && !cur.note?.trim() && !cur.closed;
      const days = { ...(state.days ?? {}) };
      if (empty) delete days[action.date];
      else days[action.date] = cur;
      return { ...state, days };
    }
    case 'experiment/save':
      return { ...state, experiments: upsert(state.experiments ?? [], action.experiment) };
    case 'experiment/delete':
      return { ...state, experiments: (state.experiments ?? []).filter((x) => x.id !== action.id) };
    case 'health/upsert':
      return { ...state, health: mergeHealth(state.health, action.days) };
    case 'health/delete': {
      const { [action.date]: _gone, ...rest } = state.health ?? {};
      return { ...state, health: rest };
    }
  }
}

/** Zustand des Browser-Speichers – damit die Oberfläche Probleme zeigen kann, statt sie still zu verschlucken. */
export interface StorageHealth {
  /** Letztes Speichern auf diesem Gerät ist gescheitert (z. B. Speicher voll). */
  saveFailed: boolean;
  /** Der gespeicherte Stand ließ sich beim Start nicht lesen (und wurde beiseitegelegt). */
  loadProblem: LoadProblem | null;
}

interface Store {
  data: AppData;
  dispatch: (a: Action) => void;
  storage: StorageHealth;
}

const Ctx = createContext<Store | null>(null);

/** Startzustand: leer. Beispieldaten gibt es nur auf Knopfdruck. */
function initial(): AppData {
  return emptyData();
}

export function StoreProvider({ children, adapter = localStorageAdapter }: { children: ReactNode; adapter?: StorageAdapter }) {
  const [data, dispatch] = useReducer(reducer, undefined, () => adapter.load() ?? initial());
  const [loadProblem] = useState(() => adapter.loadProblem?.() ?? null);
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => setSaveFailed(!adapter.save(data)), [data, adapter]);
  const value = useMemo(() => ({ data, dispatch, storage: { saveFailed, loadProblem } }), [data, saveFailed, loadProblem]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider fehlt');
  return s;
}

export function useTracker(id: string | undefined) {
  const { data } = useStore();
  return data.trackers.find((t) => t.id === id);
}
