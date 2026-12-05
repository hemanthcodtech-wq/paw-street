require('dotenv').config();
const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://13.60.77.153:27017/pawstreet';

mongoose.connect(MONGO_URI)
  .then(async () => {
    console.log('✅ Connected to database\n');
    
    const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }), 'users');
    
    // Get all users
    const users = await User.find({}).sort({ createdAt: -1 }).limit(10);
    
    console.log(`📊 Total users in database: ${await User.countDocuments()}`);
    console.log(`\n📋 Last 10 registered users:\n`);
    console.log('='.repeat(80));
    
    users.forEach((user, index) => {
      console.log(`\n${index + 1}. Email: ${user.email}`);
      console.log(`   Name: ${user.name || 'N/A'}`);
      console.log(`   Role: ${user.role || 'N/A'}`);
      console.log(`   Phone: ${user.phone || 'N/A'}`);
      console.log(`   Google ID: ${user.googleId || 'Not linked'}`);
      console.log(`   Created: ${user.createdAt || 'N/A'}`);
    });
    
    console.log('\n' + '='.repeat(80));
    
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from database');
    process.exit(0);
  })
  .catch(err => {
    console.error('❌ Database connection error:', err.message);
    process.exit(1);
  });
