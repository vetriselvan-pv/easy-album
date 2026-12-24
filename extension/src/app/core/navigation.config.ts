import { UserRole } from './services/auth.service';

export type NavSection = 'main' | 'admin';

export interface NavItem {
  label: string;
  route: string;
  icon: string;
  roles: ReadonlyArray<UserRole>;
  section: NavSection;
  exact?: boolean;
  matchPrefixes?: ReadonlyArray<string>;
}

export const APP_NAV_ITEMS: ReadonlyArray<NavItem> = [
   {
    label: 'Clients',
    route: '/dashboard/clients',
    icon: 'group',
    roles: ['photographer', 'super_admin'],
    section: 'main',
    matchPrefixes: ['/dashboard/clients'],
  },
  {
    label: 'Events',
    route: '/dashboard/events',
    icon: 'event',
    roles: ['photographer', 'super_admin'],
    section: 'main',
    matchPrefixes: ['/dashboard/events'],
  },
  {
    label: 'Payments',
    route: '/dashboard/payments',
    icon: 'payments',
    roles: ['photographer', 'super_admin'],
    section: 'main',
    matchPrefixes: ['/dashboard/payments'],
  },
  {
    label: 'Gallery',
    route: '/dashboard',
    icon: 'photo_library',
    roles: ['photographer', 'super_admin'],
    section: 'main',
    exact: true,
    matchPrefixes: ['/dashboard/create', '/dashboard/upload'],
  },
  {
    label: 'Settings',
    route: '/dashboard/settings',
    icon: 'settings',
    roles: ['photographer', 'super_admin'],
    section: 'main',
    exact: true,
  },
  {
    label: 'Contact',
    route: '/dashboard/contact',
    icon: 'support_agent',
    roles: ['photographer', 'super_admin'],
    section: 'main',
    exact: true,
  },

  // Customer portal
  {
    label: 'Gallery',
    route: '/customer/events',
    icon: 'photo_library',
    roles: ['customer'],
    section: 'main',
    matchPrefixes: ['/customer/events'],
  },
  {
    label: 'Contact',
    route: '/customer/contact',
    icon: 'support_agent',
    roles: ['customer'],
    section: 'main',
    exact: true,
  },

  // Super Admin extra controls
  {
    label: 'Photographers',
    route: '/dashboard/photographers',
    icon: 'shield_person',
    roles: ['super_admin'],
    section: 'admin',
    exact: true,
  },
  {
    label: 'Customer View',
    route: '/customer/events',
    icon: 'visibility',
    roles: ['super_admin'],
    section: 'admin',
    matchPrefixes: ['/customer'],
  },
];

export function getNavItemsForRole(
  role: UserRole | null,
  section: NavSection,
): ReadonlyArray<NavItem> {
  if (!role) return [];
  return APP_NAV_ITEMS.filter((item) => item.section === section && item.roles.includes(role));
}
