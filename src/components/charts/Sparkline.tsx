/** Línea chiquita para ver hacia dónde va algo. Con un solo punto, solo el punto. */
export function Sparkline({ values, color = 'var(--gold)', height = 34, label }: { values: number[]; color?: string; height?: number; label?: string }) {
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [values.length === 1 ? 50 : (i / (values.length - 1)) * 96 + 2, 30 - ((v - min) / span) * 26 + (max === min ? -13 : 0)]);
  const last = pts.at(-1)!;
  return (
    <svg className="spark" viewBox="0 0 100 34" preserveAspectRatio="none" style={{ height }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {pts.length > 1 && (
        <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      )}
      <circle cx={last[0]} cy={last[1]} r="3" fill={color} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
