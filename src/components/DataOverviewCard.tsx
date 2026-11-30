import { Clock, Info, Sparkles, Sun, Users, Gauge } from 'lucide-react';
import { useState } from 'react';
import type { FactoryOverviewData } from '../types/factory';

interface DataOverviewCardProps {
  overview: FactoryOverviewData;
  highlightedMetric: string | null;
  onSelectMetric: (metricKey: string | null) => void;
}

export function DataOverviewCard({
  overview,
  highlightedMetric,
  onSelectMetric,
}: DataOverviewCardProps) {
  const [showInfo, setShowInfo] = useState(false);

  const rows = [
    {
      key: 'hours',
      label: 'Accumulated working hours',
      value: String(overview.workingHours),
      unit: 'h',
      icon: Clock,
    },
    {
      key: 'steam',
      label: 'Accumulated Steam quantity',
      value: overview.steamQuantity.toFixed(2),
      unit: 'T',
      icon: Sparkles,
    },
    {
      key: 'staff',
      label: 'Number of Staff',
      value: `${overview.staffActive}/${overview.staffTotal}`,
      unit: 'Staff',
      icon: Users,
    },
    {
      key: 'voltage',
      label: 'Voltage',
      value: `${overview.voltageCurrent}/${overview.voltageMax}`,
      unit: 'V',
      icon: Gauge,
    },
  ];

  return (
    <section className="flex flex-col rounded-xl border border-white/[0.08] bg-[#141b1d]/90 p-2.5 shadow-lg lg:flex-[1.2_1_0%] lg:p-3">
      <div className="mb-2 flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-[5px] bg-[#5ce026] text-[#091206]">
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
              <circle cx="4.5" cy="4.5" r="1.4" />
              <circle cx="11.5" cy="4.5" r="1.4" />
              <circle cx="4.5" cy="11.5" r="1.4" />
              <circle cx="11.5" cy="11.5" r="1.4" />
            </svg>
          </span>
          <h2 className="text-[12.5px] font-medium tracking-tight text-zinc-100">Data Overview</h2>
        </div>
        <button
          type="button"
          onClick={() => setShowInfo((prev) => !prev)}
          title="Live plant metrics synced via external telemetry ingest"
          className="flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </div>

      {showInfo && (
        <p className="mb-1.5 shrink-0 rounded-lg border border-white/[0.06] bg-[#0e1416] px-2.5 py-1 text-[10.5px] leading-relaxed text-zinc-400">
          Real-time plant utility &amp; shift aggregates synced from external SCADA ingest.
        </p>
      )}

      <div className="flex flex-1 flex-col gap-1.5">
        {rows.map((row) => {
          const Icon = row.icon;
          const isActive = highlightedMetric === row.key;
          const detailText =
            row.key === 'hours'
              ? overview.totalDevices === 0 && overview.workingHours === 0
                ? 'Awaiting external ingest'
                : `Last sync ${new Date(overview.updatedAt).toLocaleTimeString()}`
              : row.key === 'steam'
                ? `Boiler output ${overview.steamQuantity.toFixed(2)} T`
                : row.key === 'staff'
                  ? overview.staffTotal > 0
                    ? `${Math.round((overview.staffActive / overview.staffTotal) * 100)}% shift attendance`
                    : 'Awaiting staff telemetry'
                  : overview.voltageMax > 0
                    ? `${Math.round((overview.voltageCurrent / overview.voltageMax) * 100)}% bus load`
                    : 'Awaiting voltage telemetry';

          return (
            <div
              key={row.key}
              className={`rounded-[8px] border px-2.5 py-1.5 transition-colors lg:flex lg:flex-1 lg:flex-col lg:justify-center ${
                isActive
                  ? 'border-[#5ce026]/50 bg-[#1d2825]'
                  : 'border-white/[0.05] bg-[#1a2224]/90 hover:border-white/[0.1]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#3a4b4f]/70 bg-[#11181a]">
                    <span
                      className="absolute inset-0 rounded-full border-t border-l border-[#6e8d91]/60"
                      aria-hidden="true"
                    />
                    <Icon className="h-3.5 w-3.5 text-zinc-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[10px] leading-tight text-zinc-400">
                      {row.label}
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1">
                      <span className="font-mono-tabular text-[13px] font-semibold leading-none text-white">
                        {row.value}
                      </span>
                      <span className="text-[10px] text-zinc-400">{row.unit}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectMetric(isActive ? null : row.key)}
                  aria-label={`Inspect ${row.label}`}
                  title={`Inspect ${row.label}`}
                  className={`ml-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors ${
                    isActive
                      ? 'text-[#5ce026]'
                      : 'text-zinc-300/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                </button>
              </div>
              {isActive && (
                <div className="font-mono-tabular mt-1.5 border-t border-white/[0.06] pt-1 text-[10px] text-[#9ff772]">
                  {detailText}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
