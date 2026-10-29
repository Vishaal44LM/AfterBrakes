import dotenv from 'dotenv';
dotenv.config();

export interface CreatePGOrderInput {
  appId?: string;
  secretKey?: string;
  orderId: string;
  orderAmount: number;
  orderCurrency?: string;
  customerDetails: {
    customerId: string;
    customerPhone: string;
    customerEmail: string;
    customerName: string;
  };
  returnUrl: string;
}

export function getCashfreePGBaseUrl(): string {
  const env = (process.env.CASHFREE_PG_ENV || 'TEST').toUpperCase();
  return env === 'PROD'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';
}

/**
 * Creates an order on Cashfree Payment Gateway to generate payment_session_id
 * for the official Cashfree Hosted Checkout page / Drop SDK.
 */
export async function createCashfreePGOrder(input: CreatePGOrderInput): Promise<{
  success: boolean;
  paymentSessionId?: string;
  orderId?: string;
  message?: string;
  raw?: any;
}> {
  const appId = (input.appId || process.env.CASHFREE_PG_APP_ID || process.env.CASHFREE_PAYOUT_CLIENT_ID || '').trim();
  const secretKey = (input.secretKey || process.env.CASHFREE_PG_SECRET_KEY || process.env.CASHFREE_PAYOUT_CLIENT_SECRET || '').trim();
  const baseUrl = getCashfreePGBaseUrl();

  const phone = (input.customerDetails.customerPhone || '9876543210').replace(/\D+/g, '').slice(-10) || '9876543210';
  const email = input.customerDetails.customerEmail || 'customer@afterbrakes.com';
  const name = input.customerDetails.customerName || 'Customer';

  const payload = {
    order_id: input.orderId,
    order_amount: Math.max(1, Math.round(input.orderAmount)),
    order_currency: input.orderCurrency || 'INR',
    customer_details: {
      customer_id: input.customerDetails.customerId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50),
      customer_phone: phone,
      customer_email: email,
      customer_name: name
    },
    order_meta: {
      return_url: input.returnUrl
    }
  };

  try {
    const res = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'x-client-id': appId,
        'x-client-secret': secretKey,
        'x-api-version': '2023-08-01',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data: any = await res.json();

    if (data.payment_session_id) {
      return {
        success: true,
        paymentSessionId: data.payment_session_id,
        orderId: data.order_id,
        raw: data
      };
    }

    console.warn('[Cashfree PG] Order creation response:', data);
    return {
      success: false,
      message: data.message || 'Failed to create Cashfree payment order',
      raw: data
    };
  } catch (err: any) {
    console.error('[Cashfree PG] Order creation exception:', err);
    return {
      success: false,
      message: err.message || 'Network error reaching Cashfree Payment Gateway',
      raw: err
    };
  }
}
