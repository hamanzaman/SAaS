import { Globe, Search, Share2, Target } from 'lucide-react';
import type { PackIconKey } from '../../types';

export function PackIcon({ icon, className = 'h-5 w-5' }: { icon: PackIconKey; className?: string }) {
  switch (icon) {
    case 'share':
      return <Share2 className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'target':
      return <Target className={className} />;
    default:
      return <Globe className={className} />;
  }
}
