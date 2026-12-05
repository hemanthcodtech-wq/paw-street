const mongoose = require('mongoose');

const MONGO_URI = 'mongodb://13.60.77.153:27017/pawstreet';

mongoose.connect(MONGO_URI)
  .then(async () => {
    console.log('Connected to database');
    
    const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }), 'users');
    
    const user = await User.findOne({ email: 'neelaakhilhairsh@gmail.com' });
    
    if (user) {
      console.log('\n✅ Customer account EXISTS:');
      console.log('Email:', user.email);
      console.log('Name:', user.name);
      console.log('Phone:', user.phone);
      console.log('Role:', user.role);
      console.log('Created:', user.createdAt);
      console.log('Google ID:', user.googleId || 'Not set');
    } else {
      console.log('\n❌ Customer account DOES NOT EXIST');
      console.log('Email searched:', 'neelaakhilhairsh@gmail.com');
    }
    
    await mongoose.disconnect();
    process.exit(0);
  })
  .catch(err => {
    console.error('Database connection error:', err.message);
    process.exit(1);
  });
