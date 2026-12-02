import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useStore } from '../state/store';
import { SyncBadge } from '../platform/cloudSync';
import { EntryPage } from '../features/entry/EntryPage';
import { ConfirmHost } from '../components/confirm';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { DoodleDefs } from '../components/Doodle';
import { TodayPage } from '../features/today/TodayPage';
import { EntryForm } from '../features/entry/EntryForm';
import { useReminderEngine } from '../platform/reminders';
import { goBack, navigate, useRoute, type Route } from './router';
import { TabBar, TopNav, useTypingClass } from './Nav';
import { SETTINGS_TITLES } from '../features/settings/titles';
import { HistoryPage } from '../features/history/HistoryPage';
import { BodyPage } from '../features/body/BodyPage';
import { useAutoUpgrade } from '../platform/autoUpgrade';
import { useHealthInbox } from '../platform/healthInbox';
import { useWeatherSync } from '../platform/useWeatherSync';
import { useAppBadge } from '../platform/pushReminders';

// Selten genutzte Seiten erst bei Bedarf laden (V-40); Heute, Eintragen, Verlauf und Körper bleiben direkt da.
const load = {
  builder: () => import('../features/builder/TrackerBuilder'),
  detail: () => import('../features/builder/TrackerDetail'),
  doctor: () => import('../features/doctor/DoctorReport'),
  labs: () => import('../features/labs/LabsPage'),
  health: () => import('../features/settings/HealthPanel'),
  settings: () => import('../features/settings/SettingsPage'),
  experiments: () => import('../features/experiments/ExperimentsPage'),
  impacts: () => import('../features/history/ImpactsPage'),
};
const TrackerBuilder = lazy(() => load.builder().then((m) => ({ default: m.TrackerBuilder })));
const TrackerDetail = lazy(() => load.detail().then((m) => ({ default: m.TrackerDetail })));
const DoctorReport = lazy(() => load.doctor().then((m) => ({ default: m.DoctorReport })));
const LabsPage = lazy(() => load.labs().then((m) => ({ default: m.LabsPage })));
const HealthImportPage = lazy(() => load.health().then((m) => ({ default: m.HealthImportPage })));
const SettingsPage = lazy(() => load.settings().then((m) => ({ default: m.SettingsPage })));
const ExperimentsPage = lazy(() => load.experiments().then((m) => ({ default: m.ExperimentsPage })));
const ImpactsPage = lazy(() => load.impacts().then((m) => ({ default: m.ImpactsPage })));

/**
 * Kurz nach dem Start im Hintergrund nachladen: So sind die Seiten beim ersten Antippen sofort da
 * und liegen im Offline-Speicher, auch wenn man sie seit der letzten Aktualisierung nicht geöffnet hat.
 */
function usePreloadPages() {
  useEffect(() => {
    const t = window.setTimeout(() => {
      for (const l of Object.values(load)) void l().catch(() => undefined);
    }, 3000);
    return () => window.clearTimeout(t);
  }, []);
}

export function App() {
  useReminderEngine();
  useTypingClass();
  useAutoUpgrade();
  useHealthInbox();
  useWeatherSync();
  useAppBadge();
  usePreloadPages();
  const route = useRoute();
  const { data } = useStore();
  const tracker = 'id' in route ? data.trackers.find((t) => t.id === route.id) : undefined;

  // Vorgeschichte aus „Mehr“ geöffnet (#/body?v=vorgeschichte&from=mehr): Zurück-Leiste und „Mehr“ bleibt markiert.
  // Je Seitenaufruf gemerkt – die Körper-Seite ersetzt die Adresse beim Umschalten ohne Seitenwechsel.
  const fromMore = useMemo(() => route.name === 'body' && !!route.past && new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('from') === 'mehr', [route]);
  const navRoute: Route = fromMore ? { name: 'settings' } : route;
  const sub = fromMore ? { title: 'Vorgeschichte', backLabel: 'Zurück', fallback: '/mehr' } : subPage(route, tracker?.name);
  let page: React.ReactNode;
  if ('id' in route && !tracker) {
    page = (
      <div className="page empty">
        <p>Dieser Tracker existiert nicht (mehr).</p>
        <button className="btn" onClick={() => navigate('/')}>Zur Übersicht</button>
      </div>
    );
  } else {
    switch (route.name) {
      case 'dashboard':
        page = <TodayPage key={route.day ?? 'heute'} initialDay={route.day} />;
        break;
      case 'new':
        page = <TrackerBuilder key="new" />;
        break;
      case 'edit':
        page = <TrackerBuilder key={tracker!.id} existing={tracker} />;
        break;
      case 'tracker':
        page = <TrackerDetail tracker={tracker!} view={route.view} />;
        break;
      case 'entry': {
        const entry = route.entryId ? data.entries.find((e) => e.id === route.entryId) : undefined;
        page = <EntryForm key={route.entryId ?? `new-${route.date ?? ''}`} tracker={tracker!} entry={entry} date={route.date} />;
        break;
      }
      case 'now':
        page = <EntryPage key={route.at ?? 'now'} talk={route.talk} moment={route.moment} at={route.at} />;
        break;
      case 'try':
        page = <ExperimentsPage />;
        break;
      case 'body':
        page = <BodyPage key={`${route.region ?? ''}|${route.feature ?? ''}|${route.past ? 'v' : ''}`} region={route.region} feature={route.feature} past={route.past} />;
        break;
      case 'doctor':
        page = <DoctorReport />;
        break;
      case 'labs':
        page = <LabsPage />;
        break;
      case 'impacts':
        page = <ImpactsPage />;
        break;
      case 'data':
        page = <HistoryPage />;
        break;
      case 'health':
        page = <HealthImportPage payload={route.payload} />;
        break;
      case 'settings':
        page = <SettingsPage key={route.sub ?? 'main'} sub={route.sub} />;
        break;
    }
  }

  return (
    <>
      <header className="topbar no-print">
        <a href="#/" className="brand">
          <span className="logo" aria-hidden>
            <svg viewBox="0 0 512 512" width="24" height="24"><rect width="512" height="512" rx="120" fill="currentColor" /><path d="M256 404 L130 282 C92 245 90 183 130 149 C170 115 224 124 256 166 C288 124 342 115 382 149 C422 183 420 245 382 282 Z" fill="#fff" /><path d="M154 262 H212 L234 218 L264 306 L290 238 L304 262 H358" fill="none" stroke="currentColor" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <span className="brand-text">Mein Befinden</span>
        </a>
        <TopNav route={navRoute} />
        <SyncBadge />
      </header>
      {sub && (
        <div className="backbar no-print">
          <button className="back-btn" onClick={() => goBack(sub.fallback)} aria-label="Zurück">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
            <span>{sub.backLabel}</span>
          </button>
          <span className="backbar-title">{sub.title}</span>
        </div>
      )}
      <main className={sub ? 'has-back' : ''}>
        {/* Ein Fehler in einer Seite leert nicht die ganze App: Kopf, Tab-Leiste und Zurück bleiben. */}
        <ErrorBoundary resetKey={JSON.stringify(route)}>
          <Suspense fallback={<div className="page page-loading" aria-busy="true" aria-label="Lädt …" />}>{page}</Suspense>
        </ErrorBoundary>
      </main>
      <TabBar route={navRoute} />
      <ConfirmHost />
      <DoodleDefs />
    </>
  );
}

/**
 * Unterseiten bekommen oben eine Leiste mit „Zurück“ – Hauptseiten (Tabs) nicht.
 * Überall „Zurück“: der Knopf folgt dem Verlauf (z. B. Befunde aus „Arzt“ führt zurück zu „Arzt“).
 */
function subPage(route: Route, trackerName?: string): { title: string; backLabel: string; fallback: string } | null {
  switch (route.name) {
    case 'now':
      return { title: route.talk ? 'Erzählen' : 'Eintragen', backLabel: 'Zurück', fallback: '/' };
    case 'entry':
      return { title: route.entryId ? 'Eintrag bearbeiten' : 'Neuer Eintrag', backLabel: 'Zurück', fallback: '/' };
    case 'data':
      return null;
    case 'tracker':
      return { title: trackerName ?? 'Tracker', backLabel: 'Zurück', fallback: '/settings/tracker' };
    case 'edit':
      return { title: 'Felder anpassen', backLabel: 'Zurück', fallback: '/settings/tracker' };
    case 'new':
      return { title: 'Neuer Tracker', backLabel: 'Zurück', fallback: '/settings/tracker' };
    case 'doctor':
      return null;
    case 'labs':
      return { title: 'Befunde', backLabel: 'Zurück', fallback: '/mehr' };
    case 'impacts':
      return { title: 'Wirkungen', backLabel: 'Zurück', fallback: '/mehr' };
    case 'try':
      return { title: 'Ausprobieren', backLabel: 'Zurück', fallback: '/mehr' };
    case 'health':
      return { title: 'Apple Health', backLabel: 'Zurück', fallback: '/' };
    case 'settings':
      return route.sub ? { title: SETTINGS_TITLES[route.sub] ?? 'Mehr', backLabel: 'Zurück', fallback: '/mehr' } : null;
    default:
      return null;
  }
}
