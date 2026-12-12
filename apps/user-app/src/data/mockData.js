export const PET_CATEGORIES = [
  { id: 'all', name: 'All Pets', icon: 'paw', bg: '#FFF3B0', color: '#B45309' },
  { id: 'dogs', name: 'Dogs', icon: 'logo-octocat', bg: '#FFE4E6', color: '#BE123C' },
  { id: 'cats', name: 'Cats', icon: 'heart', bg: '#EDE9FE', color: '#6D28D9' },
  { id: 'birds', name: 'Birds', icon: 'paper-plane', bg: '#DCFCE7', color: '#15803D' },
  { id: 'fishes', name: 'Fishes', icon: 'water', bg: '#E0F2FE', color: '#0369A1' },
  { id: 'small-pets', name: 'Small Pets', icon: 'happy', bg: '#FEF3C7', color: '#B45309' },
];

export const PRODUCTS = [];
export const STORES = [];
export const SERVICES = [];

export const COUPONS = [
  { code: 'PAWFIRST', discount: 15, maxDiscount: 200, label: '15% OFF on first order' },
  { code: 'SUPERPET', discount: 20, maxDiscount: 350, label: '20% OFF above ₹1499' }
];

export const USER_SEED = {
  id: 'guest',
  name: 'Guest User',
  email: '',
  phone: '',
  role: 'customer',
  pets: []
};

