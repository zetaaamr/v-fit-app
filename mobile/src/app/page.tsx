import type { Metadata } from 'next';
import { Hero } from '@/components/home/Hero';
import { HowItWorks } from '@/components/home/HowItWorks';
import { SizeRecommendation } from '@/components/home/SizeRecommendation';
import { FeaturedCollection } from '@/components/home/FeaturedCollection';
import { CompleteTheLook } from '@/components/home/CompleteTheLook';
import { FinalCTA } from '@/components/home/FinalCTA';

export const metadata: Metadata = {
  title: 'V-FIT — Your Next Look, On You',
  description:
    'V-FIT is a premium virtual fashion shopping platform. Preview clothing on yourself, get smart size recommendations, and shop with confidence.',
};

export default function HomePage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <SizeRecommendation />
      <FeaturedCollection />
      <CompleteTheLook />
      <FinalCTA />
    </>
  );
}