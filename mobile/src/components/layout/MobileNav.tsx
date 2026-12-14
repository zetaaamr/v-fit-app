'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Compass, Shirt, Layers, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './MobileNav.module.css';

const NAV_ITEMS = [
  { href: '/',        label: 'Home',    icon: Home,    isTryOn: false },
  { href: '/explore', label: 'Explore', icon: Compass, isTryOn: false },
  { href: '/try-on',  label: 'Try On',  icon: Shirt,   isTryOn: true  },
  { href: '/looks',   label: 'Looks',   icon: Layers,  isTryOn: false },
  { href: '/profile', label: 'Profile', icon: User,    isTryOn: false },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className={styles.mobileNav} aria-label="Mobile navigation">
      <div className={styles.inner}>
        {NAV_ITEMS.map(({ href, label, icon: Icon, isTryOn }) => {
          const isActive =
            href === '/' ? pathname === '/' : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              className={cn(
                styles.item,
                isActive && styles.active,
                isTryOn && styles.tryOnItem
              )}
              aria-current={isActive ? 'page' : undefined}
              aria-label={label}
            >
              <span className={styles.activeIndicator} aria-hidden="true" />
              <span className={styles.itemIcon} aria-hidden="true">
                <Icon size={20} strokeWidth={isActive ? 2 : 1.5} />
              </span>
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
