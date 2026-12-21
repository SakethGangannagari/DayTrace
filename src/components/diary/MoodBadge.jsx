import {
  Smile,
  Sparkles,
  CloudSun,
  Target,
  Minus,
  CloudRain,
  Flame,
} from 'lucide-react';
import { getCategoryMeta, getMoodMeta } from '../../lib/constants';

const MOOD_ICONS = {
  happy: Smile,
  excited: Sparkles,
  calm: CloudSun,
  focused: Target,
  neutral: Minus,
  sad: CloudRain,
  stressed: Flame,
  // Legacy aliases
  amazing: Sparkles,
  reflective: Minus,
  tired: CloudRain,
};

export function MoodBadge({ mood, size = 'sm' }) {
  const meta = getMoodMeta(mood);
  const Icon = MOOD_ICONS[meta.id] || Smile;
  const padding = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-medium ${padding} ${meta.bg} ${meta.text}`}>
      <Icon className="w-3.5 h-3.5" />
      {meta.label}
    </span>
  );
}

export function CategoryBadge({ category, size = 'sm' }) {
  const meta = getCategoryMeta(category);
  const padding = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-medium ${padding} ${meta.bg} ${meta.text}`}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.label}
    </span>
  );
}

export { MOOD_ICONS };
