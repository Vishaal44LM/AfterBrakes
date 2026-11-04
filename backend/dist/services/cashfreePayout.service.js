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
exports.getCashfreePayoutBaseUrl = getCashfreePayoutBaseUrl;
exports.getCashfreeAuthToken = getCashfreeAuthToken;
exports.addCashfreeBeneficiary = addCashfreeBeneficiary;
exports.getCashfreeBeneficiary = getCashfreeBeneficiary;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
let cachedToken = null;
let tokenExpiryTimestamp = 0;
function getCashfreePayoutBaseUrl() {
    const env = (process.env.CASHFREE_PAYOUT_ENV || 'TEST').toUpperCase();
    return env === 'PROD'
        ? 'https://payout-api.cashfree.com/payout/v1'
        : 'https://payout-gamma.cashfree.com/payout/v1';
}
/**
 * Generates or retrieves a valid cached Cashfree Payout JWT Bearer token
 */
function getCashfreeAuthToken() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const now = Math.floor(Date.now() / 1000);
        if (cachedToken && tokenExpiryTimestamp > now + 60) {
            return cachedToken;
        }
        const clientId = process.env.CASHFREE_PAYOUT_CLIENT_ID || 'CF11324436DBHLDHNUAQ9S73A6V5D0';
        const clientSecret = process.env.CASHFREE_PAYOUT_CLIENT_SECRET || 'cfsk_ma_test_53105c4e111cb7e25d7224507232f0f4_4d12acc2';
        const baseUrl = getCashfreePayoutBaseUrl();
        const res = yield fetch(`${baseUrl}/authorize`, {
            method: 'POST',
            headers: {
                'X-Client-Id': clientId,
                'X-Client-Secret': clientSecret
            }
        });
        const data = yield res.json();
        if (data.status === 'SUCCESS' && ((_a = data.data) === null || _a === void 0 ? void 0 : _a.token)) {
            cachedToken = data.data.token;
            tokenExpiryTimestamp = data.data.expiry || (now + 300);
            return cachedToken;
        }
        console.error('[Cashfree Payout] Authorization failed:', data);
        throw new Error(data.message || 'Failed to authenticate with Cashfree Payout API');
    });
}
/**
 * Registers a dealer as a Cashfree Beneficiary for automated bank payouts
 */
function addCashfreeBeneficiary(input) {
    return __awaiter(this, void 0, void 0, function* () {
        const holderName = (input.name || '').trim();
        const accNum = (input.bankAccount || '').trim().replace(/\s+/g, '');
        const ifsc = (input.ifsc || '').trim().toUpperCase();
        const beneId = (input.beneId || `bene_${Date.now()}`).trim().replace(/[^a-zA-Z0-9_-]/g, '_');
        const email = (input.email || '').trim() || 'dealer.payout@afterbrakes.com';
        const phone = (input.phone || '').trim().replace(/\D+/g, '').slice(-10) || '9876543210';
        if (!holderName || !accNum || !ifsc) {
            return {
                success: false,
                message: 'Account Holder Name, Bank Account Number, and IFSC are required.'
            };
        }
        try {
            const token = yield getCashfreeAuthToken();
            const baseUrl = getCashfreePayoutBaseUrl();
            const payload = {
                beneId,
                name: holderName,
                email,
                phone,
                bankAccount: accNum,
                ifsc,
                address1: input.address1 || 'Grand Southern Trunk Road',
                city: input.city || 'Chennai',
                state: input.state || 'Tamil Nadu',
                pincode: input.pincode || '603202'
            };
            const res = yield fetch(`${baseUrl}/addBeneficiary`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
            const data = yield res.json();
            // 200 SUCCESS or 409 (Beneficiary already exists)
            if (data.status === 'SUCCESS' || data.subCode === '200') {
                console.log(`[Cashfree Payout] Successfully registered beneficiary: ${beneId}`);
                return {
                    success: true,
                    beneId,
                    subCode: data.subCode,
                    message: data.message || 'Beneficiary registered successfully',
                    raw: data
                };
            }
            // If beneficiary with this ID already exists, consider it connected
            if (data.subCode === '409' || (data.message && data.message.toLowerCase().includes('already exists'))) {
                console.log(`[Cashfree Payout] Beneficiary ${beneId} already exists in Cashfree.`);
                return {
                    success: true,
                    beneId,
                    subCode: '409',
                    message: 'Beneficiary already registered with Cashfree',
                    raw: data
                };
            }
            console.warn('[Cashfree Payout] addBeneficiary returned error:', data);
            return {
                success: false,
                subCode: data.subCode,
                message: data.message || 'Failed to add beneficiary to Cashfree',
                raw: data
            };
        }
        catch (err) {
            console.error('[Cashfree Payout] addBeneficiary exception:', err);
            return {
                success: false,
                message: err.message || 'Network error connecting to Cashfree Payouts',
                error: err
            };
        }
    });
}
/**
 * Fetches beneficiary details by ID
 */
function getCashfreeBeneficiary(beneId) {
    return __awaiter(this, void 0, void 0, function* () {
        const token = yield getCashfreeAuthToken();
        const baseUrl = getCashfreePayoutBaseUrl();
        const res = yield fetch(`${baseUrl}/getBeneficiary/${encodeURIComponent(beneId)}`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        return yield res.json();
    });
}
