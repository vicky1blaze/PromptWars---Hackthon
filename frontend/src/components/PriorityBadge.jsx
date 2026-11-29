const PRIORITY_STYLES = {
  CRITICAL: {
    label: 'Critical',
    symbol: '!',
    classes: 'border-red-300 bg-red-50 text-red-900'
  },
  HIGH: {
    label: 'High',
    symbol: '▲',
    classes: 'border-amber-300 bg-amber-50 text-amber-900'
  },
  MEDIUM: {
    label: 'Medium',
    symbol: '◆',
    classes: 'border-sky-300 bg-sky-50 text-sky-900'
  },
  LOW: {
    label: 'Low / Normal',
    symbol: '✓',
    classes: 'border-emerald-300 bg-emerald-50 text-emerald-900'
  }
};

export function PriorityBadge({ priority }) {
  const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES.LOW;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.classes}`}
    >
      <span aria-hidden="true">{style.symbol}</span>
      <span>{style.label}</span>
    </span>
  );
}
