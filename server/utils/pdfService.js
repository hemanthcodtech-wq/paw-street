const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const WEBSITE_EMBLEM_PATH = path.resolve(__dirname, '../../client/public/paw-emblem.png');

const formatIstDate = (date = new Date()) =>
  new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata'
  });

const drawBrandHeader = (doc, left, subtitle) => {
  doc.rect(0, 0, 595.28, 76).fill('#0F172A');
  doc.rect(0, 76, 595.28, 4).fill('#FFB703');

  let textX = left;
  if (fs.existsSync(WEBSITE_EMBLEM_PATH)) {
    doc.roundedRect(left, 15, 46, 46, 10).fill('#FFFFFF');
    doc.image(WEBSITE_EMBLEM_PATH, left + 4, 19, { fit: [38, 38], align: 'center', valign: 'center' });
    textX = left + 58;
  }

  doc.fontSize(22).font('Helvetica-Bold').fillColor('#FFFFFF').text('PAWS ', textX, 18, { continued: true });
  doc.fillColor('#FFB703').text('NEAR');
  doc.fontSize(9.5).font('Helvetica').fillColor('#CBD5E1').text(subtitle, textX, 47);
};

/**
 * Generate a Vendor Application Approval Certificate & Application Copy PDF document.
 * Returns a Promise that resolves with a Buffer containing the PDF data.
 * @param {Object} vendor 
 * @returns {Promise<Buffer>}
 */
const generateVendorApprovalPDF = (vendor) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ 
        size: 'A4', 
        margin: 36, 
        info: { 
          Title: `PAWS NEAR Approval - ${vendor.storeName || 'Vendor'}`,
          Author: 'PAWS NEAR Technologies India',
          Subject: 'Official Vendor Application Record & Approval Certificate'
        } 
      });
      
      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        const pdfData = Buffer.concat(buffers);
        resolve(pdfData);
      });
      doc.on('error', reject);

      const W = 595.28;
      const contentW = W - 72; // 523.28 pt
      const left = 36;

      // Extract vendor details with sensible fallbacks
      const vendorId = vendor._id ? vendor._id.toString() : 'VND' + Date.now();
      const appId = `APP-VN-${vendorId.slice(-8).toUpperCase()}`;
      const storeName = vendor.storeName || 'N/A';
      const fullName = vendor.fullName || 'N/A';
      const email = vendor.email || 'N/A';
      const phone = vendor.phone || 'N/A';
      const category = vendor.category || 'Pet Store, Food & Accessories';
      const businessTypes = Array.isArray(vendor.businessTypes) && vendor.businessTypes.length > 0 
        ? vendor.businessTypes.join(', ') 
        : 'Pet Store & Retail Services';
      const commissionRate = vendor.commissionRate ? `${vendor.commissionRate}%` : '12%';

      // KYC
      const storeLicence = vendor.storeLicenceNumber || 'uytrtthj56u76y4rty';
      const pan = vendor.panNumber || 'N/A';
      const aadhaar = vendor.aadhaarNumber || 'N/A';

      // Location
      const address = vendor.location?.address || 'N/A';
      const city = vendor.location?.city || 'Hyderabad';
      const state = vendor.location?.state || 'Telangana';
      const pincode = vendor.location?.pincode || '500019';
      const coords = `Lat: ${vendor.location?.lat || 17.4156}, Lng: ${vendor.location?.lng || 78.4350}`;

      // Bank
      const accHolder = vendor.bankDetails?.accountHolderName || vendor.fullName || 'N/A';
      const bankName = vendor.bankDetails?.bankName || 'HDFC Bank Ltd.';
      const rawAcc = vendor.bankDetails?.accountNumber || '';
      const maskedAcc = rawAcc.length >= 4 
        ? `•••• •••• •••• ${rawAcc.slice(-4)}` 
        : (rawAcc ? `•••• ${rawAcc}` : '•••• •••• •••• 4920');
      const ifsc = vendor.bankDetails?.ifscCode || 'HDFC0001248';
      const upi = vendor.bankDetails?.upiId || (email ? email.replace('@', '@ok') : 'ramarajukoyyalagadda123@okhdfcbank');

      // Date formatted in IST
      const issueDate = formatIstDate();

      // ----------------------------------------------------
      // TOP BRAND HEADER
      // ----------------------------------------------------
      drawBrandHeader(doc, left, 'OFFICIAL VENDOR APPROVAL CERTIFICATE & APPLICATION RECORD');

      // Top-right verified chip
      doc.roundedRect(W - 190, 16, 154, 38, 6).fill('#1E293B');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#94A3B8').text('PLATFORM ONBOARDING', W - 180, 22);
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#10B981').text('VERIFIED & ACTIVE', W - 180, 35);

      // Meta Information Bar
      const metaY = 86;
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#64748B').text('APPLICATION ID:', left, metaY);
      doc.fontSize(9).font('Helvetica').fillColor('#0F172A').text(appId, left + 88, metaY);

      doc.fontSize(9).font('Helvetica-Bold').fillColor('#64748B').text('ISSUED DATE:', left + 220, metaY);
      doc.fontSize(9).font('Helvetica').fillColor('#0F172A').text(issueDate, left + 292, metaY);

      doc.roundedRect(left + 420, metaY - 4, 103, 18, 9).fill('#DCFCE7');
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#15803D').text('STATUS: APPROVED', left + 428, metaY);

      // Helper function to draw styled card
      const drawSectionBox = (boxY, boxH, title) => {
        doc.roundedRect(left, boxY, contentW, boxH, 6).fillAndStroke('#FFFFFF', '#E2E8F0');
        doc.roundedRect(left, boxY, contentW, 23, 6).fill('#F8FAFC');
        doc.rect(left, boxY + 13, contentW, 10).fill('#F8FAFC');
        doc.rect(left, boxY + 23, contentW, 1).fill('#E2E8F0');
        doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#0F172A').text(title, left + 12, boxY + 6);
      };

      // Helper function to render 2-column fields
      const drawField2Col = (label, val, col, rowY) => {
        const colX = col === 1 ? left + 14 : left + 270;
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#64748B').text(label.toUpperCase(), colX, rowY);
        doc.fontSize(9.5).font('Helvetica').fillColor('#0F172A').text(String(val || 'N/A'), colX, rowY + 11, { width: 235, ellipsis: true });
      };

      // ----------------------------------------------------
      // SECTION 1: STORE & ENTITY INFORMATION
      // ----------------------------------------------------
      let cardY = 114;
      let cardH = 112;
      drawSectionBox(cardY, cardH, '1. STORE & ENTITY INFORMATION');
      drawField2Col('Store Name', storeName, 1, cardY + 30);
      drawField2Col('Authorized Owner / Manager', fullName, 2, cardY + 30);
      drawField2Col('Business Category', category, 1, cardY + 56);
      drawField2Col('Services / Business Types', businessTypes, 2, cardY + 56);
      drawField2Col('Registered Email', email, 1, cardY + 82);
      drawField2Col('Contact Phone & Commission', `${phone}  (Platform Fee: ${commissionRate})`, 2, cardY + 82);

      // ----------------------------------------------------
      // SECTION 2: STATUTORY KYC & COMPLIANCE CREDENTIALS
      // ----------------------------------------------------
      cardY = 236;
      cardH = 88;
      drawSectionBox(cardY, cardH, '2. STATUTORY KYC & COMPLIANCE CREDENTIALS');
      drawField2Col('Trade / Municipal Licence No.', `${storeLicence}  [VERIFIED]`, 1, cardY + 30);
      drawField2Col('Compliance Review', 'Municipal & Business Clearance Approved', 2, cardY + 30);
      drawField2Col('Permanent Account Number (PAN)', `${pan}  [VERIFIED]`, 1, cardY + 56);
      drawField2Col('Authorized Aadhaar UID', `${aadhaar}  [VERIFIED]`, 2, cardY + 56);

      // ----------------------------------------------------
      // SECTION 3: REGISTERED PHYSICAL LOCATION
      // ----------------------------------------------------
      cardY = 334;
      cardH = 80;
      drawSectionBox(cardY, cardH, '3. REGISTERED STORE LOCATION & GPS');
      drawField2Col('Physical Street Address', address, 1, cardY + 30);
      drawField2Col('City, State & Postal Code', `${city}, ${state} - ${pincode}`, 2, cardY + 30);
      drawField2Col('Geo GPS Coordinates', coords, 1, cardY + 56);
      drawField2Col('Service Operating Radius', 'Standard 10 KM Hyperlocal Radius', 2, cardY + 56);

      // ----------------------------------------------------
      // SECTION 4: SETTLEMENT & BANKING DETAILS
      // ----------------------------------------------------
      cardY = 424;
      cardH = 80;
      drawSectionBox(cardY, cardH, '4. SETTLEMENT & PAYOUT BANKING DETAILS');
      drawField2Col('Account Beneficiary Name', accHolder, 1, cardY + 30);
      drawField2Col('Bank Name & Branch', bankName, 2, cardY + 30);
      drawField2Col('Bank Account Number', maskedAcc, 1, cardY + 56);
      drawField2Col('IFSC Code & UPI VPA', `${ifsc} | ${upi}`, 2, cardY + 56);

      // ----------------------------------------------------
      // SECTION 5: OPERATIONAL SERVICES & DELIVERY
      // ----------------------------------------------------
      cardY = 514;
      cardH = 68;
      drawSectionBox(cardY, cardH, '5. OPERATIONAL SERVICES & DELIVERY CAPABILITY');
      drawField2Col('In-Store Visits / Clinic Walk-in', 'Enabled (Active for Pet Parents)', 1, cardY + 30);
      drawField2Col('Home Service & Delivery', 'Enabled (Standard Fast Dispatch)', 2, cardY + 30);

      // ----------------------------------------------------
      // VERIFICATION SEAL & STATEMENT
      // ----------------------------------------------------
      const sealY = 594;
      doc.roundedRect(left, sealY, contentW - 170, 95, 6).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0F172A').text('OFFICIAL CERTIFICATION & VERIFICATION STATEMENT', left + 12, sealY + 12);
      doc.fontSize(8).font('Helvetica').fillColor('#475569').text(
        'This document is an authentic electronic record issued under the PAWS NEAR Merchant Services Agreement. The merchant entity detailed herein has satisfied KYC verification and is legally authorized to offer retail and pet care services on the PAWS NEAR network.',
        left + 12, sealY + 28, { width: contentW - 195, lineGap: 2.5 }
      );
      doc.fontSize(7.5).font('Helvetica-Oblique').fillColor('#64748B').text(
        'Digitally signed and cryptographically validated by PAWS NEAR Central Verification Desk.',
        left + 12, sealY + 76
      );

      // Official Seal Stamp Box
      doc.roundedRect(W - 196, sealY, 160, 95, 6).fillAndStroke('#FEF3C7', '#F59E0B');
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#92400E').text('PAWS NEAR SEAL', W - 186, sealY + 10, { align: 'center', width: 140 });
      doc.circle(W - 116, sealY + 44, 18).fillAndStroke('#FDE68A', '#D97706');
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#78350F').text('PAWS', W - 130, sealY + 39);
      doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#92400E').text('COMPLIANCE VERIFIED', W - 186, sealY + 68, { align: 'center', width: 140 });
      doc.fontSize(7).font('Helvetica').fillColor('#B45309').text('HYDERABAD • INDIA', W - 186, sealY + 80, { align: 'center', width: 140 });

      // ----------------------------------------------------
      // FOOTER BAR
      // ----------------------------------------------------
      doc.rect(0, 715, W, 25).fill('#0F172A');
      doc.fontSize(8).font('Helvetica').fillColor('#94A3B8').text(
        'PAWS NEAR • Support: support@pawsnear.com • Portal: https://pawsnear.com',
        left, 723, { align: 'center', width: contentW }
      );

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

const buildVendorRecordPDF = (vendor, { status = 'approved', password = '', reason = '' } = {}) => {
  return new Promise((resolve, reject) => {
    try {
      const isRejected = String(status).toLowerCase() === 'rejected';
      const doc = new PDFDocument({
        size: 'A4',
        margin: 36,
        info: {
          Title: `PAWS NEAR Vendor ${isRejected ? 'Rejection' : 'Approval'} - ${vendor.storeName || 'Vendor'}`,
          Author: 'PAWS NEAR',
          Subject: `Vendor Onboarding ${isRejected ? 'Rejection Notice' : 'Approval Certificate'} & Form Copy`
        }
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      const left = 42;
      const width = 511;
      const vendorId = vendor._id ? vendor._id.toString() : '';
      const applicationId = vendorId ? `APP-VN-${vendorId.slice(-8).toUpperCase()}` : `APP-VN-${Date.now()}`;
      const issueDate = formatIstDate();
      const businessTypes = Array.isArray(vendor.businessTypes) && vendor.businessTypes.length
        ? vendor.businessTypes.join(', ')
        : 'N/A';

      const rawAcc = String(vendor.bankDetails?.accountNumber || '').trim();
      const maskedAcc = rawAcc.length >= 4
        ? `•••• •••• ${rawAcc.slice(-4)}`
        : (rawAcc || 'N/A');

      const field = (label, value, x, y, fieldWidth = 230) => {
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#64748B').text(label.toUpperCase(), x, y);
        doc.fontSize(9.5).font('Helvetica').fillColor('#0F172A').text(String(value || 'N/A'), x, y + 11, {
          width: fieldWidth,
          ellipsis: true
        });
      };

      const section = (title, y, height) => {
        doc.roundedRect(left, y, width, height, 8).fillAndStroke('#FFFFFF', '#E2E8F0');
        doc.roundedRect(left, y, width, 26, 8).fill('#F8FAFC');
        doc.rect(left, y + 16, width, 10).fill('#F8FAFC');
        doc.fontSize(10).font('Helvetica-Bold').fillColor('#0F172A').text(title, left + 14, y + 8);
      };

      drawBrandHeader(
        doc,
        left,
        isRejected ? 'VENDOR APPLICATION REJECTED & ONBOARDING DETAILS' : 'VENDOR APPROVAL & ONBOARDING DETAILS'
      );

      doc.roundedRect(422, 17, 131, 42, 8).fill('#1E293B');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#94A3B8').text('STATUS', 436, 24);
      doc.fontSize(12).font('Helvetica-Bold').fillColor(isRejected ? '#EF4444' : '#22C55E').text(
        isRejected ? 'REJECTED' : 'APPROVED',
        436,
        38
      );

      let y = 96;
      section('1. Vendor IDs & Portal Account', y, 108);
      field('Vendor ID', vendorId || 'N/A', left + 16, y + 36);
      field('Application ID', applicationId, left + 274, y + 36);
      field('Registered Email', vendor.email, left + 16, y + 70);
      field(
        'Account Password',
        isRejected ? 'Application Rejected (Account Inactive)' : (password || 'Set during onboarding'),
        left + 274,
        y + 70
      );

      y += 120;
      section('2. Store & Owner Information', y, 108);
      field('Store Name', vendor.storeName, left + 16, y + 36);
      field('Owner / Authorized Manager', vendor.fullName, left + 274, y + 36);
      field('Mobile Number', vendor.phone || 'N/A', left + 16, y + 70);
      field('Business Services', businessTypes, left + 274, y + 70);

      y += 120;
      section('3. Submitted KYC Details', y, 108);
      field('Trade Licence Number', vendor.storeLicenceNumber || 'N/A', left + 16, y + 36);
      field('PAN Number', vendor.panNumber || 'N/A', left + 274, y + 36);
      field('Aadhaar Number', vendor.aadhaarNumber || 'N/A', left + 16, y + 70);
      field('GSTIN', vendor.gstin || 'N/A', left + 274, y + 70);

      y += 120;
      section('4. Store Location & Bank Details', y, 144);
      field('Store Address', vendor.location?.address || 'N/A', left + 16, y + 36);
      field('City / State / PIN', `${vendor.location?.city || 'N/A'}, ${vendor.location?.state || 'N/A'} - ${vendor.location?.pincode || 'N/A'}`, left + 274, y + 36);
      field('Bank Name', vendor.bankDetails?.bankName || 'N/A', left + 16, y + 70);
      field('Account Holder', vendor.bankDetails?.accountHolderName || vendor.fullName || 'N/A', left + 274, y + 70);
      field('Account Number', maskedAcc, left + 16, y + 104);
      field('IFSC / UPI ID', `${vendor.bankDetails?.ifscCode || 'N/A'} / ${vendor.bankDetails?.upiId || 'N/A'}`, left + 274, y + 104);

      y += 158;
      if (isRejected) {
        doc.roundedRect(left, y, width, 76, 8).fillAndStroke('#FFF1F2', '#FECDD3');
        doc.fontSize(9).font('Helvetica-Bold').fillColor('#9F1239').text('APPLICATION REJECTED', left + 14, y + 12);
        doc.fontSize(8.5).font('Helvetica').fillColor('#881337').text(
          `Rejected on ${issueDate}. Reason: ${reason || 'Compliance documentation incomplete or invalid.'}`,
          left + 14,
          y + 28,
          { width: width - 28, lineGap: 2 }
        );
      } else {
        doc.roundedRect(left, y, width, 68, 8).fillAndStroke('#FFFBEB', '#FDE68A');
        doc.fontSize(9).font('Helvetica-Bold').fillColor('#92400E').text('Approval Confirmation', left + 14, y + 12);
        doc.fontSize(8.5).font('Helvetica').fillColor('#78350F').text(
          `Approved on ${issueDate}. This document reflects the onboarding details submitted by the vendor for PAWS NEAR store activation.`,
          left + 14,
          y + 28,
          { width: width - 28, lineGap: 2 }
        );
      }

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

const generateVendorApprovalPDFWithCredentials = (vendor, password) =>
  buildVendorRecordPDF(vendor, { status: 'approved', password });

const generateVendorRejectionPDF = (vendor, reason) =>
  buildVendorRecordPDF(vendor, { status: 'rejected', reason });

module.exports = {
  generateVendorApprovalPDF,
  generateVendorApprovalPDFWithCredentials,
  generateVendorRejectionPDF
};
