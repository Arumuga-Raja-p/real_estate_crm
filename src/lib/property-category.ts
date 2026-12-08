import { Building2, Home, LandPlot, Landmark, RefreshCcw, LucideIcon } from 'lucide-react';
import { ProjectType } from '@/lib/types/crm';

export type PropertyCategory = 'apartment' | 'villa' | 'plot' | 'commercial' | 'resale';

export const PROPERTY_CATEGORIES: PropertyCategory[] = ['apartment', 'villa', 'plot', 'commercial', 'resale'];

export const CATEGORY_META: Record<PropertyCategory, { label: string; icon: LucideIcon; description: string }> = {
  apartment: {
    label: 'Apartments & Towers',
    icon: Building2,
    description: 'Multi-floor buildings, shown as a stacking plan by floor.',
  },
  villa: {
    label: 'Villas & Row Houses',
    icon: Home,
    description: 'Standalone homes — each unit is its own independent property.',
  },
  plot: {
    label: 'Plots & Land',
    icon: LandPlot,
    description: 'Open land parcels, laid out like a site map.',
  },
  commercial: {
    label: 'Commercial',
    icon: Landmark,
    description: 'Commercial buildings, land and plots.',
  },
  resale: {
    label: 'Resale',
    icon: RefreshCcw,
    description: 'Pre-owned properties listed for resale.',
  },
};

export function categoryForProjectType(type?: ProjectType | null): PropertyCategory {
  switch (type) {
    case 'Apartment':
    case 'Penthouse':
    case 'Studio':
      return 'apartment';
    case 'Villa':
    case 'Row House':
    case 'Farm House':
      return 'villa';
    case 'Plot':
      return 'plot';
    case 'Commercial':
    case 'Commercial Land':
    case 'Commercial Plot':
      return 'commercial';
    case 'Resale House':
      return 'resale';
    default:
      return 'apartment';
  }
}
