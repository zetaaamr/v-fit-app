import type { Metadata } from 'next';
import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Looks',
  description: 'Discover and save outfit combinations on V-FIT.',
};

export default function LooksPage() {
  return (
    <Section spacing="lg">
      <Container size="xl">
        <EmptyState
          title="Looks is coming soon"
          description="Discover curated outfit combinations and save your own personal looks. This feature arrives in Phase 2."
        />
      </Container>
    </Section>
  );
}
