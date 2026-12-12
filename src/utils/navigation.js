import {
  BarChart3,
  ClipboardPlus,
  FileSpreadsheet,
  LayoutDashboard,
  Lightbulb,
  PackageCheck,
  Settings,
  TrendingUp,
} from 'lucide-react';

export const NAV_ITEMS = [
  {
    to: '/',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['staff', 'manager'],
    group: 'MAIN',
  },
  {
    to: '/entry',
    label: 'Daily Data Entry',
    shortLabel: 'Entry',
    icon: ClipboardPlus,
    roles: ['staff', 'manager'],
    group: 'MAIN',
  },
  {
    to: '/predict',
    label: 'Demand Prediction',
    shortLabel: 'Predict',
    icon: TrendingUp,
    roles: ['staff', 'manager'],
    group: 'MAIN',
  },
  {
    to: '/insights',
    label: 'Surplus Insights',
    shortLabel: 'Insights',
    icon: Lightbulb,
    roles: ['staff', 'manager'],
    group: 'MAIN',
  },
  {
    to: '/inventory',
    label: 'Inventory & Alerts',
    shortLabel: 'Inventory',
    icon: PackageCheck,
    roles: ['staff', 'manager'],
    group: 'MAIN',
  },
  {
    to: '/analytics',
    label: 'Analytics',
    shortLabel: 'Analytics',
    icon: BarChart3,
    roles: ['manager'],
    group: 'MAIN',
  },
  {
    to: '/reports',
    label: 'Reports',
    shortLabel: 'Reports',
    icon: FileSpreadsheet,
    roles: ['manager'],
    group: 'MAIN',
  },
  {
    to: '/settings',
    label: 'Settings & Profile',
    shortLabel: 'Settings',
    icon: Settings,
    roles: ['staff', 'manager'],
    group: 'ACCOUNT',
  },
];

export const MOBILE_PRIMARY_TABS = ['/', '/entry', '/predict', '/inventory'];
