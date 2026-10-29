import dotenv from 'dotenv';
dotenv.config();

import { addCashfreeBeneficiary, AddBeneficiaryInput, getCashfreeBeneficiary } from '../services/cashfreePayout.service';

/**
 * CLI Script to create a Cashfree Payout Beneficiary
 * 
 * Usage:
 *   npx tsx src/scripts/createCashfreeBeneficiary.ts \
 *     --name "Kishan Thennarasu" \
 *     --account "123456789012" \
 *     --ifsc "HDFC0000001" \
 *     --email "dealer@afterbrakes.com" \
 *     --phone "9876543210"
 */

function parseArgs(): Partial<AddBeneficiaryInput> {
  const args = process.argv.slice(2);
  const result: any = {};

  for (let i = 0; i < args.length; i++) {
    const key = args[i].replace(/^--?/, '');
    const val = args[i + 1];
    if (val && !val.startsWith('--')) {
      if (key === 'name' || key === 'holder') result.name = val;
      else if (key === 'account' || key === 'acc') result.bankAccount = val;
      else if (key === 'ifsc') result.ifsc = val;
      else if (key === 'email') result.email = val;
      else if (key === 'phone') result.phone = val;
      else if (key === 'bene' || key === 'beneId') result.beneId = val;
      i++;
    }
  }

  return result;
}

async function main() {
  console.log('====================================================');
  console.log('⚡ Cashfree Payouts: Create Beneficiary Account Script');
  console.log('====================================================\n');

  const parsed = parseArgs();
  const beneId = parsed.beneId || `dealer_${Date.now()}`;

  const input: AddBeneficiaryInput = {
    beneId,
    name: parsed.name || 'Kishan Thennarasu',
    bankAccount: parsed.bankAccount || '123456789012',
    ifsc: parsed.ifsc || 'HDFC0000001',
    email: parsed.email || 'dealer.payout@afterbrakes.com',
    phone: parsed.phone || '9876543210'
  };

  console.log('📋 Input Details:');
  console.log(` - Beneficiary ID: ${input.beneId}`);
  console.log(` - Account Holder: ${input.name}`);
  console.log(` - Bank Account:   ${input.bankAccount}`);
  console.log(` - IFSC Code:      ${input.ifsc}`);
  console.log(` - Email:          ${input.email}`);
  console.log(` - Phone:          ${input.phone}\n`);

  console.log('🚀 Calling Cashfree Payouts API (/addBeneficiary)...');
  const result = await addCashfreeBeneficiary(input);

  if (result.success && result.beneId) {
    console.log('\n✅ SUCCESS: Cashfree Beneficiary created successfully!');
    console.log(`🆔 Beneficiary ID (account_id): ${result.beneId}`);
    console.log(`💬 Message: ${result.message}`);
    console.log('📄 Full Response:\n', JSON.stringify(result.raw, null, 2));

    try {
      console.log('\n🔍 Verifying beneficiary from Cashfree API...');
      const check = await getCashfreeBeneficiary(result.beneId);
      console.log('Verified Beneficiary Details:', JSON.stringify(check, null, 2));
    } catch {}
  } else {
    console.error('\n❌ FAILED to add Beneficiary:');
    console.error(`Message: ${result.message}`);
    if (result.raw) {
      console.error('Raw Response:', JSON.stringify(result.raw, null, 2));
    }
  }

  console.log('\n====================================================');
}

main().catch(console.error);
