import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { TelemetryLogEntry } from '../types/factory';

interface TimelineScrubberProps {
  activeStart: string;
  activeEnd: string;
  logs: TelemetryLogEntry[];
  onSelectWindow: (start: string, end: string) => void;
  onOpenConsole: () => void;
}

const SLOTS = [
  '10:00',
  '10:05',
  '10:10',
  '10:15',
  '10:20',
  '10:25',
  '10:30',
  '10:35',
  '10:40',
  '10:45',
  '10:50',
  '10:55',
  '11:00',
];

export function TimelineScrubber({
  activeStart,
  activeEnd,
  logs,
  onSelectWindow,
  onOpenConsole,
}: TimelineScrubberProps) {
  const [inspectedLog, setInspectedLog] = useState<TelemetryLogEntry | null>(null);

  const startIdx = Math.max(0, SLOTS.indexOf(activeStart));
  const endIdx = Math.max(startIdx + 1, SLOTS.indexOf(activeEnd));

  const leftPct = (startIdx / (SLOTS.length - 1)) * 100;
  const widthPct = ((endIdx - startIdx) / (SLOTS.length - 1)) * 100;

  const handleSlotClick = (idx: number) => {
    const clampedStart = Math.max(0, Math.min(SLOTS.length - 5, idx - 2));
    const clampedEnd = Math.min(SLOTS.length - 1, clampedStart + 4);
    onSelectWindow(SLOTS[clampedStart], SLOTS[clampedEnd]);
  };

  // Map latest log per time slot
  const logBySlot = new Map<string, TelemetryLogEntry>();
  for (const log of logs) {
    if (!logBySlot.has(log.eventTime)) {
      logBySlot.set(log.eventTime, log);
    }
  }

  return (
    <div className="relative flex w-full items-center gap-2.5">
      <div className="relative flex-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#131a1c]/90 px-4 py-2 shadow-md">
        <div className="relative min-w-[540px]">
          {/* Active Green Bracketed Window */}
          <div
            className="pointer-events-none absolute -top-2 -bottom-2 transition-all duration-200"
            style={{
              left: `${leftPct}%`,
              width: `${widthPct}%`,
            }}
          >
            <div className="h-full w-full border-x border-t-2 border-b-2 border-x-[#5ee026]/70 border-t-[#68ef2e] border-b-[#68ef2e] bg-gradient-to-b from-[#5ee026]/20 via-[#5ee026]/10 to-[#5ee026]/20" />
            <span className="absolute -left-[3px] top-1/2 h-2 w-1.5 -translate-y-1/2 bg-white shadow" />
            <span className="absolute -right-[3px] top-1/2 h-2 w-1.5 -translate-y-1/2 bg-white shadow" />
          </div>

          {/* Time Slot Ticks & Real Event Markers */}
          <div className="relative z-10 flex items-center justify-between">
            {SLOTS.map((slot, idx) => {
              const slotLog = logBySlot.get(slot);
              const inWindow = idx >= startIdx && idx <= endIdx;
              const isWarning =
                slotLog?.severity === 'warning' || slotLog?.severity === 'critical';

              return (
                <div key={slot} className="flex flex-col items-center gap-1">
                  <div className="flex h-2.5 items-center justify-center">
                    {slotLog ? (
                      <button
                        type="button"
                        onClick={() =>
                          setInspectedLog((curr) => (curr?.id === slotLog.id ? null : slotLog))
                        }
                        title={`${slotLog.eventTime} · ${slotLog.summary}`}
                        className={`h-1.5 w-1.5 rounded-full transition-transform hover:scale-150 ${
                          isWarning ? 'bg-[#e07b24]' : 'bg-[#63df28]'
                        }`}
                      />
                    ) : (
                      <span className="h-1 w-1 rounded-full bg-white/15" />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSlotClick(idx)}
                    className={`font-mono-tabular whitespace-nowrap text-[11px] transition-colors ${
                      inWindow
                        ? 'font-medium text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {slot}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Blue Action Button (Opens Integration & API Console) */}
      <button
        type="button"
        onClick={onOpenConsole}
        title="System Console, Ingest API Keys & Socket.IO Stream"
        aria-label="Open System and Integration Console"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#456db3]/50 bg-[#233b63] text-[#a9c8ff] shadow-lg transition-colors hover:bg-[#2c4b7d] hover:text-white"
      >
        <Sparkles className="h-4 w-4" />
      </button>

      {/* Popover for clicked timeline event marker */}
      {inspectedLog && (
        <div className="absolute right-12 top-12 z-40 w-72 rounded-xl border border-white/10 bg-[#12191b]/95 p-3 shadow-2xl">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="font-mono-tabular">
              {inspectedLog.eventTime} · {inspectedLog.sourceSystem}
            </span>
            <button
              type="button"
              onClick={() => setInspectedLog(null)}
              className="text-zinc-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <p className="mt-1.5 text-[12px] leading-snug text-zinc-100">{inspectedLog.summary}</p>
        </div>
      )}
    </div>
  );
}
