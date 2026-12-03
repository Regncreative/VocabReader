import type { SVGProps } from "react";

/**
 * Uygulamanın kullandığı küçük ikon seti (ek bağımlılık yerine satır içi SVG).
 * 16px ızgara, 1.5 çizgi kalınlığı, currentColor.
 */
type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 16, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function DashboardIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="2" y="2" width="5" height="5" rx="1" />
      <rect x="9" y="2" width="5" height="5" rx="1" />
      <rect x="2" y="9" width="5" height="5" rx="1" />
      <rect x="9" y="9" width="5" height="5" rx="1" />
    </Icon>
  );
}

export function LibraryIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M3 2.5h7.5L13 5v8.5H3z" />
      <path d="M10.5 2.5V5H13" />
      <path d="M5.5 8h5M5.5 10.5h3.5" />
    </Icon>
  );
}

export function VocabularyIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M2.5 12.5 5.5 3.5l3 9" />
      <path d="M3.5 9.5h4" />
      <path d="M10 6.5h3.5M10 9.5h3.5M10 12.5h3.5" />
    </Icon>
  );
}

export function LearningIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="2.5" y="4.5" width="9" height="9" rx="1" />
      <path d="M5 2.5h7.5a1 1 0 0 1 1 1V11" />
    </Icon>
  );
}

export function StatisticsIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M2.5 13.5h11" />
      <path d="M4.5 11V8M8 11V4M11.5 11V6.5" />
    </Icon>
  );
}

export function SettingsIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="8" cy="8" r="2" />
      <path d="M8 1.75v1.5M8 12.75v1.5M14.25 8h-1.5M3.25 8h-1.5M12.42 3.58l-1.06 1.06M4.64 11.36l-1.06 1.06M12.42 12.42l-1.06-1.06M4.64 4.64 3.58 3.58" />
    </Icon>
  );
}

export function PanelRightIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M10 2.5v11" />
    </Icon>
  );
}

export function CloseIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </Icon>
  );
}

export function BookOpenIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M8 4.5C6.5 3.3 4.5 3 2 3v9.5c2.5 0 4.5.3 6 1.5 1.5-1.2 3.5-1.5 6-1.5V3c-2.5 0-4.5.3-6 1.5z" />
      <path d="M8 4.5V14" />
    </Icon>
  );
}

export function DatabaseIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <ellipse cx="8" cy="3.75" rx="5" ry="1.75" />
      <path d="M3 3.75v8.5c0 .97 2.24 1.75 5 1.75s5-.78 5-1.75v-8.5" />
      <path d="M3 8c0 .97 2.24 1.75 5 1.75S13 8.97 13 8" />
    </Icon>
  );
}

export function ChevronLeftIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M10 3.5 5.5 8l4.5 4.5" />
    </Icon>
  );
}

export function ChevronRightIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M6 3.5 10.5 8 6 12.5" />
    </Icon>
  );
}

export function ArrowLeftIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M13 8H3.5M7.5 4 3.5 8l4 4" />
    </Icon>
  );
}

export function PlusIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M8 3.5v9M3.5 8h9" />
    </Icon>
  );
}

export function MinusIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M3.5 8h9" />
    </Icon>
  );
}

export function FitWidthIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M2.5 3v10M13.5 3v10" />
      <path d="M5 8h6M6.5 6 4.75 8 6.5 10M9.5 6l1.75 2-1.75 2" />
    </Icon>
  );
}

export function UploadIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M8 10.5V2.5M4.75 5.5 8 2.25l3.25 3.25" />
      <path d="M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10" />
    </Icon>
  );
}

export function TrashIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M2.75 4.25h10.5M6.25 4.25V2.75h3.5v1.5M4.25 4.25l.6 8.6a1 1 0 0 0 1 .9h4.3a1 1 0 0 0 1-.9l.6-8.6" />
    </Icon>
  );
}

export function SearchIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" />
    </Icon>
  );
}

export function CheckIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="m3.5 8.5 3 3 6-7" />
    </Icon>
  );
}

export function ArrowRightIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M3 8h9.5M8.5 4l4 4-4 4" />
    </Icon>
  );
}

export function ArrowUpRightIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M5 11 11 5M6 5h5v5" />
    </Icon>
  );
}

export function FileTextIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4 1.75h5.5L12.25 4.5v9.75H4z" />
      <path d="M9.25 1.75V4.75h3" />
      <path d="M6.25 8h4M6.25 10.5h4" />
    </Icon>
  );
}

export function BookmarkIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4.5 2.25h7v11.5L8 11.25l-3.5 2.5z" />
    </Icon>
  );
}

export function SparkleIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M8 2v3M8 11v3M2 8h3M11 8h3M4 4l1.75 1.75M10.25 10.25 12 12M12 4l-1.75 1.75M5.75 10.25 4 12" />
    </Icon>
  );
}

export function FlameIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M8 14.5c2.6 0 4.5-1.8 4.5-4.4 0-2.4-1.6-3.9-2.6-5.6-.3 1.3-1 2.1-1.8 2.5C8.4 4.9 7.6 3 6 1.5c0 2.6-2.5 4.3-2.5 7.3 0 3.2 1.9 5.7 4.5 5.7Z" />
      <path d="M8 14.5c-1.2 0-2-.9-2-2.1 0-1.3 1-2 1.4-3 .6.8 2.6 1.6 2.6 3.1 0 1.1-.8 2-2 2Z" />
    </Icon>
  );
}

export function BoltIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M9 1.5 3 9h4.5L7 14.5 13 7H8.5L9 1.5Z" />
    </Icon>
  );
}

export function TrophyIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M5 2h6v4a3 3 0 0 1-6 0V2ZM5 3.5H2.5V5A2.5 2.5 0 0 0 5 7.5M11 3.5h2.5V5A2.5 2.5 0 0 1 11 7.5M8 9v2.5M5.5 14h5M6.5 11.5h3V14h-3z" />
    </Icon>
  );
}

export function TimerIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="8" cy="9" r="5.5" />
      <path d="M8 9V6.5M6.5 1.5h3M12.5 4l1-1" />
    </Icon>
  );
}

export function VolumeIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M2 6h2.5L8 3v10L4.5 10H2V6ZM10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.3 6.3 0 0 1 0 9" />
    </Icon>
  );
}

export function VolumeOffIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M2 6h2.5L8 3v10L4.5 10H2V6ZM10.5 6l4 4M14.5 6l-4 4" />
    </Icon>
  );
}

export function CardsIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="4.5" y="2" width="8" height="11" rx="1.5" />
      <path d="M2.5 4.5v8A1.5 1.5 0 0 0 4 14h6" />
    </Icon>
  );
}

export function GridIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="2" y="2" width="3.5" height="3.5" rx=".8" />
      <rect x="6.25" y="2" width="3.5" height="3.5" rx=".8" />
      <rect x="10.5" y="2" width="3.5" height="3.5" rx=".8" />
      <rect x="2" y="6.25" width="3.5" height="3.5" rx=".8" />
      <rect x="6.25" y="6.25" width="3.5" height="3.5" rx=".8" />
      <rect x="10.5" y="6.25" width="3.5" height="3.5" rx=".8" />
      <rect x="2" y="10.5" width="3.5" height="3.5" rx=".8" />
      <rect x="6.25" y="10.5" width="3.5" height="3.5" rx=".8" />
      <rect x="10.5" y="10.5" width="3.5" height="3.5" rx=".8" />
    </Icon>
  );
}

export function ListIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01" />
    </Icon>
  );
}

export function RefreshIcon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M13.5 8A5.5 5.5 0 1 1 11.9 4.1M13.5 2v3h-3" />
    </Icon>
  );
}
