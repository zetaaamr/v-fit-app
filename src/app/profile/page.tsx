import type { Metadata } from 'next';
import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Manage your V-FIT profile, measurements, and preferences.',
};

export default function ProfilePage() {
  return (
    <Section spacing="lg">
      <Container size="xl">
        <EmptyState
          title="Profile is coming soon"
          description="Manage your measurements, preferred fit, and try-on history. Profile features arrive in Phase 3."
        />
      </Container>
    </Section>
  );
}
