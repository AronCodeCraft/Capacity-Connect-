import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  Home,
  Image,
  Link2,
  Lock,
  LogOut,
  Minus,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { cx } from '../../lib/cx';

const iconMap = {
  alert: AlertCircle,
  home: Home,
  book: BookOpen,
  chart: BarChart3,
  user: User,
  users: Users,
  sliders: SlidersHorizontal,
  search: Search,
  bell: Bell,
  plus: Plus,
  minus: Minus,
  download: Download,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  arrowRight: ArrowRight,
  logout: LogOut,
  clock: Clock,
  calendar: Calendar,
  check: Check,
  play: Play,
  file: FileText,
  video: Video,
  pencil: Pencil,
  award: Award,
  upload: Upload,
  trash: Trash2,
  link: Link2,
  image: Image,
  lock: Lock,
  copy: Copy,
  eye: Eye,
  rotateCcw: RotateCcw,
  rotateCw: RotateCw,
  refreshCw: RefreshCw,
  x: X,
} as const;

export type IconName = keyof typeof iconMap;

export type IconProps = {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  /** Provide an accessible name when the icon conveys meaning on its own. */
  label?: string;
};

/**
 * Maps the Figma icon set to Lucide icons. Figma glyphs are 18px inside a
 * 24px box with a 1.7px stroke, so those are the defaults here.
 */
export function Icon({
  name,
  size = 18,
  strokeWidth = 1.7,
  className,
  label,
}: IconProps) {
  const Glyph = iconMap[name];

  return (
    <Glyph
      size={size}
      strokeWidth={strokeWidth}
      className={cx('shrink-0', className)}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
}
