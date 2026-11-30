import { ArrowUpRight, BookOpen, Check, Cpu, Settings } from 'lucide-react';
import type { FactoryOverviewData, StationStatus } from '../types/factory';

interface DevicesSummaryCardProps {
  overview: FactoryOverviewData;
  activeFilter: StationStatus | 'all';
  onFilterChange: (status: StationStatus | 'all') => void;
}

export function DevicesSummaryCard({
  overview,
  activeFilter,
  onFilterChange,
}: DevicesSummaryCardProps) {
  return (
    <div className="w-full max-w-[320px] overflow-hidden rounded-xl border border-white/[0.1] bg-[#131a1c]/90 shadow-2xl">
      {/* Row 1: Total Number of Devices */}
      <button
        type="button"
        onClick={() => onFilterChange('all')}
        className={`flex w-full items-end justify-between border-b border-white/[0.08] px-3.5 py-2.5 text-left transition-colors ${
          activeFilter === 'all' ? 'bg-white/[0.03]' : 'hover:bg-white/[0.04]'
        }`}
      >
        <div>
          <div className="flex items-center gap-2 text-[11.5px] text-zinc-300">
            <span>Total Number of Devices</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-[26px] font-medium leading-none text-white">
              {overview.totalDevices}
            </span>
            <span className="text-[11px] text-zinc-400">Devices</span>
          </div>
        </div>
        <div className="flex flex-col items-end justify-between gap-2">
          <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
          <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-[#5ce026]/80 bg-[#0d1512]">
            <Cpu className="h-4 w-4 text-[#63e62b]" />
          </div>
        </div>
      </button>

      {/* Row 2: Working | Under Repair */}
      <div className="grid grid-cols-2 border-b border-white/[0.08]">
        <button
          type="button"
          onClick={() => onFilterChange(activeFilter === 'working' ? 'all' : 'working')}
          className={`flex items-end justify-between border-r border-white/[0.08] px-3.5 py-2.5 text-left transition-colors ${
            activeFilter === 'working' ? 'bg-[#38bdf8]/10' : 'hover:bg-white/[0.04]'
          }`}
        >
          <div>
            <div className="text-[11.5px] text-zinc-300">Working</div>
            <div className="mt-1.5 flex items-baseline gap-1">
              <span className="font-mono-tabular text-[22px] font-medium leading-none text-white">
                {overview.workingDevices}
              </span>
              <span className="text-[10.5px] text-zinc-400">Devices</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
            <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#38bdf8]/70 text-[#38bdf8]">
              <Check className="h-3 w-3 stroke-[2.5]" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onFilterChange(activeFilter === 'under_repair' ? 'all' : 'under_repair')
          }
          className={`flex items-end justify-between px-3.5 py-2.5 text-left transition-colors ${
            activeFilter === 'under_repair' ? 'bg-[#e67e22]/15' : 'hover:bg-white/[0.04]'
          }`}
        >
          <div>
            <div className="text-[11.5px] text-zinc-300">Under Repair</div>
            <div className="mt-1.5 flex items-baseline gap-1">
              <span className="font-mono-tabular text-[22px] font-medium leading-none text-white">
                {overview.underRepairDevices}
              </span>
              <span className="text-[10.5px] text-zinc-400">Devices</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
            <Settings className="h-4.5 w-4.5 text-[#e68a2e]" />
          </div>
        </button>
      </div>

      {/* Row 3: To be repaired */}
      <button
        type="button"
        onClick={() =>
          onFilterChange(activeFilter === 'to_be_repaired' ? 'all' : 'to_be_repaired')
        }
        className={`flex w-full items-end justify-between px-3.5 py-2.5 text-left transition-colors ${
          activeFilter === 'to_be_repaired' ? 'bg-[#a3e635]/10' : 'hover:bg-white/[0.04]'
        }`}
      >
        <div>
          <div className="text-[11.5px] text-zinc-300">To be repaired</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-[22px] font-medium leading-none text-white">
              {overview.toBeRepairedDevices}
            </span>
            <span className="text-[10.5px] text-zinc-400">Devices</span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
          <BookOpen className="h-4.5 w-4.5 text-[#a3d929]" />
        </div>
      </button>
    </div>
  );
}
