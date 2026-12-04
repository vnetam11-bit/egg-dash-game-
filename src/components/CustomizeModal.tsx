import { Check, X } from 'lucide-react';
import { EGG_COLOR_LIST, EGG_COLORS, EggColorId } from '../game/eggColors';

interface CustomizeModalProps {
  selectedColor: EggColorId;
  onSelectColor: (color: EggColorId) => void;
  onClose: () => void;
}

export function CustomizeModal({ selectedColor, onSelectColor, onClose }: CustomizeModalProps) {
  const activeTheme = EGG_COLORS[selectedColor];

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-[#18223e]/45 p-5 backdrop-blur-[3px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-egg-title"
    >
      <div
        className="relative w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-6 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customize popup"
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-[#2b2d42] bg-slate-100 text-[#2b2d42] transition-colors hover:bg-slate-200"
        >
          <X className="h-5 w-5" strokeWidth={2.75} />
        </button>

        <p className="text-xs font-bold tracking-wider text-slate-500">EGG STYLE</p>
        <h2 id="customize-egg-title" className="font-display mt-1 text-3xl font-bold text-[#2b2d42]">
          Customize Egg
        </h2>

        {/* Live Cute Egg Preview */}
        <div className="mx-auto mt-4 flex h-28 w-28 items-center justify-center rounded-3xl border-[3px] border-[#2b2d42] bg-[#e7f5ff]">
          <svg viewBox="-34 -56 68 62" className="h-24 w-24 overflow-visible" aria-hidden="true">
            {/* Ground shadow */}
            <ellipse cx="0" cy="2" rx="18" ry="4.5" fill="rgba(43, 45, 66, 0.2)" />
            {/* Little feet */}
            <ellipse
              cx="-8"
              cy="-3"
              rx="7"
              ry="4.8"
              fill={activeTheme.feet}
              stroke="#2b2d42"
              strokeWidth="3"
            />
            <ellipse
              cx="8"
              cy="-3"
              rx="7"
              ry="4.8"
              fill={activeTheme.feet}
              stroke="#2b2d42"
              strokeWidth="3"
            />
            {/* Egg body */}
            <path
              d="M 0 -47 C 18 -47, 22 -24, 21 -14 C 20 -4, 12 -2, 0 -2 C -12 -2, -20 -4, -21 -14 C -22 -24, -18 -47, 0 -47 Z"
              fill={activeTheme.body}
              stroke="#2b2d42"
              strokeWidth="3.5"
            />
            {/* Glossy shell highlight */}
            <ellipse
              cx="-7"
              cy="-33"
              rx="5"
              ry="9"
              transform="rotate(-20 -7 -33)"
              fill={activeTheme.highlight}
            />
            {/* Rosy cheeks */}
            <ellipse cx="-10" cy="-18" rx="4" ry="2.6" fill={activeTheme.cheeks} />
            <ellipse cx="10" cy="-18" rx="4" ry="2.6" fill={activeTheme.cheeks} />
            {/* Eyes */}
            <circle cx="-6" cy="-23" r="3.2" fill="#2b2d42" />
            <circle cx="6" cy="-23" r="3.2" fill="#2b2d42" />
            <circle cx="-7" cy="-24.3" r="1.1" fill="#ffffff" />
            <circle cx="5" cy="-24.3" r="1.1" fill="#ffffff" />
            {/* Smile */}
            <path
              d="M -5 -18 Q 0 -13 5 -18"
              fill="none"
              stroke="#2b2d42"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* 4 Color Options: White, Pink, Blue, Gold */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          {EGG_COLOR_LIST.map((option) => {
            const isSelected = option.id === selectedColor;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSelectColor(option.id)}
                aria-pressed={isSelected}
                className={`flex cursor-pointer items-center justify-between rounded-2xl border-[3px] px-3.5 py-2.5 text-left transition-transform active:translate-y-0.5 ${
                  isSelected
                    ? 'border-[#2b2d42] bg-[#fff9db] shadow-[0_4px_0_#2b2d42]'
                    : 'border-slate-300 bg-slate-50 hover:border-[#2b2d42] hover:bg-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className="h-7 w-7 shrink-0 rounded-full border-[2.5px] border-[#2b2d42]"
                    style={{ backgroundColor: option.body }}
                  />
                  <span className="font-display text-base font-bold text-[#2b2d42]">
                    {option.label}
                  </span>
                </span>
                {isSelected && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2b2d42] text-white">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="font-display mt-5 w-full cursor-pointer whitespace-nowrap rounded-2xl border-4 border-[#2b2d42] bg-[#ffd43b] px-6 py-3 text-lg font-bold text-[#2b2d42] shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#ffdf5e] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
        >
          Done
        </button>
      </div>
    </div>
  );
}
