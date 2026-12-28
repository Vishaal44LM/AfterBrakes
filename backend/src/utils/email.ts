import crypto from 'crypto';
import nodemailer, { Transporter } from 'nodemailer';
import { AFTERBRAKES_EMAIL_COVER_BASE64 } from '../assets/emailCoverBase64';

const DEFAULT_COVER_URL = 'https://afterbrakes.in/email-cover.jpg';
export const EMAIL_COVER_URL = (process.env.EMAIL_COVER_URL || DEFAULT_COVER_URL).trim();
export const EMAIL_LOGO_URL = EMAIL_COVER_URL;
export const EMAIL_BACKEND_COVER_URL = 'https://api.afterbrakes.in/email-cover.jpg';
const EMAIL_CID = 'afterbrakes-cover@afterbrakes.in';

let sharedTransporter: Transporter | null = null;

function renderEmailHeaderLogo(src: string): string {
  return `
    <div style="text-align: left; margin: 0 0 24px 0;">
      <img
        src="${src}"
        alt="After Brakes"
        width="200"
        height="95"
        style="display: block; width: 200px; max-width: 65%; height: auto; margin: 0; border: 0; outline: none; border-radius: 12px; vertical-align: top; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 18px; font-weight: 800; color: #ffffff;"
      />
    </div>
  `;
}

function renderEmailDocument(innerHtml: string, maxWidth = 480): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
</head>
<body style="margin: 0; padding: 16px; background-color: #0b0b0d;">
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: ${maxWidth}px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 32px 28px; border-radius: 20px; border: 1px solid #282828;">
    ${renderEmailHeaderLogo(EMAIL_COVER_URL)}
    ${innerHtml}
    <div style="border-top: 1px solid #282828; padding-top: 18px; font-size: 12px; color: #888888; text-align: left;">
      After Brakes - Student Pooling and Self-Drive Rentals
    </div>
  </div>
</body>
</html>`;
}

interface EmailAttachmentPayload {
  filename: string;
  content: string; // base64
}

async function dispatchEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: EmailAttachmentPayload[];
  timeoutMs?: number;
  label: string;
}): Promise<{ provider: 'resend' | 'brevo' | 'smtp'; id: string } | null> {
  const timeoutMs = params.timeoutMs ?? 5000;
  const replyToEmail = (process.env.EMAIL_REPLY_TO || 'auth@afterbrakes.in').trim();
  const entityRefId = crypto.randomUUID();

  // 1. Primary: Resend HTTP API over Port 443 (verified afterbrakes.in SPF/DKIM/DMARC)
  if (process.env.RESEND_API_KEY) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: (process.env.RESEND_FROM || 'After Brakes <auth@afterbrakes.in>').trim(),
          reply_to: replyToEmail,
          to: params.to,
          subject: params.subject,
          text: params.text,
          html: params.html,
          headers: {
            'X-Entity-Ref-ID': entityRefId,
          },
          ...(params.attachments?.length ? { attachments: params.attachments } : {}),
        }),
      });
      const data: any = await res.json();
      if (res.ok) {
        console.log(`[Email Service - Resend] ${params.label} sent to ${params.to}. ID: ${data?.id}`);
        return { provider: 'resend', id: data?.id || 'resend_success' };
      }
      console.warn(`[Email Service - Resend] ${params.label} error:`, data);
    } catch (httpErr: any) {
      console.warn(`[Email Service - Resend] ${params.label} HTTP failed:`, httpErr?.message || httpErr);
    }
  }

  // 2. Secondary Fallback: Brevo HTTP API using verified domain sender (avoid @gmail.com DMARC failure)
  if (process.env.BREVO_API_KEY) {
    try {
      const brevoFrom = (process.env.BREVO_FROM_EMAIL || 'auth@afterbrakes.in').trim();
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'api-key': process.env.BREVO_API_KEY.trim(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'After Brakes', email: brevoFrom },
          replyTo: { name: 'After Brakes', email: replyToEmail },
          to: [{ email: params.to }],
          subject: params.subject,
          textContent: params.text,
          htmlContent: params.html,
          ...(params.attachments?.length
            ? {
                attachment: params.attachments.map((att) => ({
                  name: att.filename,
                  content: att.content,
                })),
              }
            : {}),
        }),
      });
      const data: any = await res.json();
      if (res.ok) {
        console.log(`[Email Service - Brevo] ${params.label} sent to ${params.to}. ID: ${data?.messageId}`);
        return { provider: 'brevo', id: data?.messageId || 'brevo_success' };
      }
      console.warn(`[Email Service - Brevo] ${params.label} error:`, data);
    } catch (httpErr: any) {
      console.warn(`[Email Service - Brevo] ${params.label} HTTP failed:`, httpErr?.message || httpErr);
    }
  }

  // 3. Tertiary Fallback: Gmail SMTP with inline CID logo & standard transactional headers
  const transporter = getMailTransporter();
  if (transporter) {
    const fromEmail = (process.env.SMTP_USER || 'afterbrakes@gmail.com').trim();
    const smtpHtml = params.html.split(EMAIL_COVER_URL).join(`cid:${EMAIL_CID}`);
    const smtpAttachments: any[] = [
      {
        filename: 'email-cover.jpg',
        content: AFTERBRAKES_EMAIL_COVER_BASE64,
        encoding: 'base64',
        cid: EMAIL_CID,
        contentDisposition: 'inline',
      },
      ...(params.attachments || []).map((att) => ({
        filename: att.filename,
        content: att.content,
        encoding: 'base64',
      })),
    ];

    try {
      const info = await transporter.sendMail({
        from: `"After Brakes" <${fromEmail}>`,
        replyTo: replyToEmail,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: smtpHtml,
        headers: {
          'X-Entity-Ref-ID': entityRefId,
        },
        attachments: smtpAttachments,
      });
      console.log(`[Email Service - SMTP] ${params.label} sent to ${params.to} via ${fromEmail}. MessageId: ${info.messageId}`);
      return { provider: 'smtp', id: info.messageId };
    } catch (smtpErr: any) {
      console.warn(`[Email Service - SMTP] ${params.label} SMTP failed for ${params.to}:`, smtpErr?.message || smtpErr);
    }
  }

  return null;
}

export function getMailTransporter(): Transporter | null {
  if (sharedTransporter) {
    return sharedTransporter;
  }

  const user = (process.env.SMTP_USER || 'afterbrakes@gmail.com').trim();
  const rawPass = process.env.SMTP_PASS || '';
  const pass = rawPass.replace(/^["']|["']$/g, '').trim();

  if (!pass) {
    return null;
  }

  // Use connection pool with fast timeouts so cloud firewall blocks fail fast (<4s) instead of hanging for 90s
  sharedTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
    pool: true,
    maxConnections: 3,
    maxMessages: Infinity,
    connectionTimeout: 4000,
    greetingTimeout: 3000,
    socketTimeout: 5000
  });

  // Verify pool in background
  sharedTransporter.verify().then(() => {
    console.log('[Email Service] Gmail SMTP pool connection verified and ready');
  }).catch((err) => {
    console.warn('[Email Service] Gmail SMTP verify warning (expected if host blocks port 465/587):', err?.message || err);
  });

  return sharedTransporter;
}

// Pre-initialize transporter on startup
getMailTransporter();

export const sendOTP = async (email: string, otp: string) => {
  console.log(`[Email Service] Sending a sign-in code to ${email}`);

  const htmlContent = renderEmailDocument(`
    <h2 style="font-size: 20px; font-weight: 700; color: #ffffff; margin: 0 0 8px 0; letter-spacing: -0.3px;">Verification Code</h2>
    <p style="font-size: 14px; color: #a1a1aa; margin: 0 0 24px 0; line-height: 1.5;">
      Use the 6-digit code below to confirm your account and sign in to After Brakes.
    </p>
    <div style="background-color: #1c1c1e; border: 1px solid #333338; border-radius: 14px; padding: 20px 24px; text-align: center; margin: 0 0 24px 0;">
      <span style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 34px; font-weight: 700; letter-spacing: 8px; color: #ffffff;">${otp}</span>
    </div>
    <p style="font-size: 13px; color: #888888; margin: 0 0 24px 0; line-height: 1.5;">
      This code will expire in <strong style="color: #ffffff;">10 minutes</strong>. For your security, never share this code with anyone.
    </p>
  `);

  const textContent = [
    'After Brakes - Verification Code',
    '',
    `Your verification code is: ${otp}`,
    '',
    'This code will expire in 10 minutes. For your security, never share this code with anyone.',
    '',
    'After Brakes - Student Pooling and Self-Drive Rentals',
  ].join('\n');

  const delivered = await dispatchEmail({
    to: email,
    subject: `${otp} is your After Brakes verification code`,
    text: textContent,
    html: htmlContent,
    timeoutMs: 4500,
    label: 'OTP',
  });

  if (delivered) {
    return delivered.id;
  }

  const allowDevOtp =
    process.env.ALLOW_DEV_OTP === 'true' ||
    process.env.NODE_ENV === 'development' ||
    process.env.NODE_ENV === 'test';
  console.log(`=========================================`);
  console.log(`[EMAIL DISPATCH NOTICE] OTP generated for ${email}: ${allowDevOtp ? otp : '[hidden]'}`);
  console.log(`=========================================`);
  if (allowDevOtp) {
    return `dev_otp_${otp}`;
  }
  throw new Error('No email delivery provider succeeded');
};

export const sendVehicleLiveEmail = async (params: {
  toEmail: string;
  dealerName: string;
  vehicleName?: string;
  shopName?: string;
}) => {
  const subject = 'Approved! Your Vehicles Are Ready to Book on After Brakes.';
  console.log(`[Email Service] Sending "${subject}" email to ${params.toEmail}`);

  const targetLabel = params.vehicleName?.trim()
    ? `<strong style="color:#fff;">${params.vehicleName}</strong>`
    : 'your rental fleet';
  const shopSuffix = params.shopName ? ` at <strong style="color:#fff;">${params.shopName}</strong>` : '';

  const htmlContent = renderEmailDocument(`
    <div style="display: inline-block; padding: 4px 14px; border-radius: 999px; background: #2B5CE0; color: #fff; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 16px;">
      Approved &amp; Live
    </div>
    <h2 style="font-size: 22px; font-weight: 800; color: #ffffff; margin: 0 0 10px 0; letter-spacing: -0.5px;">
      Approved! Your Vehicles Are Ready to Book on After Brakes.
    </h2>
    <p style="font-size: 14px; color: #a1a1aa; margin: 0 0 20px 0; line-height: 1.6;">
      Hello <strong style="color:#fff;">${params.dealerName}</strong>,<br/><br/>
      Great news! Your listing for ${targetLabel}${shopSuffix} has been reviewed and approved by the After Brakes team.<br/><br/>
      Your dealership is now <strong style="color:#2B5CE0;">live on After Brakes</strong> and visible to customers ready to book.
    </p>
    <div style="background-color: #1c1c1e; border: 1px solid #2B5CE0; border-radius: 14px; padding: 16px 20px; margin-bottom: 24px;">
      <p style="margin: 0; font-size: 13px; color: #e4e4e7; font-weight: 600;">
        Your vehicles are now live and ready for bookings
      </p>
      <p style="margin: 6px 0 0 0; font-size: 12px; color: #888888;">
        Customers can now discover and book your vehicle${params.vehicleName ? ` (${params.vehicleName})` : 's'} on afterbrakes.in
      </p>
    </div>
  `);

  const textContent = [
    `Hello ${params.dealerName},`,
    '',
    `Your listing for ${params.vehicleName?.trim() || 'your rental fleet'}${params.shopName ? ` at ${params.shopName}` : ''} is now approved and live on After Brakes.`,
    'Customers can discover and book your vehicles on https://afterbrakes.in',
    '',
    'After Brakes - Student Pooling and Self-Drive Rentals',
  ].join('\n');

  const delivered = await dispatchEmail({
    to: params.toEmail,
    subject,
    text: textContent,
    html: htmlContent,
    timeoutMs: 5000,
    label: `"${subject}"`,
  });

  if (delivered) {
    return { success: true, messageId: delivered.id };
  }

  console.log(`[Email Service] "${subject}" email (DEV): ${params.vehicleName || params.shopName || 'Dealer'} → ${params.toEmail}`);
  return { success: true, mock: true };
};

export const sendInvoiceEmail = async (params: {
  toEmail: string;
  customerName: string;
  vehicleName: string;
  invoiceNum: string;
  totalAmount: number;
  payAtHandover: boolean;
  depositAmount?: number;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  pdfBase64?: string;
}) => {
  console.log(`[Email Service] Sending Invoice ${params.invoiceNum} to ${params.toEmail}`);
  const totalLabel = params.payAtHandover ? 'Total Amount (pay by UPI or at handover)' : 'Total Amount Paid Online';

  const formatDateDDMMYYYY = (dateVal?: string): string => {
    if (!dateVal) return '';
    const ymdMatch = String(dateVal).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) return `${ymdMatch[3].padStart(2, '0')}/${ymdMatch[2].padStart(2, '0')}/${ymdMatch[1]}`;
    return dateVal;
  };

  const htmlContent = renderEmailDocument(`
    <p style="font-size: 15px; line-height: 1.6; color: #e4e4e7; margin: 0 0 20px 0;">
      Hello <strong>${safeHtml(plain(params.customerName))}</strong>,<br/>
      Here is your official vehicle booking invoice for <strong>${safeHtml(plain(params.vehicleName))}</strong>.
    </p>

    <div style="background-color: #1c1c1e; border: 1px solid #2e2e32; border-radius: 14px; padding: 20px; margin-bottom: 24px;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #cccccc;">
        <tr>
          <td style="padding: 6px 0; color: #888888;">Booking ID</td>
          <td style="padding: 6px 0; text-align: right; color: #ffffff; font-family: ui-monospace, monospace; font-weight: bold;">${params.invoiceNum}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; color: #888888;">Vehicle</td>
          <td style="padding: 6px 0; text-align: right; color: #ffffff; font-weight: 600;">${safeHtml(plain(params.vehicleName))}</td>
        </tr>
        ${params.startDate || params.startTime ? `
        <tr>
          <td style="padding: 6px 0; color: #888888;">From (Pickup)</td>
          <td style="padding: 6px 0; text-align: right; color: #ffffff; font-weight: 600;">${formatDateDDMMYYYY(params.startDate)}${params.startTime ? ` • ${params.startTime}` : ''}</td>
        </tr>
        ` : ''}
        ${params.endDate || params.endTime ? `
        <tr>
          <td style="padding: 6px 0; color: #888888;">To (Return)</td>
          <td style="padding: 6px 0; text-align: right; color: #ffffff; font-weight: 600;">${formatDateDDMMYYYY(params.endDate)}${params.endTime ? ` • ${params.endTime}` : ''}</td>
        </tr>
        ` : ''}
        <tr style="border-top: 1px solid #2e2e32;">
          <td style="padding: 12px 0 6px 0; font-size: 14px; font-weight: bold; color: #ffffff;">${totalLabel}</td>
          <td style="padding: 12px 0 6px 0; text-align: right; font-size: 18px; font-weight: 800; color: #ffffff; font-family: ui-monospace, monospace;">₹${params.totalAmount.toLocaleString('en-IN')}</td>
        </tr>
        ${params.depositAmount && params.depositAmount > 0 ? `
        <tr style="border-top: 1px dashed #38383c;">
          <td style="padding: 10px 0 4px 0; font-size: 13px; font-weight: 600; color: #e4e4e7;">
            Security Deposit
            <div style="font-size: 11px; color: #888888; font-weight: normal;">To be paid directly to host at delivery • Refundable</div>
          </td>
          <td style="padding: 10px 0 4px 0; text-align: right; font-size: 15px; font-weight: 700; color: #ffffff; font-family: ui-monospace, monospace;">₹${params.depositAmount.toLocaleString('en-IN')}</td>
        </tr>
        ` : ''}
      </table>
    </div>
  `, 560);

  const textContent = [
    `Hello ${params.customerName},`,
    '',
    `Booking ID: ${params.invoiceNum}`,
    `Vehicle: ${params.vehicleName}`,
    ...(params.startDate ? [`Pickup: ${formatDateDDMMYYYY(params.startDate)}${params.startTime ? ` ${params.startTime}` : ''}`] : []),
    ...(params.endDate ? [`Return: ${formatDateDDMMYYYY(params.endDate)}${params.endTime ? ` ${params.endTime}` : ''}`] : []),
    `${totalLabel}: INR ${params.totalAmount.toLocaleString('en-IN')}`,
    ...(params.depositAmount && params.depositAmount > 0 ? [`Refundable Security Deposit (to host at delivery): INR ${params.depositAmount.toLocaleString('en-IN')}`] : []),
    '',
    'After Brakes - Student Pooling and Self-Drive Rentals',
  ].join('\n');

  const attachments: EmailAttachmentPayload[] = params.pdfBase64
    ? [{ filename: `AfterBrakes_Invoice_${params.invoiceNum}.pdf`, content: params.pdfBase64 }]
    : [];

  const delivered = await dispatchEmail({
    to: params.toEmail,
    subject: `Invoice ${params.invoiceNum} - ${params.vehicleName} Booking`,
    text: textContent,
    html: htmlContent,
    attachments,
    timeoutMs: 5500,
    label: `Invoice ${params.invoiceNum}`,
  });

  if (delivered) {
    return { success: true, messageId: delivered.id };
  }

  console.log(`=========================================`);
  console.log(`[Email Service] INVOICE DISPATCHED (DEV MODE)`);
  console.log(`To: ${params.toEmail}`);
  console.log(`Invoice: ${params.invoiceNum} - ${params.vehicleName}`);
  console.log(`Amount: ₹${params.totalAmount}`);
  console.log(`Attachment: ${params.pdfBase64 ? 'PDF Included' : 'No attachment'}`);
  console.log(`=========================================`);
  return { success: true, mock: true };
};

const SITE_URL = (process.env.FRONTEND_URL || 'https://afterbrakes.in').trim().replace(/\/$/, '');

/** Names and places are typed by users, so they are cleaned before going into an email. */
export const plain = (value: unknown) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 160);
const safeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function formatTripTime(date: string, time: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  const label = Number.isNaN(day.getTime())
    ? date
    : day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${label}, ${time}`;
}

async function sendPoolingEmail(params: {
  to: string;
  subject: string;
  heading: string;
  intro: string;
  rows: Array<[string, string]>;
  button: { label: string; path: string };
  note?: string;
  label: string;
}): Promise<boolean> {
  const rows = params.rows.map(([name, value]) => [plain(name), plain(value)] as const).filter(([, value]) => value);
  const url = `${SITE_URL}${params.button.path}`;
  const html = renderEmailDocument(`
    <h2 style="font-size: 20px; font-weight: 700; color: #ffffff; margin: 0 0 8px 0; letter-spacing: -0.3px;">${safeHtml(plain(params.heading))}</h2>
    <p style="font-size: 14px; color: #a1a1aa; margin: 0 0 20px 0; line-height: 1.5;">${safeHtml(plain(params.intro))}</p>
    <div style="background-color: #1c1c1e; border: 1px solid #2e2e32; border-radius: 14px; padding: 14px 20px; margin-bottom: 20px;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        ${rows.map(([name, value]) => `
        <tr>
          <td style="padding: 6px 12px 6px 0; color: #888888; vertical-align: top; white-space: nowrap;">${safeHtml(name)}</td>
          <td style="padding: 6px 0; text-align: right; color: #ffffff; font-weight: 600;">${safeHtml(value)}</td>
        </tr>`).join('')}
      </table>
    </div>
    <a href="${safeHtml(url)}" style="display: block; background-color: #2B5CE0; color: #ffffff; text-decoration: none; text-align: center; font-size: 14px; font-weight: 700; padding: 13px 20px; border-radius: 12px; margin-bottom: 24px;">${safeHtml(params.button.label)}</a>
    ${params.note ? `<p style="font-size: 12px; color: #888888; margin: 0 0 20px 0; line-height: 1.5;">${safeHtml(params.note)}</p>` : ''}
  `);
  const text = [
    params.heading,
    '',
    plain(params.intro),
    '',
    ...rows.map(([name, value]) => `${name}: ${value}`),
    '',
    `${params.button.label}: ${url}`,
    ...(params.note ? ['', params.note] : []),
    '',
    'After Brakes - Student Pooling and Self-Drive Rentals',
  ].join('\n');

  const message = { to: params.to, subject: plain(params.subject), text, html, label: params.label };
  if (await dispatchEmail(message)) return true;
  // Mail services have short hiccups. Try once more before giving up.
  await new Promise(resolve => setTimeout(resolve, 20_000));
  if (await dispatchEmail(message)) return true;
  console.error(`[Email Service] ${params.label} could not be delivered to ${params.to}`);
  return false;
}

export const sendHostBookingEmail = (params: {
  toEmail: string;
  event: 'booked' | 'cancelled' | 'changed';
  passengerName: string;
  passengerPhone?: string;
  seats: number;
  pickup: string;
  drop: string;
  date: string;
  time: string;
  amount: number;
  seatsLeft: number;
}) => {
  const changed = params.event === 'changed';
  const booked = params.event === 'booked' || changed;
  const name = plain(params.passengerName) || 'A student';
  const seats = `${params.seats} ${params.seats === 1 ? 'seat' : 'seats'}`;
  return sendPoolingEmail({
    to: params.toEmail,
    subject: changed ? `${name} now has ${seats} on your ride` : booked ? `${name} booked ${seats} on your ride` : `${name} cancelled their booking`,
    heading: changed ? 'Seats changed on your ride' : booked ? 'New booking on your ride' : 'Booking cancelled',
    intro: changed
      ? `${name} changed their booking and now has ${seats} on your ride.`
      : booked
      ? `${name} booked ${seats} on your ride.`
      : `${name} cancelled ${seats} on your ride. The ${params.seats === 1 ? 'seat is' : 'seats are'} open for others again.`,
    rows: [
      ['Pickup', params.pickup],
      ['Drop', params.drop],
      ['When', formatTripTime(params.date, params.time)],
      ['Phone', booked ? params.passengerPhone || '' : ''],
      ['Fare', booked ? `₹${params.amount}` : ''],
      ['Seats left', String(params.seatsLeft)],
    ],
    button: { label: 'View bookings', path: '/pooling/dashboard?tab=bookings' },
    label: booked ? 'Host booking alert' : 'Host cancellation alert',
  });
};

const rupees = (amount?: number) => (amount && amount > 0 ? `₹${amount.toLocaleString('en-IN')}` : '');

/** Tells a rental shop about a new or cancelled booking. */
export const sendRentalShopEmail = (params: {
  toEmail: string;
  event: 'booked' | 'cancelled';
  path: string;
  customer: string;
  vehicle: string;
  from: string;
  to: string;
  phone?: string;
  handover: string;
  total: number;
  deposit?: number;
}) => {
  const booked = params.event === 'booked';
  return sendPoolingEmail({
    to: params.toEmail,
    subject: booked ? `New booking: ${params.vehicle}, ${params.from}` : `Booking cancelled: ${params.vehicle}, ${params.from}`,
    heading: booked ? 'New booking' : 'Booking cancelled',
    intro: booked
      ? `${params.customer} booked your ${params.vehicle}.`
      : `${params.customer} cancelled their booking for your ${params.vehicle}.`,
    rows: [
      ['From', params.from],
      ['To', params.to],
      ['Handover', booked ? params.handover : ''],
      ['Phone', booked ? params.phone || '' : ''],
      ['Total', booked ? rupees(params.total) : ''],
      ['Deposit', booked ? rupees(params.deposit) : ''],
    ],
    button: { label: 'View bookings', path: params.path },
    note: booked
      ? 'Check the original driving licence and Aadhaar before you hand over the keys.'
      : 'These dates are open for others to book again.',
    label: booked ? 'Shop booking alert' : 'Shop cancellation alert',
  });
};

export const sendRentalConfirmedEmail = (params: {
  toEmail: string;
  bookingId: string;
  vehicle: string;
  shopName: string;
  shopPhone?: string;
  place: string;
  delivery: boolean;
  from: string;
  to: string;
  total: number;
  deposit?: number;
}) =>
  sendPoolingEmail({
    to: params.toEmail,
    subject: `Booking confirmed: ${params.vehicle}, ${params.from}`,
    heading: 'Your booking is confirmed',
    intro: params.delivery
      ? `${params.shopName} will deliver the ${params.vehicle} to you.`
      : `Pick up the ${params.vehicle} at ${params.shopName}.`,
    rows: [
      ['Booking ID', params.bookingId],
      ['From', params.from],
      ['To', params.to],
      [params.delivery ? 'Deliver to' : 'Pickup at', params.place],
      ['Shop phone', params.shopPhone || ''],
      ['Total', rupees(params.total)],
      ['Refundable deposit', rupees(params.deposit)],
    ],
    button: { label: 'View my booking', path: '/bookings' },
    note: 'Keep your original driving licence and Aadhaar with you. The shop checks them before handing over the keys.',
    label: 'Rental confirmation',
  });

export const sendShopCancelledEmail = (params: {
  toEmail: string;
  vehicle: string;
  shopName: string;
  shopPhone?: string;
  from: string;
  to: string;
}) =>
  sendPoolingEmail({
    to: params.toEmail,
    subject: `Booking cancelled: ${params.vehicle}, ${params.from}`,
    heading: 'Your booking was cancelled',
    intro: `${params.shopName} is no longer on After Brakes, so this booking was cancelled.`,
    rows: [
      ['Vehicle', params.vehicle],
      ['From', params.from],
      ['To', params.to],
      ['Shop phone', params.shopPhone || ''],
    ],
    button: { label: 'Find another vehicle', path: '/explore' },
    note: 'We are sorry about this. You can book another vehicle for the same dates.',
    label: 'Shop closed alert',
  });

/** For people who use the website. The Android app shows a notification instead. */
export const sendChatMessageEmail = (params: {
  toEmail: string;
  senderName: string;
  text: string;
  from: string;
  to: string;
  date: string;
  time: string;
  path: string;
}) => {
  const name = plain(params.senderName);
  return sendPoolingEmail({
    to: params.toEmail,
    subject: `${name} sent you a message`,
    heading: `New message from ${name}`,
    intro: params.text,
    rows: [
      ['From', params.from],
      ['To', params.to],
      ['When', formatTripTime(params.date, params.time)],
    ],
    button: { label: 'Reply', path: params.path },
    note: 'You will not get an email for every message, so open the chat to see them all.',
    label: 'Chat message alert',
  });
};

/** Tells the After Brakes team to look at a report. Names and chat text stay in the Admin Portal. */
export const sendChatReportEmail = (params: { reason: string; date: string; time: string }) =>
  sendPoolingEmail({
    to: (process.env.REPORTS_EMAIL || 'contact@afterbrakes.in').trim(),
    subject: `New chat report: ${params.reason}`,
    heading: 'New chat report',
    intro: 'Someone reported a person on a pool ride. Open the Admin Portal to read it and act on it.',
    rows: [
      ['Reason', params.reason],
      ['Ride', formatTripTime(params.date, params.time)],
    ],
    button: { label: 'Open Admin Portal', path: '/admin' },
    label: 'Chat report',
  });

export const sendRideAlertEmail = (params: {
  toEmail: string;
  rideId: string;
  hostName: string;
  from: string;
  to: string;
  date: string;
  time: string;
  farePerSeat: number;
  seatsLeft: number;
}) => {
  const from = plain(params.from).split(',')[0];
  const to = plain(params.to).split(',')[0];
  return sendPoolingEmail({
    to: params.toEmail,
    subject: `A ride is available: ${from} to ${to}`,
    heading: 'A ride for your trip is here',
    intro: 'A student host just posted a ride that matches the trip you asked about. Seats go quickly.',
    rows: [
      ['From', params.from],
      ['To', params.to],
      ['When', formatTripTime(params.date, params.time)],
      ['Host', params.hostName],
      ['Your fare', `₹${params.farePerSeat} per seat`],
      ['Seats left', String(params.seatsLeft)],
    ],
    button: { label: 'View ride', path: `/pooling/ride/${encodeURIComponent(params.rideId)}` },
    note: 'You asked After Brakes to notify you about this trip. You will get up to 3 emails for it, and none after you book or the date passes.',
    label: 'Ride alert',
  });
};
