import dotenv from 'dotenv';
dotenv.config();

let cachedToken: string | null = null;
let tokenExpiryTimestamp: number = 0;

export interface AddBeneficiaryInput {
  beneId: string;
  name: string;
  email?: string;
  phone?: string;
  bankAccount: string;
  ifsc: string;
  address1?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface BeneficiaryResult {
  success: boolean;
  beneId?: string;
  subCode?: string;
  message?: string;
  raw?: any;
  error?: any;
}

export function getCashfreePayoutBaseUrl(): string {
  const env = (process.env.CASHFREE_PAYOUT_ENV || 'TEST').toUpperCase();
  return env === 'PROD'
    ? 'https://payout-api.cashfree.com/payout/v1'
    : 'https://payout-gamma.cashfree.com/payout/v1';
}

/**
 * Generates or retrieves a valid cached Cashfree Payout JWT Bearer token
 */
export async function getCashfreeAuthToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && tokenExpiryTimestamp > now + 60) {
    return cachedToken;
  }

  const clientId = process.env.CASHFREE_PAYOUT_CLIENT_ID || 'CF11324436DBHLDHNUAQ9S73A6V5D0';
  const clientSecret = process.env.CASHFREE_PAYOUT_CLIENT_SECRET || 'cfsk_ma_test_53105c4e111cb7e25d7224507232f0f4_4d12acc2';
  const baseUrl = getCashfreePayoutBaseUrl();

  const res = await fetch(`${baseUrl}/authorize`, {
    method: 'POST',
    headers: {
      'X-Client-Id': clientId,
      'X-Client-Secret': clientSecret
    }
  });

  const data: any = await res.json();

  if (data.status === 'SUCCESS' && data.data?.token) {
    cachedToken = data.data.token;
    tokenExpiryTimestamp = data.data.expiry || (now + 300);
    return cachedToken as string;
  }

  console.error('[Cashfree Payout] Authorization failed:', data);
  throw new Error(data.message || 'Failed to authenticate with Cashfree Payout API');
}

/**
 * Registers a dealer as a Cashfree Beneficiary for automated bank payouts
 */
export async function addCashfreeBeneficiary(
  input: AddBeneficiaryInput
): Promise<BeneficiaryResult> {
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
    const token = await getCashfreeAuthToken();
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

    const res = await fetch(`${baseUrl}/addBeneficiary`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data: any = await res.json();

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
  } catch (err: any) {
    console.error('[Cashfree Payout] addBeneficiary exception:', err);
    return {
      success: false,
      message: err.message || 'Network error connecting to Cashfree Payouts',
      error: err
    };
  }
}

/**
 * Fetches beneficiary details by ID
 */
export async function getCashfreeBeneficiary(beneId: string): Promise<any> {
  const token = await getCashfreeAuthToken();
  const baseUrl = getCashfreePayoutBaseUrl();

  const res = await fetch(`${baseUrl}/getBeneficiary/${encodeURIComponent(beneId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  return await res.json();
}
