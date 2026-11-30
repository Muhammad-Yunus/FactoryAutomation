import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { AuthGate } from './components/AuthGate';
import { DataOverviewCard } from './components/DataOverviewCard';
import { FactoryViewport3D } from './components/FactoryViewport3D';
import { ForegroundRobotArm } from './components/ForegroundRobotArm';
import { IntegrationConsoleModal } from './components/IntegrationConsoleModal';
import { LineProgressGaugeCard } from './components/LineProgressGaugeCard';
import { MiniMapCard } from './components/MiniMapCard';
import { TimelineScrubber } from './components/TimelineScrubber';
import type {
  FactorySnapshotPayload,
  StationStatus,
  UserProfile,
} from './types/factory';

export default function App() {
  const [authStatus, setAuthStatus] = useState<{
    checked: boolean;
    initialized: boolean;
    databaseMode: 'postgresql' | 'memory-fallback';
  }>({
    checked: false,
    initialized: true,
    databaseMode: 'memory-fallback',
  });

  // Session token held strictly in React memory (never persisted to web storage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [snapshot, setSnapshot] = useState<FactorySnapshotPayload | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);

  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StationStatus | 'all'>('all');
  const [highlightedMetric, setHighlightedMetric] = useState<string | null>(null);
  const [activeRailTab, setActiveRailTab] = useState<'home' | 'grid' | 'robots'>('robots');
  const [consoleOpen, setConsoleOpen] = useState(false);

  const socketRef = useRef<Socket | null>(null);

  const checkServerAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      const data = (await res.json()) as {
        initialized: boolean;
        databaseMode: 'postgresql' | 'memory-fallback';
      };
      setAuthStatus({
        checked: true,
        initialized: data.initialized,
        databaseMode: data.databaseMode,
      });
    } catch {
      setAuthStatus({
        checked: true,
        initialized: false,
        databaseMode: 'memory-fallback',
      });
    }
  }, []);

  useEffect(() => {
    void checkServerAuthStatus();
  }, [checkServerAuthStatus]);

  // Fetch initial snapshot & open authenticated Socket.IO connection
  useEffect(() => {
    if (!sessionToken) return;

    let cancelled = false;

    async function fetchInitial() {
      const res = await fetch('/api/factory/state', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        setSessionToken(null);
        setCurrentUser(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as FactorySnapshotPayload;
        if (!cancelled) setSnapshot(data);
      }
    }

    void fetchInitial();

    const socket = io({
      path: '/socket.io',
      auth: { token: sessionToken },
      reconnectionAttempts: 10,
      reconnectionDelay: 1200,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      if (!cancelled) setSocketConnected(true);
    });

    socket.on('disconnect', () => {
      if (!cancelled) setSocketConnected(false);
    });

    socket.on('factory:snapshot', (data: FactorySnapshotPayload) => {
      if (!cancelled) setSnapshot(data);
    });

    socket.on('factory:telemetry', (data: FactorySnapshotPayload) => {
      if (!cancelled) setSnapshot(data);
    });

    socket.on(
      'factory:window',
      (win: { activeWindowStart: string; activeWindowEnd: string }) => {
        if (!cancelled) {
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  overview: {
                    ...prev.overview,
                    activeWindowStart: win.activeWindowStart,
                    activeWindowEnd: win.activeWindowEnd,
                  },
                }
              : prev,
          );
        }
      },
    );

    return () => {
      cancelled = true;
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [sessionToken]);

  async function handleSelectWindow(start: string, end: string) {
    if (!sessionToken) return;
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            overview: {
              ...prev.overview,
              activeWindowStart: start,
              activeWindowEnd: end,
            },
          }
        : prev,
    );
    await fetch('/api/factory/window', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ start, end }),
    });
  }

  function handleLogout() {
    socketRef.current?.disconnect();
    setSessionToken(null);
    setCurrentUser(null);
    setSnapshot(null);
    setConsoleOpen(false);
    void checkServerAuthStatus();
  }

  if (!authStatus.checked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090e10] text-sm text-zinc-400">
        Initializing Factory Automation...
      </div>
    );
  }

  if (!sessionToken || !currentUser) {
    return (
      <AuthGate
        initialized={authStatus.initialized}
        databaseMode={authStatus.databaseMode}
        onAuthenticated={(token, user) => {
          setSessionToken(token);
          setCurrentUser(user);
          setAuthStatus((prev) => ({ ...prev, initialized: true }));
        }}
      />
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090e10] text-sm text-zinc-400">
        Synchronizing production line telemetry...
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#090e10] text-zinc-100">
      {/* Subtle dark ambient radial wash behind left sidebar matching reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_18%_25%,rgba(33,56,52,0.28),transparent_55%),radial-gradient(ellipse_at_80%_60%,rgba(22,42,40,0.2),transparent_60%)]"
      />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-[1680px] flex-col gap-3.5 p-3 sm:p-4 lg:h-screen lg:flex-row lg:overflow-hidden">
        {/* Left Sidebar Stack (Responsive: 2-col grid on tablet, uniform-gap full-height column on desktop) */}
        <aside className="grid w-full shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:h-full lg:w-[252px] lg:flex-col lg:gap-3 lg:overflow-y-auto lg:pr-0.5 xl:w-[264px]">
          <DataOverviewCard
            overview={snapshot.overview}
            highlightedMetric={highlightedMetric}
            onSelectMetric={setHighlightedMetric}
          />

          <MiniMapCard selectedZone={selectedZone} onSelectZone={setSelectedZone} />

          <LineProgressGaugeCard
            title="LP - 2"
            completed={snapshot.overview.lp2Completed}
            planned={snapshot.overview.lp2Planned}
            menuMode="info"
          />

          <LineProgressGaugeCard
            title="LP - 3"
            completed={snapshot.overview.lp3Completed}
            planned={snapshot.overview.lp3Planned}
            menuMode="dots"
            onInspectLine={() => setConsoleOpen(true)}
          />
        </aside>

        {/* Right Primary Production Viewport & Top Timeline */}
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <TimelineScrubber
            activeStart={snapshot.overview.activeWindowStart}
            activeEnd={snapshot.overview.activeWindowEnd}
            logs={snapshot.logs}
            onSelectWindow={handleSelectWindow}
            onOpenConsole={() => setConsoleOpen(true)}
          />

          <div className="min-h-0 flex-1">
            <FactoryViewport3D
              overview={snapshot.overview}
              stations={snapshot.stations}
              selectedZone={selectedZone}
              statusFilter={statusFilter}
              activeRailTab={activeRailTab}
              user={currentUser}
              socketConnected={socketConnected}
              onSelectRailTab={(tab) => {
                if (tab === 'home') {
                  setSelectedZone(null);
                  setStatusFilter('all');
                }
                setActiveRailTab(tab);
              }}
              onStatusFilterChange={setStatusFilter}
              onOpenConsole={() => setConsoleOpen(true)}
              onClearZone={() => setSelectedZone(null)}
              onLogout={handleLogout}
            />
          </div>
        </div>
      </main>

      {/* Matte-Black Hero Articulated Foreground Robotic Arm (Desktop xl+) */}
      <ForegroundRobotArm />

      {/* External Ingest API Key & Live Telemetry Log Console */}
      {consoleOpen && (
        <IntegrationConsoleModal
          token={sessionToken}
          user={currentUser}
          databaseMode={snapshot.databaseMode}
          socketConnected={socketConnected}
          logs={snapshot.logs}
          onClose={() => setConsoleOpen(false)}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
