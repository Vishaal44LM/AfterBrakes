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
exports.sendInvoiceEmail = exports.sendVehicleLiveEmail = exports.sendOTP = exports.EMAIL_BACKEND_COVER_URL = exports.EMAIL_LOGO_URL = exports.EMAIL_COVER_URL = void 0;
exports.getMailTransporter = getMailTransporter;
const nodemailer_1 = __importDefault(require("nodemailer"));
exports.EMAIL_COVER_URL = 'https://iili.io/ntPXrpp.jpg';
exports.EMAIL_LOGO_URL = exports.EMAIL_COVER_URL;
exports.EMAIL_BACKEND_COVER_URL = 'https://api.afterbrakes.in/email-cover.jpg';
let sharedTransporter = null;
function getMailTransporter() {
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
    sharedTransporter = nodemailer_1.default.createTransport({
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
        console.warn('[Email Service] Gmail SMTP verify warning (expected if host blocks port 465/587):', (err === null || err === void 0 ? void 0 : err.message) || err);
    });
    return sharedTransporter;
}
// Pre-initialize transporter on startup
getMailTransporter();
const sendOTP = (email, otp) => __awaiter(void 0, void 0, void 0, function* () {
    console.log(`[Email Service] Attempting to deliver OTP ${otp} to ${email}`);
    const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 32px 28px; border-radius: 20px; border: 1px solid #282828;">
      <div style="text-align: left; margin: 0 0 24px 0;">
        <img 
          src="${exports.EMAIL_COVER_URL}" 
          alt="After Brakes" 
          width="200" 
          style="display: block; width: 200px; max-width: 65%; height: auto; margin: 0; border: 0; outline: none; border-radius: 12px; vertical-align: top;" 
        />
      </div>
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
      <div style="border-top: 1px solid #282828; padding-top: 18px; font-size: 12px; color: #666666; text-align: left;">
        After Brakes - Self Drive Rentals and Student Pooling
      </div>
    </div>
  `;
    // 1. Primary: Resend HTTP API over Port 443 with auth@afterbrakes.in
    if (process.env.RESEND_API_KEY) {
        try {
            const res = yield fetch('https://api.resend.com/emails', {
                method: 'POST',
                signal: AbortSignal.timeout(4500),
                headers: {
                    'Authorization': `Bearer ${process.env.RESEND_API_KEY.trim()}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: process.env.RESEND_FROM || 'After Brakes <auth@afterbrakes.in>',
                    to: email,
                    subject: `${otp} is your After Brakes verification code`,
                    html: htmlContent
                })
            });
            const data = yield res.json();
            if (res.ok) {
                console.log(`[Email Service - Resend] OTP delivered successfully to ${email}. ID: ${data === null || data === void 0 ? void 0 : data.id}`);
                return (data === null || data === void 0 ? void 0 : data.id) || 'resend_success';
            }
            else {
                console.warn(`[Email Service - Resend] Resend API responded with error:`, data);
            }
        }
        catch (httpErr) {
            console.warn(`[Email Service - Resend] HTTP request failed:`, (httpErr === null || httpErr === void 0 ? void 0 : httpErr.message) || httpErr);
        }
    }
    // 2. Secondary Fallback: Brevo HTTP API over Port 443
    if (process.env.BREVO_API_KEY) {
        try {
            const res = yield fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                signal: AbortSignal.timeout(4500),
                headers: {
                    'api-key': process.env.BREVO_API_KEY.trim(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    sender: { name: 'After Brakes', email: process.env.SMTP_USER || 'afterbrakes@gmail.com' },
                    to: [{ email }],
                    subject: `${otp} is your After Brakes verification code`,
                    htmlContent
                })
            });
            const data = yield res.json();
            if (res.ok) {
                console.log(`[Email Service - Brevo] OTP delivered successfully to ${email}. ID: ${data === null || data === void 0 ? void 0 : data.messageId}`);
                return (data === null || data === void 0 ? void 0 : data.messageId) || 'brevo_success';
            }
            else {
                console.warn(`[Email Service - Brevo] Brevo API responded with error:`, data);
            }
        }
        catch (httpErr) {
            console.warn(`[Email Service - Brevo] HTTP request failed:`, (httpErr === null || httpErr === void 0 ? void 0 : httpErr.message) || httpErr);
        }
    }
    // 3. Tertiary Fallback: Gmail SMTP
    const transporter = getMailTransporter();
    if (transporter) {
        const fromEmail = process.env.SMTP_USER || 'afterbrakes@gmail.com';
        const mailOptions = {
            from: `"After Brakes" <${fromEmail}>`,
            to: email,
            subject: `${otp} is your After Brakes verification code`,
            priority: 'high',
            text: `Your After Brakes verification code is: ${otp}\n\nThis code is valid for 10 minutes.`,
            html: htmlContent
        };
        try {
            const info = yield transporter.sendMail(mailOptions);
            console.log(`[Email Service - SMTP] OTP delivered to ${email} via ${fromEmail}. MessageId: ${info.messageId}`);
            return info.messageId;
        }
        catch (smtpErr) {
            console.warn(`[Email Service - SMTP] SMTP send failed for ${email}:`, (smtpErr === null || smtpErr === void 0 ? void 0 : smtpErr.message) || smtpErr);
        }
    }
    const allowDevOtp = process.env.ALLOW_DEV_OTP === 'true' ||
        process.env.NODE_ENV === 'development' ||
        process.env.NODE_ENV === 'test';
    console.log(`=========================================`);
    console.log(`[EMAIL DISPATCH NOTICE] OTP generated for ${email}: ${allowDevOtp ? otp : '[hidden]'}`);
    console.log(`=========================================`);
    if (allowDevOtp) {
        return `dev_otp_${otp}`;
    }
    throw new Error('No email delivery provider succeeded');
});
exports.sendOTP = sendOTP;
const sendVehicleLiveEmail = (params) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const subject = 'Approved! Your Vehicles Are Ready to Book on After Brakes.';
    console.log(`[Email Service] Sending "${subject}" email to ${params.toEmail}`);
    const targetLabel = ((_a = params.vehicleName) === null || _a === void 0 ? void 0 : _a.trim())
        ? `<strong style="color:#fff;">${params.vehicleName}</strong>`
        : 'your rental fleet';
    const shopSuffix = params.shopName ? ` at <strong style="color:#fff;">${params.shopName}</strong>` : '';
    const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 32px 28px; border-radius: 20px; border: 1px solid #282828;">
      <div style="text-align: left; margin: 0 0 24px 0;">
        <img
          src="${exports.EMAIL_COVER_URL}"
          alt="After Brakes"
          width="200"
          style="display: block; width: 200px; max-width: 65%; height: auto; margin: 0; border: 0; outline: none; border-radius: 12px; vertical-align: top;"
        />
      </div>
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
      <div style="border-top: 1px solid #282828; padding-top: 18px; font-size: 12px; color: #666666; text-align: left;">
        After Brakes - Self Drive Rentals and Student Pooling
      </div>
    </div>
  `;
    // 1. Primary: Resend HTTP API
    if (process.env.RESEND_API_KEY) {
        try {
            const res = yield fetch('https://api.resend.com/emails', {
                method: 'POST',
                signal: AbortSignal.timeout(5000),
                headers: {
                    'Authorization': `Bearer ${process.env.RESEND_API_KEY.trim()}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: process.env.RESEND_FROM || 'After Brakes <auth@afterbrakes.in>',
                    to: params.toEmail,
                    subject,
                    html: htmlContent
                })
            });
            const data = yield res.json();
            if (res.ok) {
                console.log(`[Email Service - Resend] "${subject}" email sent to ${params.toEmail}`, data === null || data === void 0 ? void 0 : data.id);
                return { success: true, messageId: data === null || data === void 0 ? void 0 : data.id };
            }
            else {
                console.warn(`[Email Service - Resend] "${subject}" email error:`, data);
            }
        }
        catch (httpErr) {
            console.warn(`[Email Service - Resend] "${subject}" HTTP failed:`, (httpErr === null || httpErr === void 0 ? void 0 : httpErr.message) || httpErr);
        }
    }
    // 2. Secondary Fallback: Brevo HTTP API
    if (process.env.BREVO_API_KEY) {
        try {
            const res = yield fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                signal: AbortSignal.timeout(5000),
                headers: {
                    'api-key': process.env.BREVO_API_KEY.trim(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    sender: { name: 'After Brakes', email: process.env.SMTP_USER || 'afterbrakes@gmail.com' },
                    to: [{ email: params.toEmail }],
                    subject,
                    htmlContent
                })
            });
            const data = yield res.json();
            if (res.ok) {
                console.log(`[Email Service - Brevo] "${subject}" email sent to ${params.toEmail}`, data === null || data === void 0 ? void 0 : data.messageId);
                return { success: true, messageId: data === null || data === void 0 ? void 0 : data.messageId };
            }
            else {
                console.warn(`[Email Service - Brevo] "${subject}" email error:`, data);
            }
        }
        catch (httpErr) {
            console.warn(`[Email Service - Brevo] "${subject}" HTTP failed:`, (httpErr === null || httpErr === void 0 ? void 0 : httpErr.message) || httpErr);
        }
    }
    // 3. Tertiary Fallback: Gmail SMTP
    const transporter = getMailTransporter();
    if (transporter) {
        const fromEmail = process.env.SMTP_USER || 'afterbrakes@gmail.com';
        try {
            const info = yield transporter.sendMail({
                from: `"After Brakes" <${fromEmail}>`,
                to: params.toEmail,
                subject,
                html: htmlContent,
            });
            console.log(`[Email Service - SMTP] "${subject}" email sent to ${params.toEmail}`, info.messageId);
            return { success: true, messageId: info.messageId };
        }
        catch (smtpErr) {
            console.warn(`[Email Service - SMTP] "${subject}" SMTP failed:`, (smtpErr === null || smtpErr === void 0 ? void 0 : smtpErr.message) || smtpErr);
        }
    }
    console.log(`[Email Service] "${subject}" email (DEV): ${params.vehicleName || params.shopName || 'Dealer'} → ${params.toEmail}`);
    return { success: true, mock: true };
});
exports.sendVehicleLiveEmail = sendVehicleLiveEmail;
const sendInvoiceEmail = (params) => __awaiter(void 0, void 0, void 0, function* () {
    console.log(`[Email Service] Sending Invoice ${params.invoiceNum} to ${params.toEmail}`);
    const formatDateDDMMYYYY = (dateVal) => {
        if (!dateVal)
            return '';
        const ymdMatch = String(dateVal).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (ymdMatch)
            return `${ymdMatch[3].padStart(2, '0')}/${ymdMatch[2].padStart(2, '0')}/${ymdMatch[1]}`;
        return dateVal;
    };
    const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 32px 28px; border-radius: 20px; border: 1px solid #282828;">
      <div style="text-align: left; margin: 0 0 24px 0;">
        <img 
          src="${exports.EMAIL_COVER_URL}" 
          alt="After Brakes" 
          width="200" 
          style="display: block; width: 200px; max-width: 65%; height: auto; margin: 0; border: 0; outline: none; border-radius: 12px; vertical-align: top;" 
        />
      </div>

      <p style="font-size: 15px; line-height: 1.6; color: #e4e4e7; margin: 0 0 20px 0;">
        Hello <strong>${params.customerName}</strong>,<br/>
        Here is your official vehicle booking invoice for <strong>${params.vehicleName}</strong>.
      </p>

      <div style="background-color: #1c1c1e; border: 1px solid #2e2e32; border-radius: 14px; padding: 20px; margin-bottom: 24px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #cccccc;">
          <tr>
            <td style="padding: 6px 0; color: #888888;">Booking ID</td>
            <td style="padding: 6px 0; text-align: right; color: #ffffff; font-family: ui-monospace, monospace; font-weight: bold;">${params.invoiceNum}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #888888;">Vehicle</td>
            <td style="padding: 6px 0; text-align: right; color: #ffffff; font-weight: 600;">${params.vehicleName}</td>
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
            <td style="padding: 12px 0 6px 0; font-size: 14px; font-weight: bold; color: #ffffff;">Total Amount Paid Online</td>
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

      <div style="border-top: 1px solid #282828; padding-top: 18px; font-size: 12px; color: #666666; text-align: left;">
        After Brakes - Self Drive Rentals and Student Pooling
      </div>
    </div>
  `;
    // 1. Primary: Resend HTTP API over Port 443 with auth@afterbrakes.in
    if (process.env.RESEND_API_KEY) {
        try {
            const attachments = [];
            if (params.pdfBase64) {
                attachments.push({
                    filename: `AfterBrakes_Invoice_${params.invoiceNum}.pdf`,
                    content: params.pdfBase64
                });
            }
            const res = yield fetch('https://api.resend.com/emails', {
                method: 'POST',
                signal: AbortSignal.timeout(5500),
                headers: {
                    'Authorization': `Bearer ${process.env.RESEND_API_KEY.trim()}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: process.env.RESEND_FROM || 'After Brakes <auth@afterbrakes.in>',
                    to: params.toEmail,
                    subject: `Invoice ${params.invoiceNum} - ${params.vehicleName} Booking`,
                    html: htmlContent,
                    attachments: attachments.length > 0 ? attachments : undefined
                })
            });
            const data = yield res.json();
            if (res.ok) {
                console.log(`[Email Service - Resend] Invoice email sent to ${params.toEmail}`, data === null || data === void 0 ? void 0 : data.id);
                return { success: true, messageId: data === null || data === void 0 ? void 0 : data.id };
            }
            else {
                console.warn(`[Email Service - Resend] Invoice email error:`, data);
            }
        }
        catch (httpErr) {
            console.warn(`[Email Service - Resend] Invoice HTTP failed:`, (httpErr === null || httpErr === void 0 ? void 0 : httpErr.message) || httpErr);
        }
    }
    // 2. Secondary Fallback: Gmail SMTP
    const transporter = getMailTransporter();
    if (transporter) {
        const fromEmail = process.env.SMTP_USER || 'afterbrakes@gmail.com';
        const mailOptions = {
            from: `"After Brakes" <${fromEmail}>`,
            to: params.toEmail,
            subject: `Invoice ${params.invoiceNum} - ${params.vehicleName} Booking`,
            html: htmlContent,
        };
        const attachments = [];
        if (params.pdfBase64) {
            attachments.push({
                filename: `AfterBrakes_Invoice_${params.invoiceNum}.pdf`,
                content: params.pdfBase64,
                encoding: 'base64'
            });
        }
        if (attachments.length > 0) {
            mailOptions.attachments = attachments;
        }
        try {
            const info = yield transporter.sendMail(mailOptions);
            console.log(`[Email Service - SMTP] Invoice email sent to ${params.toEmail}`, info.messageId);
            return { success: true, messageId: info.messageId };
        }
        catch (smtpErr) {
            console.warn(`[Email Service - SMTP] Invoice SMTP failed for ${params.toEmail}:`, (smtpErr === null || smtpErr === void 0 ? void 0 : smtpErr.message) || smtpErr);
        }
    }
    console.log(`=========================================`);
    console.log(`[Email Service] INVOICE DISPATCHED (DEV MODE)`);
    console.log(`To: ${params.toEmail}`);
    console.log(`Invoice: ${params.invoiceNum} - ${params.vehicleName}`);
    console.log(`Amount: ₹${params.totalAmount}`);
    console.log(`Attachment: ${params.pdfBase64 ? 'PDF Included' : 'No attachment'}`);
    console.log(`=========================================`);
    return { success: true, mock: true };
});
exports.sendInvoiceEmail = sendInvoiceEmail;
