import type { Metadata } from 'next';

import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';

import { getProductById } from '@/data/products';

import type { ClothingSize } from '@/types';

import { TryOnPageClient } from './TryOnPageClient';

export const metadata: Metadata = {
  title: 'Virtual Try-On',
  description:
    'Try on clothes virtually using your camera with real-time ML body detection.',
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
  const params = await searchParams;

  const product = params.product
    ? getProductById(params.product)
    : undefined;

  return (
    <Section spacing="none">
      <Container size="2xl">
        <TryOnPageClient
          product={product ?? null}
          selectedSize={parseSize(params.size) ?? null}
          selectedColor={params.color ?? null}
        />
      </Container>
    </Section>
  );
}
