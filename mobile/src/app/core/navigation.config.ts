export interface MobileNavItem {
  id: string;
  label: string;
  icon: string;
  route?: string;
}

export const STUDIO_NAV_ITEMS: MobileNavItem[] = [
  { id: 'events', label: 'Events', icon: 'calendar-outline', route: '/events' },
  { id: 'payments', label: 'Payments', icon: 'card-outline', route: '/payments' },
  { id: 'clients', label: 'Clients', icon: 'people-outline', route: '/clients' },
  { id: 'gallery', label: 'Gallery', icon: 'images-outline', route: '/gallery' },
  { id: 'settings', label: 'Settings', icon: 'settings-outline', route: '/settings' },
  { id: 'contact', label: 'Contact', icon: 'headset-outline', route: '/contact' },
];

export const ADMIN_NAV_ITEMS: MobileNavItem[] = [
  {
    id: 'admin-photographers',
    label: 'Photographers',
    icon: 'shield-checkmark-outline',
    route: '/admin/photographers',
  },
  {
    id: 'customer-view',
    label: 'Customer View',
    icon: 'eye-outline',
    route: '/my-galleries',
  },
];

export const CUSTOMER_NAV_ITEMS: MobileNavItem[] = [
  { id: 'my-galleries', label: 'Gallery', icon: 'images-outline', route: '/my-galleries' },
  { id: 'contact', label: 'Contact', icon: 'headset-outline', route: '/contact' },
];
