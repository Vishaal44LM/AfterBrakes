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
const nodemailer_1 = __importDefault(require("nodemailer"));
const sendOTP = (email, otp) => __awaiter(void 0, void 0, void 0, function* () {
    console.log(`[Email Service] Sending OTP ${otp} to ${email}`);
    if (process.env.SMTP_HOST && process.env.SMTP_HOST !== 'smtp.example.com') {
        const transporter = nodemailer_1.default.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            }
        });
        const info = yield transporter.sendMail({
            from: '"After Brakes" <afterbrakes@gmail.com>',
            to: email,
            subject: 'Your Login Code',
            text: `Your After Brakes login code is ${otp}. It expires in 10 minutes.`
        });
        const previewUrl = nodemailer_1.default.getTestMessageUrl(info);
        console.log(`[Email Service] Sent! Preview URL: ${previewUrl}`);
        return previewUrl;
    }
    else {
        // Fast path for development
        console.log(`[Email Service] Missing real SMTP credentials. Skipping slow Ethereal test account.`);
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
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Invoice ${params.invoiceNum}</title>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Tillana:wght@400;600;700&display=swap" rel="stylesheet" type="text/css">
      <style type="text/css">
        @import url('https://fonts.googleapis.com/css2?family=Tillana:wght@400;600;700&display=swap');
        .brand-title {
          font-family: 'Tillana', cursive, sans-serif !important;
          font-weight: 600 !important;
        }
      </style>
    </head>
    <body style="margin: 0; padding: 0; background-color: #121212;">
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #121212; color: #ffffff; padding: 32px 24px; border-radius: 16px;">
        <div style="border-bottom: 1px solid #282828; padding-bottom: 16px; margin-bottom: 24px;">
          <h1 class="brand-title" style="font-family: 'Tillana', cursive, sans-serif; color: #ffffff; margin: 0; font-size: 26px; font-weight: 600; letter-spacing: 0.5px; line-height: 1.2;">After Brakes</h1>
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

        <p style="font-size: 13px; color: #888888; line-height: 1.5; margin-bottom: 24px;">
          Your complete official invoice document has been generated and attached to this email as a PDF.
        </p>

        <div style="border-top: 1px solid #282828; padding-top: 16px; font-size: 11px; color: #777777; text-align: center;">
          After Brakes Car &amp; Bike Rentals Marketplace App
        </div>
      </div>
    </body>
    </html>
  `;
    if (process.env.SMTP_HOST && process.env.SMTP_HOST !== 'smtp.example.com') {
        const transporter = nodemailer_1.default.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            }
        });
        const mailOptions = {
            from: '"After Brakes" <afterbrakes@gmail.com>',
            to: params.toEmail,
            subject: `Invoice ${params.invoiceNum} - ${params.vehicleName} Booking`,
            html: htmlContent,
        };
        if (params.pdfBase64) {
            mailOptions.attachments = [{
                    filename: `AfterBrakes_Invoice_${params.invoiceNum}.pdf`,
                    content: params.pdfBase64,
                    encoding: 'base64'
                }];
        }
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
