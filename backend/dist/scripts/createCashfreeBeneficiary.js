"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const cashfreePayout_service_1 = require("../services/cashfreePayout.service");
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
function parseArgs() {
    const args = process.argv.slice(2);
    const result = {};
    for (let i = 0; i < args.length; i++) {
        const key = args[i].replace(/^--?/, '');
        const val = args[i + 1];
        if (val && !val.startsWith('--')) {
            if (key === 'name' || key === 'holder')
                result.name = val;
            else if (key === 'account' || key === 'acc')
                result.bankAccount = val;
            else if (key === 'ifsc')
                result.ifsc = val;
            else if (key === 'email')
                result.email = val;
            else if (key === 'phone')
                result.phone = val;
            else if (key === 'bene' || key === 'beneId')
                result.beneId = val;
            i++;
        }
    }
    return result;
}
function main() {
    return __awaiter(this, void 0, void 0, function* () {
        console.log('====================================================');
        console.log('⚡ Cashfree Payouts: Create Beneficiary Account Script');
        console.log('====================================================\n');
        const parsed = parseArgs();
        const beneId = parsed.beneId || `dealer_${Date.now()}`;
        const input = {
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
        const result = yield (0, cashfreePayout_service_1.addCashfreeBeneficiary)(input);
        if (result.success && result.beneId) {
            console.log('\n✅ SUCCESS: Cashfree Beneficiary created successfully!');
            console.log(`🆔 Beneficiary ID (account_id): ${result.beneId}`);
            console.log(`💬 Message: ${result.message}`);
            console.log('📄 Full Response:\n', JSON.stringify(result.raw, null, 2));
            try {
                console.log('\n🔍 Verifying beneficiary from Cashfree API...');
                const check = yield (0, cashfreePayout_service_1.getCashfreeBeneficiary)(result.beneId);
                console.log('Verified Beneficiary Details:', JSON.stringify(check, null, 2));
            }
            catch (_a) { }
        }
        else {
            console.error('\n❌ FAILED to add Beneficiary:');
            console.error(`Message: ${result.message}`);
            if (result.raw) {
                console.error('Raw Response:', JSON.stringify(result.raw, null, 2));
            }
        }
        console.log('\n====================================================');
    });
}
main().catch(console.error);
