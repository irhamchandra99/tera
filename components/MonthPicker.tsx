/** Month selector: previous / next buttons and a month input. Display only. */
import { T } from "@/lib/text";

export interface MonthPickerProps {
  period: string;
  label: string;
  onChange: (period: string) => void;
  onPrevious: () => void;
  onNext: () => void;
}

export function MonthPicker({ period, label, onChange, onPrevious, onNext }: MonthPickerProps) {
  return (
    <div className="month-picker" data-testid="month-picker">
      <button type="button" onClick={onPrevious} aria-label={T.month.previous} data-testid="month-previous">
        ‹
      </button>
      {/* Tampil: "Bulan Desember 2026". Input bulan disembunyikan secara visual (sr-only) tetapi tetap
          bisa difokus dengan keyboard; cincin fokus muncul di label lewat :has(input:focus-visible). */}
      <label className="month-field">
        {T.month.label}
        <span className="month-label" data-testid="month-label" aria-live="polite">
          {label}
        </span>
        <input
          className="sr-only"
          type="month"
          value={period}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          data-testid="month-input"
        />
      </label>
      <button type="button" onClick={onNext} aria-label={T.month.next} data-testid="month-next">
        ›
      </button>
    </div>
  );
}
