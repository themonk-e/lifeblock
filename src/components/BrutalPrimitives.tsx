import React from 'react';
import { TrackingCategory } from '../core/types';

export function CategoryBadge({ category }: { category: TrackingCategory | 'LUNCH' | 'BUFFER' }) {
  const styles: Record<string, string> = {
    FOCUS: 'bg-focus text-ink',
    WALK: 'bg-walk text-ink',
    LUNCH: 'bg-break text-ink',
    BUFFER: 'bg-muted text-ink',
  };

  return (
    <span
      className={`inline-block border-2 border-ink px-2 py-0.5 text-[11px] font-black uppercase tracking-wider ${styles[category] ?? 'bg-white'}`}
    >
      {category}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  sublabel,
  tone = 'surface',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: 'surface' | 'focus' | 'walk' | 'break' | 'interrupted' | 'primary';
}) {
  const toneClass: Record<string, string> = {
    surface: 'bg-white text-ink',
    focus: 'bg-focus text-ink',
    walk: 'bg-walk text-ink',
    break: 'bg-break text-ink',
    interrupted: 'bg-interrupted text-ink',
    primary: 'bg-primary text-white',
  };

  return (
    <div className={`brutal-card p-3 sm:p-4 ${toneClass[tone]}`}>
      <div className="text-[11px] font-black uppercase tracking-wider opacity-80">
        {label}
      </div>
      <div className="mt-1 text-2xl sm:text-3xl font-black tabular-nums leading-none">
        {value}
      </div>
      {sublabel && (
        <div className="mt-1.5 text-xs font-bold opacity-75 tabular-nums">{sublabel}</div>
      )}
    </div>
  );
}

export function BrutalButton({
  children,
  onClick,
  variant = 'default',
  disabled = false,
  type = 'button',
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'focus' | 'walk' | 'interrupted';
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}) {
  const variants: Record<string, string> = {
    default: 'bg-white text-ink hover:bg-muted',
    primary: 'bg-primary text-white hover:opacity-95',
    focus: 'bg-focus text-ink hover:opacity-95',
    walk: 'bg-walk text-ink hover:opacity-95',
    interrupted: 'bg-interrupted text-ink hover:opacity-95',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`brutal-btn px-3 py-2 text-xs sm:text-sm font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
