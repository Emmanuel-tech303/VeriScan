interface VeriScanLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function VeriScanLogo({
  size = "md",
  className = "",
}: VeriScanLogoProps) {
  const dims = {
    sm: "h-6 w-6",
    md: "h-9 w-9",
    lg: "h-11 w-11",
  }[size];

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${dims} shrink-0 ${className}`}
    >
      {/* Matte Obsidian Squircle */}
      <rect width="40" height="40" rx="11" fill="#141413" />
      <rect
        x="0.75"
        y="0.75"
        width="38.5"
        height="38.5"
        rx="10.25"
        stroke="white"
        strokeOpacity="0.14"
        strokeWidth="1.5"
      />

      {/* Precision Viewfinder Corner Brackets */}
      <path
        d="M10.5 15V12C10.5 11.17 11.17 10.5 12 10.5H15"
        stroke="#F4F3EE"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M29.5 15V12C29.5 11.17 28.83 10.5 28 10.5H25"
        stroke="#F4F3EE"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M10.5 25V28C10.5 28.83 11.17 29.5 12 29.5H15"
        stroke="#F4F3EE"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M29.5 25V28C29.5 28.83 28.83 29.5 28 29.5H25"
        stroke="#F4F3EE"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Bold Signal Vermilion 'V' Verify Mark */}
      <path
        d="M14.5 19.8L18.4 24L26 15.8"
        stroke="#FF4D00"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
