import { useState } from 'react';
import { Button, Input } from '../ui';

export type DateRange = {
  from: string | null; // ISO date string (YYYY-MM-DD)
  to: string | null;
};

export type DateRangePickerProps = {
  value: DateRange;
  onChange: (value: DateRange) => void;
  label?: string;
  minDate?: string;
  maxDate?: string;
};

const PRESETS = [
  { label: 'Last 7 days', days: 7 },
  { label: 'Last 30 days', days: 30 },
  { label: 'Last 90 days', days: 90 },
  { label: 'This month', days: null, type: 'month' as const },
  { label: 'Last month', days: null, type: 'lastMonth' as const },
  { label: 'This year', days: null, type: 'year' as const },
];

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function startOfYear(date: Date): Date {
  return new Date(date.getFullYear(), 0, 1);
}

function formatISO(date: Date): string {
  return date.toISOString().split('T')[0];
}

export function DateRangePicker({
  value,
  onChange,
  label = 'Date range',
  minDate,
  maxDate,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [customFrom, setCustomFrom] = useState(value.from ?? '');
  const [customTo, setCustomTo] = useState(value.to ?? '');

  function applyPreset(preset: typeof PRESETS[0]) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let from: Date, to: Date;

    if (preset.type === 'month') {
      from = startOfMonth(today);
      to = endOfMonth(today);
    } else if (preset.type === 'lastMonth') {
      const firstThisMonth = startOfMonth(today);
      const lastLastMonth = new Date(firstThisMonth.getTime() - 1);
      from = startOfMonth(lastLastMonth);
      to = endOfMonth(lastLastMonth);
    } else if (preset.type === 'year') {
      from = startOfYear(today);
      to = today;
    } else {
      to = today;
      from = addDays(today, -preset.days!);
    }

    const fromStr = formatISO(from);
    const toStr = formatISO(to);
    setCustomFrom(fromStr);
    setCustomTo(toStr);
    onChange({ from: fromStr, to: toStr });
    setOpen(false);
  }

  function handleCustomChange() {
    if (customFrom && customTo) {
      onChange({ from: customFrom, to: customTo });
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <label className="text-label-m text-ink">{label}</label>
      <Button
        variant="secondary"
        className="w-full justify-between"
        onClick={() => setOpen(!open)}
      >
        <span>
          {value.from && value.to
            ? `${value.from} – ${value.to}`
            : 'Select range'}
        </span>
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="fixed z-50 mt-2 w-72 bg-surface rounded-lg border border-line shadow-xl p-4 animate-in fade-in-0 duration-150">
            <p className="text-label-s font-medium mb-3">Quick select</p>
            <div className="flex flex-col gap-1.5 mb-4">
              {PRESETS.map((preset) => (
                <Button
                  key={preset.label}
                  variant="ghost"
                  className="justify-start"
                  onClick={() => applyPreset(preset)}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
            <hr className="border-line mb-3" />
            <p className="text-label-s font-medium mb-3">Custom range</p>
            <div className="space-y-2">
              <Input
                label="From"
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                min={minDate}
                max={maxDate ?? value.to ?? undefined}
              />
              <Input
                label="To"
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                min={value.from ?? minDate}
                max={maxDate}
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
                <Button size="sm" onClick={handleCustomChange} disabled={!customFrom || !customTo}>
                  Apply
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}