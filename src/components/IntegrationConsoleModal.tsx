import { Check, Copy, Key, LogOut, Plus, Terminal, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  IngestApiKeyInfo,
  TelemetryLogEntry,
  UserProfile,
} from '../types/factory';

interface IntegrationConsoleModalProps {
  token: string;
  user: UserProfile;
  databaseMode: 'postgresql' | 'memory-fallback';
  socketConnected: boolean;
  logs: TelemetryLogEntry[];
  onClose: () => void;
  onLogout: () => void;
}

export function IntegrationConsoleModal({
  token,
  user,
  databaseMode,
  socketConnected,
  logs,
  onClose,
  onLogout,
}: IntegrationConsoleModalProps) {
  const [tab, setTab] = useState<'keys' | 'logs' | 'session'>('keys');
  const [keys, setKeys] = useState<IngestApiKeyInfo[]>([]);
  const [envKeyConfigured, setEnvKeyConfigured] = useState(false);
  const [newKeyName, setNewKeyName] = useState('External SCADA Line Gateway');
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    setLoadingKeys(true);
    setError(null);
    try {
      const res = await fetch('/api/keys', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to load API keys');
      const data = (await res.json()) as {
        keys: IngestApiKeyInfo[];
        envKeyConfigured: boolean;
      };
      setKeys(data.keys);
      setEnvKeyConfigured(data.envKeyConfigured);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading API keys');
    } finally {
      setLoadingKeys(false);
    }
  }, [token]);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  async function handleCreateKey(e: FormEvent) {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setError(null);
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: newKeyName.trim() }),
      });
      const data = (await res.json()) as {
        key?: IngestApiKeyInfo;
        rawKey?: string;
        error?: string;
      };
      if (!res.ok || !data.rawKey) {
        setError(data.error ?? 'Could not create API key');
        return;
      }
      setCreatedRawKey(data.rawKey);
      setNewKeyName('');
      await loadKeys();
    } catch {
      setError('Failed to create API key');
    }
  }

  async function handleRevokeKey(id: number) {
    setError(null);
    try {
      const res = await fetch(`/api/keys/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? 'Failed to revoke API key');
        return;
      }
      await loadKeys();
    } catch {
      setError('Failed to revoke API key');
    }
  }

  function copyText(id: string, value: string) {
    void navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const simCommand = `npx tsx scripts/simulate-ingest.ts --key=${createdRawKey ?? '<YOUR_INGEST_API_KEY>'} --url=${originUrl}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#12191b] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-white">
              System &amp; External Ingest Console
            </h2>
            <p className="mt-0.5 text-[12px] text-zinc-400">
              Separated API Key authentication for external SCADA/PLC telemetry ingestion &amp;
              Socket.IO sync
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close console"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-white/[0.08] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('keys')}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
              tab === 'keys'
                ? 'bg-[#5ce026] text-[#091206]'
                : 'text-zinc-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            Ingest API &amp; Keys
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
              tab === 'logs'
                ? 'bg-[#5ce026] text-[#091206]'
                : 'text-zinc-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            Telemetry Ingest Log ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('session')}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
              tab === 'session'
                ? 'bg-[#5ce026] text-[#091206]'
                : 'text-zinc-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            User Session &amp; DB
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'keys' && (
            <div className="space-y-5">
              {/* Create Key Form */}
              <form
                onSubmit={handleCreateKey}
                className="flex flex-col gap-2 rounded-xl border border-white/[0.07] bg-[#172023] p-3.5 sm:flex-row sm:items-center"
              >
                <div className="flex flex-1 items-center gap-2">
                  <Key className="h-4 w-4 shrink-0 text-[#63e029]" />
                  <input
                    type="text"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="Key label (e.g. PLC-Line-2-Gateway)"
                    className="w-full bg-transparent text-[13px] text-white placeholder-zinc-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#5ce026] px-3.5 py-2 text-[12px] font-semibold text-[#091206] hover:bg-[#71f23b]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Generate Ingest API Key
                </button>
              </form>

              {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
                  {error}
                </div>
              )}

              {/* Newly Generated Key Banner */}
              {createdRawKey && (
                <div className="rounded-xl border border-[#63e029]/40 bg-[#132217] p-4">
                  <div className="text-[12px] font-semibold text-[#8ef759]">
                    Copy your new Ingest API Key now (shown once):
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[#0b120e] px-3 py-2">
                    <code className="font-mono-tabular break-all text-[12px] text-white">
                      {createdRawKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText('rawKey', createdRawKey)}
                      className="flex shrink-0 items-center gap-1 rounded-md border border-white/10 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/10"
                    >
                      {copiedId === 'rawKey' ? (
                        <Check className="h-3.5 w-3.5 text-[#63e029]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy
                    </button>
                  </div>
                </div>
              )}

              {/* External Simulator Command Guide */}
              <div className="rounded-xl border border-white/[0.07] bg-[#0e1416] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[12px] font-medium text-zinc-200">
                    <Terminal className="h-4 w-4 text-[#63e029]" />
                    Run External Simulation Script (pushes via POST /api/ingest/telemetry)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('simCmd', simCommand)}
                    className="flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/10"
                  >
                    {copiedId === 'simCmd' ? (
                      <Check className="h-3 w-3 text-[#63e029]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy
                  </button>
                </div>
                <pre className="font-mono-tabular mt-2 overflow-x-auto rounded-lg bg-[#090d0f] p-3 text-[11px] text-zinc-300">
                  {simCommand}
                </pre>
                <p className="mt-2 text-[11px] text-zinc-400">
                  Append <code className="text-zinc-200">--once</code> to seed initial shift
                  telemetry and exit, or omit it to stream live updates. Endpoint:{' '}
                  <code className="text-zinc-200">POST /api/ingest/telemetry</code> with header{' '}
                  <code className="text-zinc-200">x-api-key: &lt;KEY&gt;</code>.
                  {envKeyConfigured ? ' Environment INGEST_API_KEY is also active.' : ''}
                </p>
              </div>

              {/* Active API Keys List */}
              <div>
                <h3 className="mb-2 text-[12px] font-medium text-zinc-300">
                  Issued Ingest API Keys
                </h3>
                {loadingKeys ? (
                  <p className="text-[12px] text-zinc-500">Loading keys...</p>
                ) : keys.length === 0 ? (
                  <p className="rounded-lg border border-white/[0.05] bg-[#161e21] p-3 text-[12px] text-zinc-400">
                    No database API keys issued yet. Generate one above to integrate external
                    systems or run the simulation script.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {keys.map((k) => (
                      <div
                        key={k.id}
                        className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#161e21] px-3.5 py-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-[13px] font-medium text-white">
                            <span>{k.name}</span>
                            {k.revokedAt && (
                              <span className="text-[11px] text-red-400">Revoked</span>
                            )}
                          </div>
                          <div className="font-mono-tabular mt-0.5 text-[11px] text-zinc-400">
                            {k.keyPrefix}... · Created{' '}
                            {new Date(k.createdAt).toLocaleString()}
                          </div>
                        </div>
                        {!k.revokedAt && (
                          <button
                            type="button"
                            onClick={() => handleRevokeKey(k.id)}
                            className="flex items-center gap-1 rounded-md border border-red-500/30 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/15"
                          >
                            <Trash2 className="h-3 w-3" />
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'logs' && (
            <div className="space-y-2">
              {logs.length === 0 ? (
                <p className="text-[12px] text-zinc-400">No telemetry packets ingested yet.</p>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-white/[0.06] bg-[#161e21] p-3"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono-tabular font-medium text-zinc-200">
                        {log.eventTime} · {log.sourceSystem}
                      </span>
                      <span
                        className={
                          log.severity === 'nominal' ? 'text-[#63e029]' : 'text-[#e07b24]'
                        }
                      >
                        {log.severity}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-zinc-300">{log.summary}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'session' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/[0.07] bg-[#161e21] p-4 text-[13px]">
                <div className="flex justify-between py-1">
                  <span className="text-zinc-400">Signed-in Operator</span>
                  <span className="font-medium text-white">{user.name}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-400">Email</span>
                  <span className="font-mono-tabular text-zinc-200">{user.email}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-400">Role</span>
                  <span className="font-mono-tabular text-[#63e029]">{user.role}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-400">Database Engine</span>
                  <span className="font-mono-tabular text-zinc-200">
                    {databaseMode === 'postgresql'
                      ? 'PostgreSQL (Drizzle ORM)'
                      : 'Preview Memory Store (configure DB_HOST, DB_NAME, DB_USER, DB_PASSWORD)'}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-400">Real-Time Channel</span>
                  <span className="font-mono-tabular text-zinc-200">
                    {socketConnected ? 'Socket.IO Connected' : 'Reconnecting'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 py-2.5 text-[13px] font-medium text-red-300 hover:bg-red-500/20"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
