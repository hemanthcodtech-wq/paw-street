// Test script to verify registration endpoint is working
const fetch = require('node-fetch');

const API_URL = 'https://pawsnear.com/api';

async function testCustomerRegistration() {
  console.log('\n=== Testing Customer Registration ===\n');
  
  const testUser = {
    name: 'Test Customer',
    email: `test-customer-${Date.now()}@example.com`,
    password: 'password123',
    phone: '9876543210',
    role: 'customer'
  };

  console.log('Registering customer:', testUser.email);

  try {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testUser)
    });

    const data = await response.json();
    
    console.log('Response status:', response.status);
    console.log('Response data:', JSON.stringify(data, null, 2));

    if (data.success) {
      console.log('✅ Customer registration SUCCESSFUL');
      return { success: true, email: testUser.email };
    } else {
      console.log('❌ Customer registration FAILED:', data.message);
      return { success: false, error: data.message };
    }
  } catch (error) {
    console.log('❌ Customer registration ERROR:', error.message);
    return { success: false, error: error.message };
  }
}

async function testVendorRegistration() {
  console.log('\n=== Testing Vendor Registration ===\n');
  
  const testVendor = {
    name: 'Test Vendor',
    email: `test-vendor-${Date.now()}@example.com`,
    password: 'password123',
    phone: '9876543211',
    role: 'vendor',
    storeName: 'Test Pet Store',
    category: 'Pet Store & Services',
    businessTypes: ['Pet Store & Retail']
  };

  console.log('Registering vendor:', testVendor.email);

  try {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testVendor)
    });

    const data = await response.json();
    
    console.log('Response status:', response.status);
    console.log('Response data:', JSON.stringify(data, null, 2));

    if (data.success) {
      console.log('✅ Vendor registration SUCCESSFUL');
      return { success: true, email: testVendor.email };
    } else {
      console.log('❌ Vendor registration FAILED:', data.message);
      return { success: false, error: data.message };
    }
  } catch (error) {
    console.log('❌ Vendor registration ERROR:', error.message);
    return { success: false, error: error.message };
  }
}

async function runTests() {
  console.log('\n🧪 Starting Registration API Tests...\n');
  console.log('API URL:', API_URL);
  console.log('='.repeat(50));

  const customerResult = await testCustomerRegistration();
  const vendorResult = await testVendorRegistration();

  console.log('\n' + '='.repeat(50));
  console.log('\n📊 TEST SUMMARY:\n');
  console.log('Customer Registration:', customerResult.success ? '✅ PASS' : '❌ FAIL');
  console.log('Vendor Registration:', vendorResult.success ? '✅ PASS' : '❌ FAIL');
  console.log('\n' + '='.repeat(50));
}

runTests();
