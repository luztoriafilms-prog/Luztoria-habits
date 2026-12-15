import logoUrl from '../../assets/luztoria-logo.webp';

export function Logo({ height = 28, className }: { height?: number; className?: string }) {
  return (
    <img
      src={logoUrl}
      alt="Luztoria"
      height={height}
      style={{ height, width: 'auto', display: 'block' }}
      className={className}
      draggable={false}
    />
  );
}
