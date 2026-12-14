import type { Metadata } from 'next';
import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';
import { WishlistGrid } from '@/components/wishlist/WishlistGrid';

export const metadata: Metadata = {
  title: 'Wishlist',
  description: 'Your saved V-FIT pieces, ready when you are.',
};

export default function WishlistPage() {
  return (
    <Section spacing="sm">
      <Container size="xl">
        <WishlistGrid />
      </Container>
    </Section>
  );
}
