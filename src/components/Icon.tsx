interface IconProps {
  /** SVG path from @mdi/js */
  path: string;
  /** Multiple of the standard 1.5rem icon size */
  size: number;
  className?: string;
}

export default function Icon({ path, size, className }: IconProps) {
  const length = `${size * 1.5}rem`;
  return (
    <svg viewBox="0 0 24 24" style={{ width: length, height: length }} role="presentation" className={className}>
      <path d={path} style={{ fill: "currentColor" }} />
    </svg>
  );
}
