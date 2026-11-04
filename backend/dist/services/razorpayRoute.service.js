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
exports.createRazorpayLinkedAccount = createRazorpayLinkedAccount;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
/**
 * Creates a Razorpay Route Linked Account for automated payouts.
 * Uses Razorpay v2 Accounts API with Composite Settlement Bank Account details.
 */
function createRazorpayLinkedAccount(input) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e;
        const keyId = process.env.RAZORPAY_KEY_ID || 'rzp_test_TtfrrSliOimXfs';
        const keySecret = process.env.RAZORPAY_KEY_SECRET || 'CBoR7d84QmKafB1oeED0Toqg';
        const holderName = (input.accountHolderName || '').trim();
        const accNumber = (input.accountNumber || '').trim().replace(/\s+/g, '');
        const ifsc = (input.ifscCode || '').trim().toUpperCase();
        const pan = (input.panNumber || '').trim().toUpperCase();
        const email = (input.email || '').trim() || 'host.payout@afterbrakes.com';
        const phone = (input.phone || '').trim().replace(/\D+/g, '').slice(-10) || '9876543210';
        const businessName = (input.businessName || '').trim() || holderName;
        if (!holderName || !accNumber || !ifsc || !pan) {
            return {
                success: false,
                message: 'Missing required payout fields: Account Holder Name, Account Number, IFSC, and PAN are mandatory.'
            };
        }
        const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        // Payload for Razorpay Route Composite Account Onboarding (v2/accounts)
        const payload = {
            type: 'route',
            business_type: 'individual',
            legal_business_name: businessName || holderName,
            customer_facing_business_name: businessName || holderName,
            contact_name: holderName,
            email,
            phone,
            tnc_accepted: true,
            reference_id: input.referenceId || `ref_${Date.now()}`,
            profile: {
                category: 'services',
                subcategory: 'automobile',
                addresses: {
                    registered: {
                        street1: input.street1 || 'Grand Southern Trunk Road',
                        city: input.city || 'Chennai',
                        state: input.state || 'Tamil Nadu',
                        postal_code: input.postalCode || '603202',
                        country: 'IN'
                    }
                }
            },
            legal_info: {
                pan
            },
            notes: {
                onboarding_platform: 'After Brakes Host Portal',
                holder_name: holderName,
                pan
            },
            settlement_accounts: [
                {
                    method: 'bank_account',
                    bank_account: {
                        account_number: accNumber,
                        beneficiary_name: holderName,
                        code_type: 'ifsc',
                        code: ifsc,
                        currency: 'INR',
                        is_default: true
                    }
                }
            ]
        };
        try {
            const response = yield fetch('https://api.razorpay.com/v2/accounts', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: authHeader
                },
                body: JSON.stringify(payload)
            });
            const data = yield response.json();
            if (response.ok && data.id) {
                console.log(`[Razorpay Route] Successfully created Linked Account: ${data.id}`);
                return {
                    success: true,
                    accountId: data.id,
                    status: data.status || 'created',
                    message: 'Razorpay Linked Account created successfully',
                    raw: data
                };
            }
            // Handle Route not enabled error
            console.warn('[Razorpay Route] API response error:', data);
            const isRouteNotEnabled = ((_b = (_a = data.error) === null || _a === void 0 ? void 0 : _a.description) === null || _b === void 0 ? void 0 : _b.includes('Route feature not enabled')) ||
                ((_c = data.error) === null || _c === void 0 ? void 0 : _c.step) === 'linked_account_create';
            if (isRouteNotEnabled) {
                // In Test Mode when Route product has not been activated on the Razorpay Dashboard yet
                console.warn('⚠️ Notice: Razorpay Route is not yet enabled on your merchant account. Go to Razorpay Dashboard -> Route or contact Razorpay support to enable Route in Test Mode.');
                // Return informative result
                return {
                    success: false,
                    error: data.error,
                    message: ((_d = data.error) === null || _d === void 0 ? void 0 : _d.description) ||
                        'Route feature not enabled for this Razorpay merchant account. Please enable Route in your Razorpay Dashboard.',
                    raw: data
                };
            }
            return {
                success: false,
                error: data.error,
                message: ((_e = data.error) === null || _e === void 0 ? void 0 : _e.description) || 'Failed to create Razorpay Linked Account',
                raw: data
            };
        }
        catch (error) {
            console.error('[Razorpay Route] Network/System error during account creation:', error);
            return {
                success: false,
                message: error.message || 'Internal connection error calling Razorpay Route API',
                error
            };
        }
    });
}
