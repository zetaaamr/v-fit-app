import type { Metadata } from 'next';
import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';
import { LooksCollection } from '@/components/looks/LooksCollection';

export const metadata: Metadata = {
  title: 'Looks',
  description: 'Discover and save outfit combinations on V-FIT.',
};

export default function LooksPage() {
  return (
    <Section spacing="sm">
      <Container size="xl">
        <LooksCollection />
      </Container>
    </Section>
  );
}
