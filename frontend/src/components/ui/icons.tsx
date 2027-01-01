import type { ReactNode, SVGProps } from 'react';
import { typeTheme, type PostType } from './typeTheme';

// Small line icons as inline SVG (no library, no download). They are DECORATION: hidden from
// screen readers, and never the only way to understand something (a text is always beside them).
function Icon({
  children,
  size = 22,
  ...props
}: SVGProps<SVGSVGElement> & { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

export const HomeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v9.5h13V10" />
    <path d="M10 19.5v-5h4v5" />
  </Icon>
);

export const StoreIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 9.5 5.5 4h13L20 9.5" />
    <path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
    <path d="M5.5 12.5V20h13v-7.5" />
  </Icon>
);

export const PlusCircleIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v8M8 12h8" />
  </Icon>
);

export const UserIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5" />
  </Icon>
);

export const FilterIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 6h16M7 12h10M10 18h4" />
  </Icon>
);

export const PinIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21Z" />
    <circle cx="12" cy="10" r="2.3" />
  </Icon>
);

export const CheckIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);

export const PhoneIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6.5 4h3l1.5 4-2 1.3a10 10 0 0 0 5.7 5.7L16 13l4 1.5v3A2.5 2.5 0 0 1 17.5 20 13.5 13.5 0 0 1 4 6.5 2.5 2.5 0 0 1 6.5 4Z" />
  </Icon>
);

export const LeafIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14" />
    <path d="M5 19c2-4 5-7 9-9" />
  </Icon>
);

export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);

export const ArrowRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
);

export const CalendarIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
  </Icon>
);

export const InfoIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5M12 7.8v.2" />
  </Icon>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
  </Icon>
);

export const ArrowLeftIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Icon>
);

export const RupeeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 5h10M7 9.5h10M7 5c5 0 7 2 7 4.5S11 14 7 14l7 5" />
  </Icon>
);

export const ScaleIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 4v16M6 20h12M5 8h14" />
    <path d="M5 8 2.5 14a3 3 0 0 0 5 0L5 8ZM19 8l-2.5 6a3 3 0 0 0 5 0L19 8Z" />
  </Icon>
);

// A bottle for milk; the default icon for any other commodity is a grain sprig.
const MilkIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9.5 3h5M10 3v3l-2 3v10a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V9l-2-3V3" />
    <path d="M8 12h8" />
  </Icon>
);

const GrainIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 21V8" />
    <path d="M12 8c0-2 1-3.5 2-4.5 1 1 2 2.5 2 4.5s-1 3-2 3.5C13 11 12 10 12 8Z" />
    <path d="M12 8c0-2-1-3.5-2-4.5-1 1-2 2.5-2 4.5s1 3 2 3.5C11 11 12 10 12 8Z" />
    <path d="M12 14c-2-.3-3.5-1.5-4-3M12 14c2-.3 3.5-1.5 4-3M12 18c-2-.3-3.5-1.5-4-3M12 18c2-.3 3.5-1.5 4-3" />
  </Icon>
);

// The icons of the commodities we know, in the same line style as the milk icon. They are drawn
// for this project (no icon library, no download), so there is no licence to think about.
const GarlicIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3v3" />
    <path d="M12 6c4 2.5 6.5 5.5 6.5 9a6.5 6.5 0 0 1-13 0c0-3.5 2.5-6.5 6.5-9Z" />
    <path d="M12 8v13M9.5 9.5c-1.5 2.5-1.5 7.5 0 10.5M14.5 9.5c1.5 2.5 1.5 7.5 0 10.5" />
  </Icon>
);

const PotatoIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 9.5C7.5 5.5 13.5 4 17.5 7c3.5 2.6 4 7.5 1 11-2.8 3.2-8.5 3-12 1.2C3.5 17.8 3.8 12.5 6 9.5Z" />
    <path d="M10 10h.01M14.5 12.5h.01M9.5 15h.01M15 16.5h.01" />
  </Icon>
);

const MustardIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 21V7" />
    <path d="M12 17l-4-3M12 17l4-3M12 13l-3.5-3M12 13l3.5-3" />
    <circle cx="7" cy="13" r="1.2" />
    <circle cx="17" cy="13" r="1.2" />
    <circle cx="8.5" cy="9" r="1.2" />
    <circle cx="15.5" cy="9" r="1.2" />
    <circle cx="12" cy="4.5" r="1.8" />
  </Icon>
);

const RiceIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 11h16c0 5-3.5 8-8 8s-8-3-8-8Z" />
    <path d="M9 21h6" />
    <path d="M6.5 11C7 8 9 6 12 6s5 2 5.5 5" />
    <path d="M10 8.5h.01M13.5 8h.01M12 10h.01M15.5 10h.01M8.8 10.2h.01" />
  </Icon>
);

const MaizeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3c3 2 4.5 5.5 4.5 10S15 19 12 21c-3-2-4.5-4-4.5-8S9 5 12 3Z" />
    <path d="M12 3v18M8 9h8M7.5 13h9M8.5 17h7" />
    <path d="M7.5 21C4.5 19.5 3 16.5 3 13.5M16.5 21c3-1.5 4.5-4.5 4.5-7.5" />
  </Icon>
);

const ChickpeaIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 6c4.2 0 7 3 7 7s-3 7-7 7-7-3-7-7 2.8-7 7-7Z" />
    <path d="M14 6.5l2-3.5" />
    <path d="M8.5 12c2 1.2 5 1.2 7 0" />
  </Icon>
);

const LentilIcon = (p: IconProps) => (
  <Icon {...p}>
    <ellipse cx="8" cy="9" rx="3.8" ry="2.6" transform="rotate(-25 8 9)" />
    <ellipse cx="16.5" cy="9.5" rx="3.8" ry="2.6" transform="rotate(25 16.5 9.5)" />
    <ellipse cx="12" cy="16.5" rx="3.8" ry="2.6" />
    <path d="M6.5 8.5l3 1M15 10l3-1M10.5 16.5h3" />
  </Icon>
);

const GheeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 4h8v3H8Z" />
    <path d="M7 7h10l1 3v8a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-8Z" />
    <path d="M6 12.5h12" />
  </Icon>
);

const JaggeryIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 4l7.5 4v8L12 20l-7.5-4V8Z" />
    <path d="M4.5 8L12 12l7.5-4M12 12v8" />
  </Icon>
);

// The icon for a commodity code (an unknown code gets the grain icon). Some commodities have
// more than one common code, so a few names point to the same icon.
const GLYPHS: Record<string, (p: IconProps) => ReactNode> = {
  MILK: MilkIcon,
  GHEE: GheeIcon,
  JAGGERY: JaggeryIcon,
  GUR: JaggeryIcon,
  GARLIC: GarlicIcon,
  POTATO: PotatoIcon,
  MUSTARD: MustardIcon,
  RICE: RiceIcon,
  PADDY: RiceIcon,
  WHEAT: GrainIcon,
  MAKKA: MaizeIcon,
  MAIZE: MaizeIcon,
  CORN: MaizeIcon,
  CHANA: ChickpeaIcon,
  CHICKPEA: ChickpeaIcon,
  DAAL: LentilIcon,
  DAL: LentilIcon,
  DHAL: LentilIcon,
  LENTIL: LentilIcon,
};

// The icon of a commodity in a round (stock) or square (requirement) soft background. Any
// commodity without its own icon gets the grain icon. Pass the commodity code (for example MILK).
export function CommodityIcon({ code, type = 'stock' }: { code: string; type?: PostType }) {
  const Glyph = GLYPHS[code.toUpperCase()] ?? GrainIcon;
  return (
    <IconCircle type={type}>
      <Glyph size={26} />
    </IconCircle>
  );
}

// A soft background for an icon. Stock is a green circle. A
// requirement is an amber rounded square, so the two differ by shape as well as colour.
export function IconCircle({
  children,
  type = 'neutral',
}: {
  children: ReactNode;
  // Grey by default: green and amber are only for a kind of post (stock, requirement). Grey is
  // for everything else (a seller, a buyer, a business, a person, a setting).
  type?: PostType | 'neutral';
}) {
  return (
    <span
      className={`flex size-12 shrink-0 items-center justify-center ${type === 'neutral' ? 'rounded-full bg-line text-muted' : typeTheme[type].icon}`}
    >
      {children}
    </span>
  );
}

export const PencilIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 20h4L19 9l-4-4L4 16v4z" />
    <path d="m13.5 6.5 4 4" />
  </Icon>
);

export const ClipboardIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 4h6v3H9z" />
    <path d="M7 5.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1h-1" />
    <path d="M8.5 12h7M8.5 16h5" />
  </Icon>
);

export const BoxIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m12 3 8 4v10l-8 4-8-4V7l8-4z" />
    <path d="m4 7 8 4 8-4M12 11v10" />
  </Icon>
);

export const BellIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </Icon>
);
