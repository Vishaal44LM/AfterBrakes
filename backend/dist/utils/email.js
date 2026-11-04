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
exports.sendInvoiceEmail = exports.sendOTP = void 0;
exports.getMailTransporter = getMailTransporter;
const dns_1 = __importDefault(require("dns"));
const nodemailer_1 = __importDefault(require("nodemailer"));
const tillanaLogoBase64_1 = require("../assets/tillanaLogoBase64");
// Fast IPv4 cache for smtp.gmail.com to eliminate 20+ second OS DNS delay on macOS/Render
let cachedSmtpIp = '192.178.211.109';
const refreshSmtpIp = () => {
    dns_1.default.resolve4('smtp.gmail.com', (err, addrs) => {
        if (!err && addrs && addrs.length > 0) {
            cachedSmtpIp = addrs[0];
        }
    });
};
refreshSmtpIp();
setInterval(refreshSmtpIp, 5 * 60 * 1000); // refresh every 5 min
function getMailTransporter() {
    const user = (process.env.SMTP_USER || 'afterbrakes@gmail.com').trim();
    const rawPass = process.env.SMTP_PASS || '';
    const pass = rawPass.replace(/^["']|["']$/g, '').trim();
    if (!pass) {
        return null;
    }
    // Use direct IPv4 with explicit TLS servername for 10x faster connection (<3s vs 25s)
    // and fresh connection per email to avoid Gmail idle pool timeout/ECONNRESET errors
    return nodemailer_1.default.createTransport({
        host: cachedSmtpIp || 'smtp.gmail.com',
        port: 587,
        secure: false,
        auth: { user, pass },
        connectionTimeout: 8000,
        greetingTimeout: 5000,
        socketTimeout: 10000,
        tls: {
            servername: 'smtp.gmail.com',
            rejectUnauthorized: false
        }
    });
}
const sendOTP = (email, otp) => __awaiter(void 0, void 0, void 0, function* () {
    console.log(`[Email Service] Attempting to send OTP ${otp} to ${email}`);
    const transporter = getMailTransporter();
    if (transporter) {
        try {
            const fromEmail = process.env.SMTP_USER || 'afterbrakes@gmail.com';
            const info = yield transporter.sendMail({
                from: `"After Brakes" <${fromEmail}>`,
                to: email,
                subject: `${otp} is your After Brakes verification code`,
                priority: 'high',
                headers: {
                    'X-Priority': '1',
                    'X-MSMail-Priority': 'High',
                    'Importance': 'high',
                },
                text: `Your After Brakes verification code is: ${otp}\n\nThis code is valid for 10 minutes. If you did not request this code, please ignore this email.`,
                html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 500px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 32px 24px; border-radius: 16px; border: 1px solid #282828;">
            <div style="margin-bottom: 24px; text-align: left;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; color: #2B5CE0;">After Brakes</h1>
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
        `
            });
            console.log(`[Email Service] OTP successfully delivered to ${email}. MessageId: ${info.messageId}`);
            return info.messageId;
        }
        catch (err) {
            console.error(`[Email Service] Failed to send OTP to ${email}:`, err.message || err);
            throw err;
        }
    }
    else {
        // Fast path for development if no SMTP_PASS is configured
        console.log(`[Email Service] Missing SMTP credentials in environment (SMTP_PASS not set).`);
        console.log(`=========================================`);
        console.log(`     DEVELOPMENT OTP CODE: ${otp}     `);
        console.log(`=========================================`);
        return `development_mock_url_${otp}`;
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
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 32px 24px; border-radius: 16px;">
      <div style="margin-bottom: 24px;">
        <img 
          src="cid:afterbrakes-tillana-header" 
          alt="After Brakes" 
          width="135" 
          height="20" 
          style="display: block; width: 135px; max-width: 135px; height: 20px; border: 0; outline: none; margin: 0;" 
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
                filename: 'afterbrakes-header.png',
                content: Buffer.from(tillanaLogoBase64_1.AFTERBRAKES_TILLANA_LOGO_BASE64, 'base64'),
                cid: 'afterbrakes-tillana-header',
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
