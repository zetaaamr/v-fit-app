'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, User, Video } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { IconButtonLink } from '@/components/ui/IconButton';
import { cn } from '@/lib/utils';
import styles from './Nav.module.css';

const PRIMARY_LINKS = [
  { href: '/explore', label: 'KOLEKSI' },
  { href: '/try-on',  label: 'COBA' },
  { href: '/looks',   label: 'INSPIRASI' },
];

export function Nav() {
  const pathname = usePathname();

  return (
    <nav className={styles.nav} aria-label="Main navigation">
      <Container as="div" size="2xl" className={styles.inner}>
        {/* Brand */}
        <Link href="/" className={styles.brand} aria-label="V-FIT home">
          V·FIT
        </Link>

        {/* Primary navigation links */}
        <div className={styles.primaryLinks} role="menubar">
          {PRIMARY_LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                styles.navLink,
                href === '/try-on' && styles.tryOnLink,
                pathname.startsWith(href) && styles.active
              )}
              role="menuitem"
              aria-current={pathname.startsWith(href) ? 'page' : undefined}
            >
              {href === '/try-on' && <Video size={16} strokeWidth={1.75} aria-hidden="true" />}
              {label}
            </Link>
          ))}
        </div>

        {/* Action icons */}
        <div className={styles.actions}>
          <IconButtonLink
            label="Wishlist"
            icon={<Heart size={20} strokeWidth={1.5} />}
            variant="ghost"
            size="md"
            as="a"
            href="/wishlist"
          />
          <IconButtonLink
            label="Profile"
            icon={<User size={20} strokeWidth={1.5} />}
            variant="ghost"
            size="md"
            as="a"
            href="/profile"
          />
        </div>
      </Container>
    </nav>
  );
}
