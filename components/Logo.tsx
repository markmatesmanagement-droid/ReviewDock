export function LogoMark({ size = 32 }: { size?: number }) {
  return <img src="/logo.svg" alt="" width={size} height={size} style={{ display: 'block', borderRadius: size * 0.23 }} />;
}

export function LogoFull({ size = 44 }: { size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 14 }}>
      <LogoMark size={size} />
      <span style={{ fontSize: size * 0.6, fontWeight: 800, letterSpacing: '-0.02em', color: '#0f172a' }}>
        Review<span style={{ color: '#2563eb' }}>Dock</span>
      </span>
    </div>
  );
}
