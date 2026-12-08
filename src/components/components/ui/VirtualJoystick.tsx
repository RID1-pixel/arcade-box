import React, { useRef, useState } from 'react';
import { Gamepad2, Navigation } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export interface JoystickVector {
  x: number; // -1 .. 1
  y: number; // -1 .. 1
}

interface VirtualJoystickProps {
  onChange: (vec: JoystickVector) => void;
  size?: number;
  label?: string;
  axis?: 'both' | 'horizontal';
  className?: string;
}

export function VirtualJoystick({
  onChange,
  size = 112,
  label = 'Move',
  axis = 'both',
  className = '',
}: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<JoystickVector>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const maxDist = size * 0.34;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = axis === 'horizontal' ? 0 : clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > maxDist) {
      dx = (dx / dist) * maxDist;
      dy = (dy / dist) * maxDist;
    }

    const nx = dx / maxDist;
    const ny = axis === 'horizontal' ? 0 : dy / maxDist;
    const mag = Math.hypot(nx, ny);
    const dead = 0.14;

    setKnob({ x: dx, y: dy });
    if (mag < dead) {
      onChange({ x: 0, y: 0 });
    } else {
      onChange({ x: nx, y: ny });
    }
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onChange({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    resetStick();
  };

  const knobSize = Math.round(size * 0.42);

  return (
    <div className={`flex flex-col items-center gap-1 select-none ${className}`}>
      <div
        ref={baseRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        style={{ width: size, height: axis === 'horizontal' ? Math.round(size * 0.56) : size }}
        className={`relative touch-none rounded-full border-2 flex items-center justify-center transition-colors ${
          active
            ? 'bg-blue-600/20 border-blue-500 shadow-lg shadow-blue-600/20'
            : 'bg-white/90 dark:bg-[#0D1426] border-slate-300 dark:border-slate-700 shadow-md'
        }`}
        role="slider"
        aria-label={label}
        aria-valuetext={`${Math.round(knob.x)}, ${Math.round(knob.y)}`}
      >
        {/* Crosshair guides */}
        <span className="absolute inset-x-3 h-px bg-slate-300/60 dark:bg-slate-700/70 pointer-events-none" />
        {axis === 'both' && (
          <span className="absolute inset-y-3 w-px bg-slate-300/60 dark:bg-slate-700/70 pointer-events-none" />
        )}

        {/* Thumb Stick */}
        <div
          style={{
            width: knobSize,
            height: knobSize,
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
          className={`rounded-full pointer-events-none transition-shadow flex items-center justify-center ${
            active
              ? 'bg-blue-500 shadow-lg shadow-blue-500/40 ring-4 ring-blue-400/30'
              : 'bg-blue-600 dark:bg-blue-500 shadow-md'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-white/80" />
        </div>
      </div>
      {label && (
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </span>
      )}
    </div>
  );
}

export function ControlModeToggle({ compact = false }: { compact?: boolean }) {
  const { settings, setControlMode } = useApp();
  const isJoy = settings.controlMode === 'joystick';

  return (
    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800">
      <button
        type="button"
        onClick={() => setControlMode('joystick')}
        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
          isJoy
            ? 'bg-blue-600 text-white shadow-sm'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
        }`}
        aria-pressed={isJoy}
      >
        <Gamepad2 className="w-3.5 h-3.5" />
        {!compact && <span>Joystick</span>}
      </button>
      <button
        type="button"
        onClick={() => setControlMode('dpad')}
        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
          !isJoy
            ? 'bg-blue-600 text-white shadow-sm'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
        }`}
        aria-pressed={!isJoy}
      >
        <Navigation className="w-3.5 h-3.5" />
        {!compact && <span>Arrows</span>}
      </button>
    </div>
  );
}
