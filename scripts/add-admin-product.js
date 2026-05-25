// Helper script to add premium products programmatically as admin
// Run with: node scripts/add-admin-product.js

const axios = require('axios');

const API_URL = 'http://localhost:3000/api';
const ADMIN_EMAIL = 'admin@eshop.com';
const ADMIN_PASSWORD = 'admin123';

const PRODUCTS_TO_ADD = [
  {
    name: 'Sony WH-1000XM5 Premium Noise-Cancelling Headphones',
    description: 'Industry-leading wireless active noise-cancelling headphones. Features 30-hour battery life, precise voice pickup technology, multi-point Bluetooth connection, and exceptional audio quality with LDAC support.',
    brand: 'Sony',
    price: 29990,
    discountPrice: 22990,
    stock: 55,
    category: 'electronics',
    images: [
      {
        url: 'https://images.pexels.com/photos/3394650/pexels-photo-3394650.jpeg?w=800',
        alt: 'Sony WH-1000XM5 Headphones'
      }
    ],
    isFeatured: true,
    badge: 'TRENDING'
  },
  {
    name: 'Apple Watch Ultra 2 Premium GPS Smartwatch',
    description: 'The ultimate sports and adventure watch. Features a lightweight titanium case, up to 36 hours of battery life, dual-frequency GPS, a bright Always-On Retina display, water resistance up to 100m, and advanced health tracking.',
    brand: 'Apple',
    price: 89900,
    discountPrice: 79900,
    stock: 20,
    category: 'electronics',
    images: [
      {
        url: 'https://images.pexels.com/photos/437037/pexels-photo-437037.jpeg?w=800',
        alt: 'Apple Watch Ultra'
      }
    ],
    isFeatured: true,
    badge: 'NEW'
  },
  {
    name: 'Herman Miller Ergonomic Aeron Office Chair',
    description: 'The pioneer in ergonomic design. Fully adjustable posturefit support, breathable pellicle mesh, pneumatic lift, and premium build quality to ensure absolute comfort and back wellness during long work hours.',
    brand: 'Herman Miller',
    price: 99900,
    discountPrice: 89900,
    stock: 12,
    category: 'home',
    images: [
      {
        url: 'https://images.pexels.com/photos/37347/office-sitting-room-executive-sitting.jpg?w=800',
        alt: 'Ergonomic Office Chair'
      }
    ],
    isFeatured: false,
    badge: 'SALE'
  }
];

async function addProducts() {
  try {
    console.log(`Authenticating as Admin (${ADMIN_EMAIL})...`);
    const loginRes = await axios.post(`${API_URL}/auth/login`, {
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD
    });

    if (!loginRes.data || !loginRes.data.accessToken) {
      throw new Error('Authentication failed: No access token returned');
    }

    const token = loginRes.data.accessToken;
    console.log('Successfully authenticated! Token obtained.');

    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    };

    console.log(`\nBeginning insertion of ${PRODUCTS_TO_ADD.length} products...`);
    for (const prod of PRODUCTS_TO_ADD) {
      console.log(`Adding: "${prod.name}"...`);
      try {
        const res = await axios.post(`${API_URL}/admin/products`, prod, { headers });
        if (res.data && res.data.success) {
          console.log(`Successfully added! ID: ${res.data.data?._id || 'unknown'}`);
        } else {
          console.error(`Failed to add product: ${res.data?.message || 'unknown error'}`);
        }
      } catch (err) {
        console.error(`Error inserting "${prod.name}":`, err.response?.data?.message || err.message);
      }
    }

    console.log('\n=========================================');
    console.log('Finished inserting products as Admin.');
    console.log('=========================================');
  } catch (err) {
    console.error('Fatal execution error:', err.response?.data?.message || err.message);
  }
}

addProducts();
