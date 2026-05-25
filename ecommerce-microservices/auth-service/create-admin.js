require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');

const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://dhirendrahudda42_db_user:P0XgxCPVcf3xV4gh@cluster0.8mbsohb.mongodb.net/users_db?retryWrites=true&w=majority&appName=Cluster0';

async function createAdmin() {
  try {
    console.log('Connecting to MongoDB Atlas...');
    await mongoose.connect(MONGO_URI);
    console.log('Connected successfully.');

    const adminEmail = 'admin@eshop.com';
    const existingAdmin = await User.findOne({ email: adminEmail });

    if (existingAdmin) {
      console.log(`Admin user with email ${adminEmail} already exists!`);
      process.exit(0);
    }

    const adminUser = new User({
      name: 'EShop Administrator',
      email: adminEmail,
      password: 'admin123', // Pre-save hook will hash this automatically!
      role: 'admin',
      is_phone_verified: true,
      isActive: true
    });

    await adminUser.save();
    console.log('====================================================');
    console.log('  ADMIN USER CREATED SUCCESSFULLY IN DATABASE!');
    console.log(`  - Email:    ${adminEmail}`);
    console.log('  - Password: admin123');
    console.log('====================================================');
    process.exit(0);
  } catch (error) {
    console.error('Error creating admin user:', error);
    process.exit(1);
  }
}

createAdmin();
