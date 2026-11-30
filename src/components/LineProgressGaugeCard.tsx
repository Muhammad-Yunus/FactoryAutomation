import { Hourglass, Info, MoreVertical } from 'lucide-react';
import { useState } from 'react';

interface LineProgressGaugeCardProps {
  title: string;
  completed: number;
  planned: number;
  menuMode?: 'info' | 'dots';
  onInspectLine?: () => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return ['M', start.x, start.y, 'A', r, r, 0, largeArcFlag, 0, end.x, end.y].join(' ');
}

export function LineProgressGaugeCard({
  title,
  completed,
  planned,
  menuMode = 'info',
  onInspectLine,
}: LineProgressGaugeCardProps) {
  const [showTip, setShowTip] = useState(false);

  // Arc sweeps from -110 deg (bottom-left) to +110 deg (bottom-right), total 220 deg
  const startDeg = -110;
  const endDeg = 110;
  const sweepDeg = endDeg - startDeg;

  const maxScale = Math.max(planned * 1.15, completed * 1.15, 1);
  const completedRatio = Math.min(1, Math.max(0, completed / maxScale));
  const plannedRatio = Math.min(1, Math.max(completedRatio, planned / maxScale));

  const completedEndDeg = startDeg + sweepDeg * completedRatio;
  const plannedEndDeg = startDeg + sweepDeg * plannedRatio;

  const cx = 100;
  const cy = 78;
  const radius = 56;

  const trackPath = describeArc(cx, cy, radius, startDeg, endDeg);
  const plannedPath = describeArc(cx, cy, radius, completedEndDeg, plannedEndDeg);
  const completedPath = describeArc(cx, cy, radius, startDeg, completedEndDeg);

  // Orange pointer marker positioned along the planned target angle
  const markerPos = polarToCartesian(cx, cy, radius + 9, plannedEndDeg);
  const markerAngle = plannedEndDeg;

  return (
    <section className="flex flex-col rounded-xl border border-white/[0.08] bg-[#141b1d]/90 p-2.5 shadow-lg lg:flex-1 lg:p-3">
      <div className="mb-1 flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2">
          <Hourglass className="h-3.5 w-3.5 text-zinc-400" />
          <h2 className="text-[12.5px] font-medium tracking-tight text-zinc-200">{title}</h2>
        </div>
        <button
          type="button"
          onClick={() => {
            if (onInspectLine) onInspectLine();
            else setShowTip((v) => !v);
          }}
          aria-label={`${title} options`}
          className="flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          {menuMode === 'dots' ? (
            <MoreVertical className="h-3.5 w-3.5" />
          ) : (
            <Info className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {showTip && (
        <p className="mb-1 shrink-0 text-[10px] text-zinc-400">
          Live shift unit output vs planned batch target.
        </p>
      )}

      <div className="relative flex flex-1 flex-col items-center justify-center">
        <svg
          viewBox="0 0 200 118"
          className="h-[96px] w-full max-w-[210px] overflow-visible lg:h-[clamp(96px,11.5vh,132px)]"
        >
          <defs>
            <linearGradient id={`grad-${title.replace(/\s+/g, '')}`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#46b81c" />
              <stop offset="100%" stopColor="#7bf538" />
            </linearGradient>
          </defs>

          {/* Base Track */}
          <path
            d={trackPath}
            fill="none"
            stroke="#2a3336"
            strokeWidth="8"
            strokeLinecap="round"
          />

          {/* Thin Orange Planned Arc */}
          {planned > completed && (
            <path
              d={plannedPath}
              fill="none"
              stroke="#d97724"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}

          {/* Thick Green Completed Arc */}
          {completed > 0 && (
            <path
              d={completedPath}
              fill="none"
              stroke={`url(#grad-${title.replace(/\s+/g, '')})`}
              strokeWidth="10"
              strokeLinecap="round"
            />
          )}

          {/* Orange Target Triangle Marker */}
          {planned > 0 && (
            <g transform={`translate(${markerPos.x}, ${markerPos.y}) rotate(${markerAngle})`}>
              <polygon
                points="-4.5,-6 4.5,-6 0,2"
                fill="#e07b24"
                stroke="#ffffff"
                strokeWidth="0.9"
              />
            </g>
          )}

          {/* Center Numeric Readout */}
          <text
            x={cx - 6}
            y={cy + 8}
            textAnchor="end"
            className="font-mono-tabular text-[28px] font-medium"
            fill="#ffffff"
          >
            {completed}
          </text>
          <text
            x={cx - 1}
            y={cy - 1}
            textAnchor="start"
            className="font-mono-tabular text-[12px]"
            fill="#8b9698"
          >
            / {planned}
          </text>
        </svg>

        <div className="-mt-2 flex items-center justify-center gap-4 text-[10.5px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-1.5 rounded-[1px] bg-[#62df27]" />
            Completed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-1.5 rounded-[1px] bg-[#e07b24]" />
            Planed
          </span>
        </div>
      </div>
    </section>
  );
}
