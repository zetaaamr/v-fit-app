import type { Metadata } from 'next';

import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';

import { TryOnHandoff } from '@/components/product/TryOnHandoff';

import { getProductById } from '@/data/products';

import type {
  ClothingSize,
} from '@/types';

export const metadata: Metadata = {
  title: 'Virtual Try-On',
  description:
    'Prepare a V-FIT virtual try-on session with your selected product, size, and color.',
};

interface TryOnPageProps {
  searchParams: Promise<{
    product?: string;
    size?: string;
    color?: string;
  }>;
}

const CLOTHING_SIZES: ClothingSize[] = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
];

function parseSize(
  value: string | undefined
): ClothingSize | undefined {
  return value &&
    CLOTHING_SIZES.includes(
      value as ClothingSize
    )
    ? (value as ClothingSize)
    : undefined;
}

export default async function TryOnPage({
  searchParams,
}: TryOnPageProps) {
  const params =
    await searchParams;

  const product =
    params.product
      ? getProductById(
          params.product
        )
      : undefined;

  return (
    <Section spacing="lg">
      <Container size="xl">
        <TryOnHandoff
          product={product}
          selectedSize={parseSize(
            params.size
          )}
          selectedColor={
            params.color
          }
        />
      </Container>
    </Section>
  );
}