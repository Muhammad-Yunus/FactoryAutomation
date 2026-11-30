import { Crosshair, Info, MapPin, Minus, Plus } from 'lucide-react';
import { useState } from 'react';

interface MiniMapCardProps {
  selectedZone: string | null;
  onSelectZone: (zone: string | null) => void;
}

export function MiniMapCard({ selectedZone, onSelectZone }: MiniMapCardProps) {
  const [zoom, setZoom] = useState(1);
  const [showInfo, setShowInfo] = useState(false);

  const zones = [
    { id: 'Line/ 3', label: 'Line/ 3', x: 64, y: 66 },
    { id: 'Line/ 4', label: 'Line/ 4', x: 118, y: 50 },
    { id: 'M/ 7', label: 'M/ 7', x: 112, y: 122 },
    { id: 'M/ 8', label: 'M/ 8', x: 170, y: 114 },
  ];

  return (
    <section className="flex flex-col rounded-xl border border-white/[0.08] bg-[#141b1d]/90 p-2.5 shadow-lg lg:flex-[1.15_1_0%] lg:p-3">
      <div className="mb-2 flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-[5px] bg-[#5ce026] text-[#091206]">
            <MapPin className="h-3.5 w-3.5 stroke-[2.4]" />
          </span>
          <h2 className="text-[12.5px] font-medium tracking-tight text-zinc-100">Map</h2>
        </div>
        <button
          type="button"
          onClick={() => setShowInfo((prev) => !prev)}
          title="Click floor zone to filter 3D production lines"
          className="flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </div>

      {showInfo && (
        <p className="mb-1.5 shrink-0 rounded-lg border border-white/[0.06] bg-[#0e1416] px-2.5 py-1 text-[10.5px] text-zinc-400">
          Select zone M/ 7, M/ 8, Line/ 3, or Line/ 4 to isolate matching robots in 3D view.
        </p>
      )}

      <div className="relative h-[132px] min-h-[120px] flex-1 overflow-hidden rounded-[9px] border border-white/[0.06] bg-[#192123]">
        <svg
          viewBox="0 0 220 150"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full select-none transition-transform duration-200"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        >
          <defs>
            <linearGradient id="m7Glow" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#65e628" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#379e14" stopOpacity="0.35" />
            </linearGradient>
          </defs>

          {/* Isometric Floor Grid Lines */}
          <g stroke="#2a3538" strokeWidth="1">
            <line x1="-40" y1="74" x2="210" y2="-32" />
            <line x1="-25" y1="106" x2="250" y2="-12" />
            <line x1="-5" y1="141" x2="275" y2="20" />
            <line x1="25" y1="173" x2="295" y2="55" />

            <line x1="-10" y1="-12" x2="175" y2="192" />
            <line x1="45" y1="-32" x2="230" y2="172" />
            <line x1="100" y1="-48" x2="280" y2="148" />
          </g>

          {/* Dark Bay Pads */}
          <polygon
            points="35,76 80,55 110,88 65,109"
            fill="#232c2f"
            stroke="#313d41"
            strokeWidth="0.8"
            className="cursor-pointer transition-opacity hover:opacity-90"
            onClick={() => onSelectZone(selectedZone === 'Line/ 3' ? null : 'Line/ 3')}
          />
          <polygon
            points="92,50 138,29 168,62 122,83"
            fill="#232c2f"
            stroke="#313d41"
            strokeWidth="0.8"
            className="cursor-pointer transition-opacity hover:opacity-90"
            onClick={() => onSelectZone(selectedZone === 'Line/ 4' ? null : 'Line/ 4')}
          />

          {/* Highlighted Active M/7 Green Dashed Zone */}
          <g
            className="cursor-pointer"
            onClick={() => onSelectZone(selectedZone === 'M/ 7' ? null : 'M/ 7')}
          >
            <polygon
              points="76,94 114,76 146,118 108,136"
              fill="url(#m7Glow)"
              stroke={selectedZone === 'M/ 7' ? '#a5ff75' : '#6ae82e'}
              strokeWidth={selectedZone === 'M/ 7' ? '2' : '1.4'}
              strokeDasharray="3.5 2.5"
            />
            {/* Corner ticks */}
            <circle cx="76" cy="94" r="1.5" fill="#9aff68" />
            <circle cx="114" cy="76" r="1.5" fill="#9aff68" />
            <circle cx="146" cy="118" r="1.5" fill="#9aff68" />
            <circle cx="108" cy="136" r="1.5" fill="#9aff68" />
          </g>

          {/* M/ 8 Neighboring Zone */}
          <polygon
            points="146,108 184,90 212,126 174,144"
            fill={selectedZone === 'M/ 8' ? '#2c3d35' : '#212a2d'}
            stroke={selectedZone === 'M/ 8' ? '#6ae82e' : '#313d41'}
            strokeWidth="0.9"
            className="cursor-pointer"
            onClick={() => onSelectZone(selectedZone === 'M/ 8' ? null : 'M/ 8')}
          />

          {/* Zone Labels */}
          {zones.map((z) => {
            const active = selectedZone === z.id;
            return (
              <g
                key={z.id}
                className="cursor-pointer"
                onClick={() => onSelectZone(active ? null : z.id)}
              >
                <text
                  x={z.x}
                  y={z.y}
                  textAnchor="middle"
                  className="font-mono-tabular text-[8px] font-medium"
                  fill={active ? '#86ff4d' : z.id === 'M/ 7' ? '#ffffff' : '#9aa6a8'}
                >
                  {z.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Bottom-right Map Zoom & Center Controls */}
        <div className="absolute right-1.5 bottom-1.5 flex flex-col overflow-hidden rounded-md border border-white/10 bg-[#12181a]/95">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in mini map"
            className="flex h-5 w-5 items-center justify-center border-b border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out mini map"
            className="flex h-5 w-5 items-center justify-center border-b border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              onSelectZone(null);
            }}
            aria-label="Reset mini map"
            className="flex h-5 w-5 items-center justify-center text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <Crosshair className="h-3 w-3" />
          </button>
        </div>
      </div>
    </section>
  );
}
