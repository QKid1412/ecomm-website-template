export interface ProductImage {
  id: string;
  image_url: string;
  alt_text?: string | null;
  is_primary: boolean;
  display_order: number;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ProductTag {
  product_id: string;
  tag_id: string;
  created_at?: string;
  tags: Tag;
}

export type ProductStatus = 'draft' | 'active' | 'archived';

/** What is bought: one combination of the product's options (none for a single-option product). */
export interface ProductVariant {
  id: string;
  option1: string | null;
  option2: string | null;
  sku: string | null;
  price: number;
  stock: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  slug: string;
  status: ProductStatus;
  name: string;
  description: string;
  seo_title: string | null;
  seo_description: string | null;
  /** Option names in order, e.g. ["Length", "Colour"]; empty for a single-option product. */
  options: string[];
  /** Active variants for the storefront; every variant in the studio. */
  variants: ProductVariant[];
  /** Lowest active variant price ("from"). */
  price: number;
  /** Stock across active variants. */
  stock: number;
  imageUrl: string;
  is_featured: boolean;
  category_id?: string;
  created_at?: string;
  updated_at?: string;
  categories?: {
    id: string;
    name: string;
    slug: string;
    description?: string;
    image: string;
  };
  product_images?: ProductImage[];
  product_tags?: ProductTag[];
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  seo_title?: string | null;
  seo_description?: string | null;
}
