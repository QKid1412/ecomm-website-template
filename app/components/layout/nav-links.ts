interface NavLink {
  label: string;
  href: string;
}

/** Primary navigation — deliberately three entries wide. */
export const primaryNav: NavLink[] = [
  { label: 'Shop', href: '/shop' },
  { label: 'Collections', href: '/collections' },
  { label: 'About', href: '/about' },
];

/** Secondary destinations: footer and mobile menu only. */
export const secondaryNav: NavLink[] = [
  { label: 'Contact', href: '/contact' },
  { label: 'Wishlist', href: '/wishlist' },
  { label: 'Orders', href: '/orders' },
];
