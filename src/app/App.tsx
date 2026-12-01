import { useStore } from '../state/store';
import { SyncBadge } from '../platform/cloudSync';
import { EntryPage } from '../features/entry/EntryPage';
import { DoctorReport } from '../features/doctor/DoctorReport';
import { LabsPage } from '../features/labs/LabsPage';
import { HealthImportPage } from '../features/settings/HealthPanel';
import { ConfirmHost } from '../components/confirm';
import { DoodleDefs } from '../components/Doodle';
import { TodayPage } from '../features/today/TodayPage';
import { EntryForm } from '../features/entry/EntryForm';
import { useReminderEngine } from '../platform/reminders';
import { goBack, navigate, useRoute, type Route } from './router';
import { TabBar, TopNav, useTypingClass } from './Nav';
import { SettingsPage, SETTINGS_TITLES } from '../features/settings/SettingsPage';
import { HistoryPage } from '../features/history/HistoryPage';
import { ImpactsPage } from '../features/history/ImpactsPage';
import { ExperimentsPage } from '../features/experiments/ExperimentsPage';
import { BodyPage } from '../features/body/BodyPage';
import { useAutoUpgrade } from '../platform/autoUpgrade';
import { useHealthInbox } from '../platform/healthInbox';
import { useWeatherSync } from '../platform/useWeatherSync';
import { useAppBadge } from '../platform/pushReminders';
import { TrackerBuilder } from '../features/builder/TrackerBuilder';
import { TrackerDetail } from '../features/builder/TrackerDetail';
import { lazy, Suspense } from 'react';
import { AKTE_ENABLED } from './env';

/** Arztansicht: eigener Baustein, nur geladen, wenn freigegeben (D-019); im Produktions-Build nicht enthalten. */
const AkteRoute = AKTE_ENABLED ? lazy(() => import('../features/doctor/akte/AkteRoute')) : null;

export function App() {
  const route = useRoute();
  if (route.name === 'akte') {
    // Eigener Bereich ohne Tagebuch-Rahmen: keine Erinnerungen, kein Wetter, keine fremden Anfragen.
    if (!AkteRoute)
      return (
        <main className="page empty">
          <h1>Arztansicht nicht freigegeben</h1>
          <p>Die Arztansicht ist in dieser Version noch nicht verfügbar.</p>
          <a className="btn" href="#/arzt">Zurück zu „Arzt“</a>
        </main>
      );
    return (
      <Suspense fallback={<p className="akte-loading">Arztansicht wird geladen …</p>}>
        <AkteRoute route={route} />
      </Suspense>
    );
  }
  return <MainApp route={route} />;
}

function MainApp({ route }: { route: Route }) {
  useReminderEngine();
  useTypingClass();
  useAutoUpgrade();
  useHealthInbox();
  useWeatherSync();
  useAppBadge();
  const { data } = useStore();
  const tracker = 'id' in route ? data.trackers.find((t) => t.id === route.id) : undefined;

  const sub = subPage(route, tracker?.name);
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
      case 'akte':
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
        <TopNav route={route} />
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
      <main className={sub ? 'has-back' : ''}>{page}</main>
      <TabBar route={route} />
      <ConfirmHost />
      <DoodleDefs />
    </>
  );
}

/** Unterseiten bekommen oben eine Leiste mit „Zurück“ – Hauptseiten (Tabs) nicht. */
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
      return { title: 'Befunde', backLabel: 'Mehr', fallback: '/mehr' };
    case 'impacts':
      return { title: 'Wirkungen', backLabel: 'Zurück', fallback: '/mehr' };
    case 'try':
      return { title: 'Ausprobieren', backLabel: 'Mehr', fallback: '/mehr' };
    case 'health':
      return { title: 'Apple Health', backLabel: 'Zurück', fallback: '/' };
    case 'settings':
      return route.sub ? { title: SETTINGS_TITLES[route.sub] ?? 'Mehr', backLabel: 'Mehr', fallback: '/mehr' } : null;
    default:
      return null;
  }
}
