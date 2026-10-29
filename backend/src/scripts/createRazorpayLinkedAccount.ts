import dotenv from 'dotenv';
dotenv.config();

import { createRazorpayLinkedAccount, CreateLinkedAccountInput } from '../services/razorpayRoute.service';

/**
 * CLI Script to create a Razorpay Route Linked Account
 * 
 * Usage:
 *   npx tsx src/scripts/createRazorpayLinkedAccount.ts \
 *     --holder "Priya Sharma" \
 *     --account "912345678901" \
 *     --ifsc "HDFC0000317" \
 *     --pan "ABCDE1234F" \
 *     --email "priya@example.com" \
 *     --phone "9812345678"
 */

function parseArgs(): Partial<CreateLinkedAccountInput> {
  const args = process.argv.slice(2);
  const result: any = {};

  for (let i = 0; i < args.length; i++) {
    const key = args[i].replace(/^--?/, '');
    const val = args[i + 1];
    if (val && !val.startsWith('--')) {
      if (key === 'holder' || key === 'name') result.accountHolderName = val;
      else if (key === 'account' || key === 'acc') result.accountNumber = val;
      else if (key === 'ifsc') result.ifscCode = val;
      else if (key === 'pan') result.panNumber = val;
      else if (key === 'email') result.email = val;
      else if (key === 'phone') result.phone = val;
      else if (key === 'business') result.businessName = val;
      i++;
    }
  }

  return result;
}

async function main() {
  console.log('====================================================');
  console.log('⚡ Razorpay Route: Create Linked Account Script');
  console.log('====================================================\n');

  const parsed = parseArgs();

  // Default test sample if not provided
  const input: CreateLinkedAccountInput = {
    accountHolderName: parsed.accountHolderName || 'Kishan Thennarasu',
    accountNumber: parsed.accountNumber || '123456789012',
    ifscCode: parsed.ifscCode || 'HDFC0000001',
    panNumber: parsed.panNumber || 'ABCDE1234F',
    email: parsed.email || 'dealer.payout@afterbrakes.com',
    phone: parsed.phone || '9876543210',
    businessName: parsed.businessName || 'After Brakes Partner'
  };

  console.log('📋 Input Details:');
  console.log(` - Account Holder: ${input.accountHolderName}`);
  console.log(` - Bank Account:   ${input.accountNumber}`);
  console.log(` - IFSC Code:      ${input.ifscCode}`);
  console.log(` - PAN Number:      ${input.panNumber}`);
  console.log(` - Email:          ${input.email}`);
  console.log(` - Phone:          ${input.phone}\n`);

  console.log('🚀 Calling Razorpay Route API (POST /v2/accounts)...');
  const result = await createRazorpayLinkedAccount(input);

  if (result.success && result.accountId) {
    console.log('\n✅ SUCCESS: Razorpay Linked Account created!');
    console.log(`🆔 Generated Account ID: ${result.accountId}`);
    console.log('📄 Full Response:\n', JSON.stringify(result.raw, null, 2));
  } else {
    console.error('\n❌ FAILED to create Linked Account:');
    console.error(`Message: ${result.message}`);
    if (result.error) {
      console.error('Error Details:', JSON.stringify(result.error, null, 2));
    }
    if (result.raw) {
      console.error('Raw Response:', JSON.stringify(result.raw, null, 2));
    }

    if (result.error?.description?.includes('Route feature not enabled')) {
      console.log('\n💡 Resolution:');
      console.log('1. Log into your Razorpay Dashboard (https://dashboard.razorpay.com).');
      console.log('2. Navigate to "Route" from the sidebar.');
      console.log('3. Complete Route activation / toggle Route on for Test Mode.');
    }
  }

  console.log('\n====================================================');
}

main().catch(console.error);
