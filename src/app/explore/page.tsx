import type { Metadata } from 'next';
import { ExploreHeader } from '@/components/explore/ExploreHeader';
import { ProductGrid } from '@/components/explore/ProductGrid';

export const metadata: Metadata = {
  title: 'Explore',
  description:
    'Explore the V-FIT collection. Discover refined essentials, tailored pieces, and dresses designed to be seen on you.',
};

export default function ExplorePage() {
  return (
    <>
      <ExploreHeader />
      <ProductGrid />
    </>
  );
}