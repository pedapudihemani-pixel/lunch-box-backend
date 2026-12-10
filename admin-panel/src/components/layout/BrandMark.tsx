/** Lunch Box Vizag official circular logo mark. */
export function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <span
      className="brand-mark"
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        overflow: 'hidden',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff',
        border: '2px solid rgba(255, 255, 255, 0.9)',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.18)',
        flexShrink: 0,
      }}
    >
      <img
        src="/logo.jpg"
        alt="Lunch Box Vizag"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: 'scale(1.24)',
          display: 'block',
        }}
      />
    </span>
  );
}
