interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 26 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="6" fill="#123D2C" />
      <path
        d="M8.5 16.5C8.5 12.3579 11.8579 9 16 9H20V13C20 17.1421 16.6421 20.5 12.5 20.5H8.5V16.5Z"
        fill="#B8D986"
      />
      <circle cx="13.5" cy="14.5" r="2.25" fill="#123D2C" />
    </svg>
  );
}
