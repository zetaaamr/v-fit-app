import type { Metadata } from 'next';
import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Wishlist',
  description: 'Your saved V-FIT pieces, ready when you are.',
};

export default function WishlistPage() {
  return (
    <Section spacing="lg">
      <Container size="xl">
        <EmptyState
          title="Your wishlist is empty"
          description="Save pieces you love while you browse. Your wishlist will persist across sessions in a future phase."
        />
      </Container>
    </Section>
  );
}
