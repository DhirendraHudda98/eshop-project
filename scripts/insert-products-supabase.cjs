const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Error: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in root .env file!');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function seedSupabase() {
  try {
    const dataPath = path.join(__dirname, 'products-data.json');
    if (!fs.existsSync(dataPath)) {
      console.error(`Error: products-data.json not found at ${dataPath}. Run node scripts/seed-products.cjs first.`);
      process.exit(1);
    }

    console.log('Loading products data JSON...');
    const rawData = fs.readFileSync(dataPath, 'utf8');
    const products = JSON.parse(rawData);
    console.log(`Loaded ${products.length} products to insert.`);

    console.log('Clearing existing products from Supabase "products" table...');
    const { error: clearError } = await supabase
      .from('products')
      .delete()
      .neq('name', '___non_existent_product_name___');

    if (clearError) {
      console.warn('Warning: Could not clear existing products (might be due to RLS restrictions or referencing orders):', clearError.message);
    } else {
      console.log('Successfully cleared existing products from database.');
    }

    console.log('Beginning insertion into Supabase "products" table in chunks...');
    const chunkSize = 100;
    let successfulInserts = 0;

    for (let i = 0; i < products.length; i += chunkSize) {
      const chunk = products.slice(i, i + chunkSize);
      
      // Map tags from array to postgres array format string (e.g. {tag1,tag2})
      const mappedChunk = chunk.map(p => ({
        ...p,
        tags: p.tags ? p.tags : [] // Postgres arrays can be passed directly as JS arrays in supabase-js!
      }));

      const { data, error } = await supabase
        .from('products')
        .insert(mappedChunk);

      if (error) {
        console.error(`\n[Error] Failed to insert chunk starting at index ${i}:`, error.message);
        console.log('\nHint: If this is a Row Level Security (RLS) error, you will need to import the file via the Supabase Dashboard, as the anonymous client lacks write permissions.');
        process.exit(1);
      }

      successfulInserts += chunk.length;
      process.stdout.write(`\rInserted ${successfulInserts}/${products.length} products...`);
    }

    console.log('\n\n====================================================');
    console.log('  ALL ITEMS SUCCESSFULLY SEEDED INTO SUPABASE DB!');
    console.log(`  Total items inserted: ${successfulInserts}`);
    console.log('====================================================');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding Supabase:', error);
    process.exit(1);
  }
}

seedSupabase();
