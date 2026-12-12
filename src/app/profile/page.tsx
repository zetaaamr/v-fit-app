import type { Metadata } from 'next';
import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';
import { ProfileDashboard } from '@/components/profile/ProfileDashboard';

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Manage your V-FIT profile, measurements, and preferences.',
};

export default function ProfilePage() {
  return (
    <Section spacing="sm">
      <Container size="xl">
        <ProfileDashboard />
      </Container>
    </Section>
  );
}
