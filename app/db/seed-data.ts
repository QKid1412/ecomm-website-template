import type { Category, Product, ProductImage, ProductTag, ProductVariant } from '../lib/types';
import { slugify } from '../lib/variants';

/**
 * The sample catalogue (npm run db:seed): a small home-goods store so a fresh deployment looks
 * finished. Artwork is in public/sample (scripts/generate-sample-images.mjs). Replace it all in the
 * studio; fixed ids keep fresh databases alike and make the seed idempotent.
 */

const SEEDED_AT = '2026-01-01T00:00:00.000Z';

const CATEGORY_IDS = {
  kitchen: '9b1d4c20-0000-4000-8000-000000000001',
  living: '9b1d4c20-0000-4000-8000-000000000002',
  carry: '9b1d4c20-0000-4000-8000-000000000003',
} as const;

export const seedCategories: Category[] = [
  {
    id: CATEGORY_IDS.kitchen,
    name: 'Kitchen',
    slug: 'kitchen',
    description: 'Stoneware for every day, made to be used.',
    image: '/sample/collection-kitchen.webp',
  },
  {
    id: CATEGORY_IDS.living,
    name: 'Living',
    slug: 'living',
    description: 'Textiles, light and small comforts for the home.',
    image: '/sample/collection-living.webp',
  },
  {
    id: CATEGORY_IDS.carry,
    name: 'Carry',
    slug: 'carry',
    description: 'Simple things to carry what matters.',
    image: '/sample/collection-carry.webp',
  },
];

const tag = (n: number, name: string) => ({
  id: `5c4d3e20-0000-4000-8000-${String(n).padStart(12, '0')}`,
  name,
  slug: slugify(name),
});

const TAGS = {
  stoneware: tag(1, 'Stoneware'),
  linen: tag(2, 'Linen'),
  gift: tag(3, 'Gift idea'),
  everyday: tag(4, 'Everyday'),
  leather: tag(5, 'Leather'),
};

interface SeedVariant {
  option1?: string;
  price: number;
  stock: number;
  sku: string;
}

interface SeedProduct {
  n: number;
  name: string;
  description: string;
  category: keyof typeof CATEGORY_IDS;
  featured: boolean;
  option?: string;
  variants: SeedVariant[];
  images: string[];
  tags: (keyof typeof TAGS)[];
}

const raw: SeedProduct[] = [
  {
    n: 1,
    name: 'Stoneware Mug',
    description:
      'A generous everyday mug, thrown in stoneware with a soft satin glaze. Holds 350 ml, sits well in the hand, and is safe in the dishwasher and microwave.',
    category: 'kitchen',
    featured: true,
    option: 'Colour',
    variants: [
      { option1: 'Sand', price: 28, stock: 24, sku: 'MUG-SAND' },
      { option1: 'Charcoal', price: 28, stock: 18, sku: 'MUG-CHAR' },
    ],
    images: ['mug-sand', 'mug-charcoal'],
    tags: ['stoneware', 'everyday'],
  },
  {
    n: 2,
    name: 'Serving Bowl',
    description:
      'A wide, shallow bowl for salads, fruit or bread. Stoneware with a raw foot ring; 28 cm across.',
    category: 'kitchen',
    featured: true,
    variants: [{ price: 64, stock: 9, sku: 'BOWL-28' }],
    images: ['bowl', 'bowl-detail'],
    tags: ['stoneware', 'gift'],
  },
  {
    n: 3,
    name: 'Linen Throw',
    description:
      'A stonewashed linen throw that softens with every wash. 130 × 180 cm, with a simple hemstitched edge.',
    category: 'living',
    featured: true,
    option: 'Colour',
    variants: [
      { option1: 'Oat', price: 120, stock: 6, sku: 'THROW-OAT' },
      { option1: 'Sage', price: 120, stock: 3, sku: 'THROW-SAGE' },
    ],
    images: ['throw-oat', 'throw-sage'],
    tags: ['linen', 'gift'],
  },
  {
    n: 4,
    name: 'Scented Candle',
    description:
      'A plant-wax candle in a reusable ceramic vessel, with around 45 hours of burn time.',
    category: 'living',
    featured: true,
    option: 'Scent',
    variants: [
      { option1: 'Fig', price: 36, stock: 30, sku: 'CANDLE-FIG' },
      { option1: 'Cedar', price: 36, stock: 0, sku: 'CANDLE-CEDAR' },
    ],
    images: ['candle-fig', 'candle-cedar'],
    tags: ['gift', 'everyday'],
  },
  {
    n: 5,
    name: 'Canvas Tote',
    description:
      'Heavy cotton canvas with long handles and an inside pocket. Big enough for a laptop and a market run.',
    category: 'carry',
    featured: false,
    variants: [{ price: 48, stock: 40, sku: 'TOTE-NAT' }],
    images: ['tote', 'tote-detail'],
    tags: ['everyday'],
  },
  {
    n: 6,
    name: 'Leather Card Holder',
    description:
      'Vegetable-tanned leather, stitched by hand. Two outer slots and a centre pocket for folded notes.',
    category: 'carry',
    featured: false,
    option: 'Colour',
    variants: [
      { option1: 'Tan', price: 55, stock: 12, sku: 'CARD-TAN' },
      { option1: 'Black', price: 55, stock: 2, sku: 'CARD-BLK' },
    ],
    images: ['card-tan', 'card-black'],
    tags: ['leather', 'gift'],
  },
  {
    n: 7,
    name: 'Oak Picture Frame',
    description: 'Solid oak with a glass front and a linen-backed mount. Fits a 13 × 18 cm print.',
    category: 'living',
    featured: false,
    variants: [{ price: 42, stock: 15, sku: 'FRAME-1318' }],
    images: ['frame', 'frame-detail'],
    tags: ['gift'],
  },
];

const productId = (n: number) => `7a2e5f10-0000-4000-8000-${String(n).padStart(12, '0')}`;
const variantId = (n: number, i: number) =>
  `7b3e5f10-0000-4000-8000-${String(n * 100 + i).padStart(12, '0')}`;
const imageId = (n: number, i: number) =>
  `8c4f6a20-0000-4000-8000-${String(n * 100 + i).padStart(12, '0')}`;

export const seedProducts: Product[] = raw.map((product) => {
  const id = productId(product.n);
  const category = seedCategories.find((c) => c.id === CATEGORY_IDS[product.category]);
  if (!category) throw new Error(`Unknown collection for ${product.name}`);
  const variants: ProductVariant[] = product.variants.map((variant, i) => ({
    id: variantId(product.n, i + 1),
    option1: variant.option1 ?? null,
    option2: null,
    sku: variant.sku,
    price: variant.price,
    stock: variant.stock,
    is_active: true,
  }));
  const images: ProductImage[] = product.images.map((name, i) => ({
    id: imageId(product.n, i + 1),
    image_url: `/sample/${name}.webp`,
    is_primary: i === 0,
    display_order: i,
  }));
  const tags: ProductTag[] = product.tags.map((key) => ({
    product_id: id,
    tag_id: TAGS[key].id,
    tags: TAGS[key],
  }));
  return {
    id,
    slug: slugify(product.name),
    status: 'active',
    name: product.name,
    description: product.description,
    seo_title: null,
    seo_description: null,
    options: product.option ? [product.option] : [],
    variants,
    price: Math.min(...variants.map((v) => v.price)),
    stock: variants.reduce((sum, v) => sum + v.stock, 0),
    imageUrl: images[0].image_url,
    is_featured: product.featured,
    category_id: category.id,
    created_at: SEEDED_AT,
    updated_at: SEEDED_AT,
    categories: category,
    product_images: images,
    product_tags: tags,
  };
});
