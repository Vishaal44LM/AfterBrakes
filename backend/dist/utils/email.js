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
exports.sendInvoiceEmail = exports.sendOTP = exports.COVER_IMAGE_HOSTED_URL = void 0;
exports.getMailTransporter = getMailTransporter;
const nodemailer_1 = __importDefault(require("nodemailer"));
const emailCoverBase64_1 = require("../assets/emailCoverBase64");
exports.COVER_IMAGE_HOSTED_URL = 'https://afterbrakes.in/assets/afterbrakes-email-cover.jpg';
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
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 500px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 28px 24px; border-radius: 18px; border: 1px solid #282828;">
      <div style="text-align: center; margin-bottom: 24px; border-radius: 14px; overflow: hidden; background-color: #2b5ede;">
        <img 
          src="cid:afterbrakes-cover" 
          alt="After Brakes" 
          width="260" 
          style="display: block; width: 260px; max-width: 100%; height: auto; margin: 0 auto; border: 0; outline: none; border-radius: 12px;" 
        />
      </div>
      <h2 style="font-size: 18px; font-weight: 700; color: #ffffff; margin-top: 0; margin-bottom: 8px;">Verification Code</h2>
      <p style="font-size: 14px; color: #a0a0a0; margin-top: 0; margin-bottom: 24px; line-height: 1.5;">
        Use the 6-digit code below to confirm your account and sign in to After Brakes.
      </p>
      <div style="background-color: #1c1c1c; border: 1px solid #333333; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px;">
        <span style="font-family: monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #ffffff;">${otp}</span>
      </div>
      <p style="font-size: 12px; color: #777777; margin-bottom: 20px; line-height: 1.5;">
        This code will expire in <strong>10 minutes</strong>. For your security, never share this code with anyone.
      </p>
      <div style="border-top: 1px solid #282828; padding-top: 16px; font-size: 11px; color: #555555; text-align: center;">
        After Brakes • Self-Drive Rentals &amp; Marketplace
      </div>
    </div>
  `;
    const htmlContentHosted = htmlContent.replace('cid:afterbrakes-cover', exports.COVER_IMAGE_HOSTED_URL);
    // 1. Try Resend HTTP API over Port 443 (never blocked by cloud firewalls)
    if (process.env.RESEND_API_KEY) {
        try {
            const res = yield fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${process.env.RESEND_API_KEY.trim()}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: process.env.RESEND_FROM || 'After Brakes <auth@afterbrakes.in>',
                    to: email,
                    subject: `${otp} is your After Brakes verification code`,
                    html: htmlContentHosted,
                    attachments: [
                        {
                            filename: 'afterbrakes-cover.jpg',
                            content: emailCoverBase64_1.AFTERBRAKES_EMAIL_COVER_BASE64,
                            contentType: 'image/jpeg',
                            cid: 'afterbrakes-cover'
                        }
                    ]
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
    // 2. Try Brevo HTTP API over Port 443 (never blocked by cloud firewalls)
    if (process.env.BREVO_API_KEY) {
        try {
            const res = yield fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                    'api-key': process.env.BREVO_API_KEY.trim(),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    sender: { name: 'After Brakes', email: process.env.SMTP_USER || 'afterbrakes@gmail.com' },
                    to: [{ email }],
                    subject: `${otp} is your After Brakes verification code`,
                    htmlContent: htmlContentHosted,
                    attachment: [
                        {
                            name: 'afterbrakes-cover.jpg',
                            content: emailCoverBase64_1.AFTERBRAKES_EMAIL_COVER_BASE64
                        }
                    ]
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
    // 3. Fallback to Gmail SMTP with fast timeout
    const transporter = getMailTransporter();
    if (transporter) {
        const fromEmail = process.env.SMTP_USER || 'afterbrakes@gmail.com';
        const mailOptions = {
            from: `"After Brakes" <${fromEmail}>`,
            to: email,
            subject: `${otp} is your After Brakes verification code`,
            priority: 'high',
            text: `Your After Brakes verification code is: ${otp}\n\nThis code is valid for 10 minutes.`,
            html: htmlContent,
            attachments: [
                {
                    filename: 'afterbrakes-cover.jpg',
                    content: Buffer.from(emailCoverBase64_1.AFTERBRAKES_EMAIL_COVER_BASE64, 'base64'),
                    cid: 'afterbrakes-cover',
                    contentDisposition: 'inline'
                }
            ]
        };
        try {
            const info = yield transporter.sendMail(mailOptions);
            console.log(`[Email Service - SMTP] OTP delivered to ${email}. MessageId: ${info.messageId}`);
            return info.messageId;
        }
        catch (smtpErr) {
            console.warn(`[Email Service - SMTP] SMTP send notice for ${email}:`, (smtpErr === null || smtpErr === void 0 ? void 0 : smtpErr.message) || smtpErr);
            // In cloud environments like Render Free tier, outbound SMTP is blocked at firewall.
            // Log the generated OTP clearly so developers / admins can observe it
            console.log(`=========================================`);
            console.log(`[EMAIL NOTICE] Code generated for ${email}: ${otp}`);
            console.log(`=========================================`);
            return `smtp_notice_${otp}`;
        }
    }
    else {
        console.log(`=========================================`);
        console.log(`[DEVELOPMENT OTP CODE] ${email}: ${otp}`);
        console.log(`=========================================`);
        return `dev_otp_${otp}`;
    }
});
exports.sendOTP = sendOTP;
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
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 28px 24px; border-radius: 18px; border: 1px solid #282828;">
      <div style="text-align: center; margin-bottom: 24px; border-radius: 14px; overflow: hidden; background-color: #2b5ede;">
        <img 
          src="cid:afterbrakes-cover" 
          alt="After Brakes" 
          width="260" 
          style="display: block; width: 260px; max-width: 100%; height: auto; margin: 0 auto; border: 0; outline: none; border-radius: 12px;" 
        />
      </div>

      <p style="font-size: 15px; line-height: 1.6; color: #e0e0e0; margin-bottom: 20px;">
        Hello <strong>${params.customerName}</strong>,<br/>
        Here is your official vehicle booking invoice for <strong>${params.vehicleName}</strong>.
      </p>

      <div style="background-color: #1c1c1c; border: 1px solid #2e2e2e; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #cccccc;">
          <tr>
            <td style="padding: 6px 0; color: #888888;">Booking ID</td>
            <td style="padding: 6px 0; text-align: right; color: #ffffff; font-family: monospace; font-weight: bold;">${params.invoiceNum}</td>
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
          <tr style="border-top: 1px solid #2e2e2e;">
            <td style="padding: 12px 0 6px 0; font-size: 14px; font-weight: bold; color: #ffffff;">Total Amount Paid Online</td>
            <td style="padding: 12px 0 6px 0; text-align: right; font-size: 18px; font-weight: 800; color: #ffffff; font-family: monospace;">₹${params.totalAmount.toLocaleString('en-IN')}</td>
          </tr>
          ${params.depositAmount && params.depositAmount > 0 ? `
          <tr style="border-top: 1px dashed #333333;">
            <td style="padding: 10px 0 4px 0; font-size: 13px; font-weight: 600; color: #e0e0e0;">
              Security Deposit (Pay Later)
              <div style="font-size: 11px; color: #888888; font-weight: normal;">To be paid directly to host at delivery • Refundable</div>
            </td>
            <td style="padding: 10px 0 4px 0; text-align: right; font-size: 15px; font-weight: 700; color: #ffffff; font-family: monospace;">₹${params.depositAmount.toLocaleString('en-IN')}</td>
          </tr>
          ` : ''}
        </table>
      </div>

      <div style="border-top: 1px solid #282828; padding-top: 16px; font-size: 11px; color: #777777; text-align: center;">
        After Brakes Car &amp; Bike Rentals Marketplace App
      </div>
    </div>
  `;
    const htmlContentHosted = htmlContent.replace('cid:afterbrakes-cover', exports.COVER_IMAGE_HOSTED_URL);
    // 1. Try Resend HTTP API over Port 443
    if (process.env.RESEND_API_KEY) {
        try {
            const attachments = [
                {
                    filename: 'afterbrakes-cover.jpg',
                    content: emailCoverBase64_1.AFTERBRAKES_EMAIL_COVER_BASE64,
                    contentType: 'image/jpeg',
                    cid: 'afterbrakes-cover'
                }
            ];
            if (params.pdfBase64) {
                attachments.push({
                    filename: `AfterBrakes_Invoice_${params.invoiceNum}.pdf`,
                    content: params.pdfBase64
                });
            }
            const res = yield fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${process.env.RESEND_API_KEY.trim()}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: process.env.RESEND_FROM || 'After Brakes <auth@afterbrakes.in>',
                    to: params.toEmail,
                    subject: `Invoice ${params.invoiceNum} - ${params.vehicleName} Booking`,
                    html: htmlContentHosted,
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
    // 2. Fallback to SMTP
    const transporter = getMailTransporter();
    if (transporter) {
        const fromEmail = process.env.SMTP_USER || 'afterbrakes@gmail.com';
        const mailOptions = {
            from: `"After Brakes" <${fromEmail}>`,
            to: params.toEmail,
            subject: `Invoice ${params.invoiceNum} - ${params.vehicleName} Booking`,
            html: htmlContent,
        };
        const attachments = [
            {
                filename: 'afterbrakes-cover.jpg',
                content: Buffer.from(emailCoverBase64_1.AFTERBRAKES_EMAIL_COVER_BASE64, 'base64'),
                cid: 'afterbrakes-cover',
                contentDisposition: 'inline'
            }
        ];
        if (params.pdfBase64) {
            attachments.push({
                filename: `AfterBrakes_Invoice_${params.invoiceNum}.pdf`,
                content: params.pdfBase64,
                encoding: 'base64'
            });
        }
        mailOptions.attachments = attachments;
        const info = yield transporter.sendMail(mailOptions);
        console.log(`[Email Service] Invoice email sent to ${params.toEmail}`, info.messageId);
        return { success: true, messageId: info.messageId };
    }
    else {
        console.log(`=========================================`);
        console.log(`[Email Service] INVOICE DISPATCHED (DEV MODE)`);
        console.log(`To: ${params.toEmail}`);
        console.log(`Invoice: ${params.invoiceNum} - ${params.vehicleName}`);
        console.log(`Amount: ₹${params.totalAmount}`);
        console.log(`Attachment: ${params.pdfBase64 ? 'PDF Included' : 'No attachment'}`);
        console.log(`=========================================`);
        return { success: true, mock: true };
    }
});
exports.sendInvoiceEmail = sendInvoiceEmail;
