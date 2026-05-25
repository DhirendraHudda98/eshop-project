/*
  # Create products table

  1. New Tables
    - `products`
      - `id` (uuid, primary key)
      - `name` (text, not null)
      - `description` (text, not null)
      - `price` (numeric, not null, >= 0)
      - `discount_price` (numeric, default 0)
      - `category` (text, not null, enum)
      - `brand` (text, nullable)
      - `stock` (integer, not null, default 0, >= 0)
      - `sku` (text, unique, nullable)
      - `images` (jsonb, default [])
      - `ratings_average` (numeric, default 0)
      - `ratings_count` (integer, default 0)
      - `is_active` (boolean, default true)
      - `is_featured` (boolean, default false)
      - `tags` (text[], default '{}')
      - `created_by` (uuid, nullable, references profiles)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

    - `product_reviews`
      - `id` (uuid, primary key)
      - `product_id` (uuid, references products)
      - `user_id` (uuid, references profiles)
      - `user_name` (text)
      - `rating` (integer, 1-5)
      - `comment` (text, nullable)
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on both tables
    - Anyone can read active products
    - Only admins can create/update/delete products
    - Authenticated users can create reviews
    - Users can only read reviews

  3. Notes
    1. Products are publicly readable (catalog browsing)
    2. Only admin users can modify products
    3. Reviews are per-user per-product (enforced by unique constraint)
*/

-- Products table
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL,
  price numeric NOT NULL CHECK (price >= 0),
  discount_price numeric DEFAULT 0 CHECK (discount_price >= 0),
  category text NOT NULL CHECK (category IN ('electronics', 'clothing', 'books', 'home', 'sports', 'beauty', 'food', 'other')),
  brand text,
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  sku text UNIQUE,
  images jsonb DEFAULT '[]',
  ratings_average numeric DEFAULT 0 CHECK (ratings_average >= 0 AND ratings_average <= 5),
  ratings_count integer DEFAULT 0 CHECK (ratings_count >= 0),
  is_active boolean DEFAULT true,
  is_featured boolean DEFAULT false,
  tags text[] DEFAULT '{}',
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Product reviews table
CREATE TABLE IF NOT EXISTS product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  user_name text NOT NULL,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (product_id, user_id)
);

-- Enable RLS
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_reviews ENABLE ROW LEVEL SECURITY;

-- Products: anyone can read active products
CREATE POLICY "Anyone can read active products"
  ON products FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- Products: admins can read all products (including inactive)
CREATE POLICY "Admins can read all products"
  ON products FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Products: admins can create products
CREATE POLICY "Admins can create products"
  ON products FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Products: admins can update products
CREATE POLICY "Admins can update products"
  ON products FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Products: admins can delete products
CREATE POLICY "Admins can delete products"
  ON products FOR DELETE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Reviews: anyone can read reviews
CREATE POLICY "Anyone can read reviews"
  ON product_reviews FOR SELECT
  TO anon, authenticated
  USING (true);

-- Reviews: authenticated users can create reviews
CREATE POLICY "Authenticated users can create reviews"
  ON product_reviews FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_is_active ON products(is_active);
CREATE INDEX IF NOT EXISTS idx_products_is_featured ON products(is_featured);
CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);
CREATE INDEX IF NOT EXISTS idx_product_reviews_product_id ON product_reviews(product_id);

-- Trigger for updated_at
CREATE TRIGGER products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
