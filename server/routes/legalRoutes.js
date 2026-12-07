const express = require('express');
const router = express.Router();
const LegalDoc = require('../models/LegalDoc');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const DEFAULT_TERMS = [
  { title: '1. Acceptance of Terms', description: 'By accessing or using the PAW NEAR mobile application or website, you agree to be bound by these Terms and Conditions.' },
  { title: '2. Eligibility', description: 'You must be at least 18 years old or have parental/guardian consent to create an account, place orders, or book pet services.' },
  { title: '3. Account Accuracy', description: 'You are responsible for providing accurate personal, pet, and delivery address information and keeping your login credentials secure.' },
  { title: '4. 15-Minute Flash Delivery', description: '15-minute delivery estimates apply to eligible products within active service zones and may vary due to weather, traffic, or store readiness.' },
  { title: '5. Product Availability & Pricing', description: 'All pet food, treats, toys, and medications are listed by verified partner stores; prices and stock are subject to real-time updates.' },
  { title: '6. Veterinary & Prescription Items', description: 'Prescription pet medications or specialized diets require valid veterinary guidance; PAW NEAR does not replace licensed veterinary care.' },
  { title: '7. Doorstep Pet Van Services', description: 'Mobile grooming and vet van appointments must be scheduled in advance; pet parents must ensure their pet is accessible and safe to handle.' },
  { title: '8. Pet Relocation Services', description: 'Domestic and international pet travel bookings require valid vaccination records, health certificates, and IATA-compliant crates.' },
  { title: '9. Lost Pet SOS Community', description: 'Lost Pet SOS broadcasts are community-driven; users must only post genuine lost pet alerts and accurate contact details.' },
  { title: '10. Payments & Billing', description: 'Payments can be made via UPI, cards, net banking, or Cash on Delivery (COD) where supported. All prices are inclusive of applicable taxes.' },
  { title: '11. Order Cancellations', description: 'Orders may be cancelled before the partner store dispatches the items. Once out for delivery, cancellation fees may apply.' },
  { title: '12. Returns & Refunds', description: 'Damaged, expired, or incorrect items are eligible for instant replacement or refund within 24 hours of delivery with photo proof.' },
  { title: '13. Perishable & Hygiene Items', description: 'Opened pet food bags, grooming consumables, and prescription medicines cannot be returned unless defective or expired.' },
  { title: '14. Pet Safety & Behavior', description: 'Pet parents must disclose any aggressive behavior, allergies, or medical conditions prior to grooming or van service appointments.' },
  { title: '15. Partner Store Responsibility', description: 'Verified partner stores are responsible for product quality, packaging, and timely handover to delivery captains.' },
  { title: '16. Delivery Captain Conduct', description: 'Our delivery partners follow contactless and pet-safe delivery protocols; any misconduct can be reported via Help & Support.' },
  { title: '17. Promotional Offers & Coupons', description: 'Discount coupons and promotional offers are subject to minimum order values, expiry dates, and single-use limits.' },
  { title: '18. Intellectual Property', description: 'All PAW NEAR logos, branding, UI designs, and content belong to PAW NEAR and may not be copied or redistributed without permission.' },
  { title: '19. Limitation of Liability', description: 'PAW NEAR is not liable for indirect or consequential damages arising from third-party store delays or force majeure events.' },
  { title: '20. Updates & Governing Law', description: 'We may update these terms periodically. Continued use constitutes acceptance, governed by the laws of India (Hyderabad jurisdiction).' }
];

const DEFAULT_PRIVACY = [
  { title: '1. Information We Collect', description: 'We collect your name, email, phone number, delivery addresses, and pet profiles (name, breed, age, weight) to personalize your experience.' },
  { title: '2. Location & GPS Data', description: 'With your permission, we collect precise GPS coordinates or pinned Google Maps links to show nearby pet stores and enable 15-minute delivery.' },
  { title: '3. Google Sign-In Data', description: 'When you sign in with Google, we receive your verified name, email address, and profile photo solely for authentication.' },
  { title: '4. Pet Health & Service Records', description: 'Details shared for Pet Van grooming, vet visits, or relocation (such as vaccination status) are used strictly to deliver safe pet care.' },
  { title: '5. Payment Information', description: 'Online payments are processed through secure, PCI-DSS compliant gateways (Razorpay/UPI). We do not store your full card or UPI PINs.' },
  { title: '6. How We Use Your Data', description: 'Your data is used to process orders, dispatch delivery captains, send order updates, and improve pet product recommendations.' },
  { title: '7. Sharing with Partner Stores', description: 'We share your name, delivery address, and order items with the fulfilling partner store and assigned delivery captain only.' },
  { title: '8. Lost Pet SOS Visibility', description: 'If you broadcast a Lost Pet SOS alert, the pet details and contact number you submit are shared with nearby community users.' },
  { title: '9. No Selling of Personal Data', description: 'PAW NEAR never sells, rents, or trades your personal or pet information to third-party advertisers or data brokers.' },
  { title: '10. Data Security & Encryption', description: 'All API communications use HTTPS/TLS encryption, and passwords are protected using industry-standard bcrypt hashing.' },
  { title: '11. Local Device Storage', description: 'Authentication tokens and pinned location preferences are stored securely on your device so you remain signed in until you log out.' },
  { title: '12. Camera & Photo Library Access', description: 'We request gallery/camera access only when you choose to upload a profile photo or share product/pet images.' },
  { title: '13. Push Notifications & Alerts', description: 'We may send transactional notifications for order tracking, van arrival, and SOS alerts. You can manage preferences in device settings.' },
  { title: '14. Email Communications', description: 'Your email is used for account verification, OTP password resets, and order receipts via our secure mail service.' },
  { title: '15. Data Retention Policy', description: 'We retain your account and order history as long as your account is active or as required by applicable tax and legal regulations.' },
  { title: '16. Your Right to Access & Edit', description: 'You can view and update your profile name, email, phone number, photo, and pet details anytime from the Profile tab.' },
  { title: '17. Account Deletion', description: 'You may request permanent deletion of your account and associated personal data by contacting pawnear.support@gmail.com.' },
  { title: '18. Children’s Privacy', description: 'Our services are not intended for individuals under 18 without adult supervision, and we do not knowingly collect data from minors.' },
  { title: '19. Third-Party Links', description: 'External links (such as Google Maps) are governed by their respective privacy policies.' },
  { title: '20. Policy Updates & Contact', description: 'We may update this Privacy Policy as our services evolve. For privacy inquiries, contact pawnear.support@gmail.com.' }
];

const ensureDoc = async (type) => {
  let doc = await LegalDoc.findOne({ type });
  if (!doc || doc.points.length === 0) {
    const isVendor = type.startsWith('vendor_');
    const baseDefaults = type.includes('terms') ? DEFAULT_TERMS : DEFAULT_PRIVACY;
    const defaults = isVendor
      ? baseDefaults.map((p, idx) => ({
          title: p.title,
          description: `[Vendor Partner Policy #${idx + 1}] ${p.description}`
        }))
      : baseDefaults;
    doc = await LegalDoc.findOneAndUpdate(
      { type },
      { type, points: defaults.map((p, idx) => ({ ...p, order: idx + 1 })) },
      { upsert: true, new: true }
    );
  }
  return doc;
};

// Public: GET /api/legal/:type ('terms' | 'privacy' | 'vendor_terms' | 'vendor_privacy')
router.get('/:type', async (req, res) => {
  try {
    const { type } = req.params;
    if (!['terms', 'privacy', 'vendor_terms', 'vendor_privacy'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid legal document type.' });
    }
    const doc = await ensureDoc(type);
    res.json({ success: true, type: doc.type, points: doc.points });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: POST /api/legal/:type/points
router.post('/:type/points', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { type } = req.params;
    const { title, description } = req.body;
    if (!['terms', 'privacy', 'vendor_terms', 'vendor_privacy'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid legal document type.' });
    }
    if (!title || !description) {
      return res.status(400).json({ success: false, message: 'Title and description are required.' });
    }
    const doc = await ensureDoc(type);
    doc.points.push({ title: title.trim(), description: description.trim(), order: doc.points.length + 1 });
    await doc.save();
    res.json({ success: true, points: doc.points });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: PUT /api/legal/:type/points/:pointId
router.put('/:type/points/:pointId', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { type, pointId } = req.params;
    const { title, description } = req.body;
    const doc = await ensureDoc(type);
    const point = doc.points.id(pointId);
    if (!point) {
      return res.status(404).json({ success: false, message: 'Point not found.' });
    }
    if (title) point.title = title.trim();
    if (description) point.description = description.trim();
    await doc.save();
    res.json({ success: true, points: doc.points });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: DELETE /api/legal/:type/points/:pointId
router.delete('/:type/points/:pointId', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { type, pointId } = req.params;
    const doc = await ensureDoc(type);
    doc.points = doc.points.filter(p => String(p._id) !== String(pointId));
    await doc.save();
    res.json({ success: true, points: doc.points });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
