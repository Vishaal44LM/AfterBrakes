import nodemailer from 'nodemailer';
import { AFTERBRAKES_TILLANA_LOGO_BASE64 } from '../assets/tillanaLogoBase64';

export const sendOTP = async (email: string, otp: string) => {
  console.log(`[Email Service] Sending OTP ${otp} to ${email}`);
  
  if (process.env.SMTP_HOST && process.env.SMTP_HOST !== 'smtp.example.com') {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      }
    });
    
    const info = await transporter.sendMail({
      from: '"After Brakes" <afterbrakes@gmail.com>',
      to: email,
      subject: 'Your Login Code',
      text: `Your After Brakes login code is ${otp}. It expires in 10 minutes.`
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    console.log(`[Email Service] Sent! Preview URL: ${previewUrl}`);
    return previewUrl;
  } else {
    // Fast path for development
    console.log(`[Email Service] Missing real SMTP credentials. Skipping slow Ethereal test account.`);
    console.log(`=========================================`);
    console.log(`     DEVELOPMENT OTP CODE: ${otp}     `);
    console.log(`=========================================`);
    return `development_mock_url_${otp}`;
  }
};

export const sendInvoiceEmail = async (params: {
  toEmail: string;
  customerName: string;
  vehicleName: string;
  invoiceNum: string;
  totalAmount: number;
  depositAmount?: number;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  pdfBase64?: string;
}) => {
  console.log(`[Email Service] Sending Invoice ${params.invoiceNum} to ${params.toEmail}`);
  
  const formatDateDDMMYYYY = (dateVal?: string): string => {
    if (!dateVal) return '';
    const ymdMatch = String(dateVal).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) return `${ymdMatch[3].padStart(2, '0')}/${ymdMatch[2].padStart(2, '0')}/${ymdMatch[1]}`;
    return dateVal;
  };

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Invoice ${params.invoiceNum}</title>
    </head>
    <body style="margin: 0; padding: 20px 10px; background-color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <div style="max-width: 540px; margin: 0 auto; background-color: #ffffff; color: #111827; padding: 28px 24px; border-radius: 16px; border: 1px solid #e5e7eb; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        
        <!-- Compact Official Tillana Wordmark Header -->
        <div style="border-bottom: 1px solid #e5e7eb; padding-bottom: 14px; margin-bottom: 20px;">
          <img 
            src="cid:afterbrakes-tillana-header" 
            alt="After Brakes" 
            width="140"
            height="21"
            style="display: block; width: 140px; max-width: 140px; height: 21px; border: 0; outline: none;"
          />
        </div>

        <p style="font-size: 14px; line-height: 1.6; color: #1f2937; margin: 0 0 18px 0;">
          Hello <strong>${params.customerName}</strong>,<br/>
          Here is your official vehicle booking invoice for <strong>${params.vehicleName}</strong>.
        </p>

        <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 18px; margin-bottom: 20px;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #374151;">
            <tr>
              <td style="padding: 6px 0; color: #6b7280;">Booking ID</td>
              <td style="padding: 6px 0; text-align: right; color: #111827; font-family: monospace; font-weight: bold;">${params.invoiceNum}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #6b7280;">Vehicle</td>
              <td style="padding: 6px 0; text-align: right; color: #111827; font-weight: 600;">${params.vehicleName}</td>
            </tr>
            ${params.startDate || params.startTime ? `
            <tr>
              <td style="padding: 6px 0; color: #6b7280;">From (Pickup)</td>
              <td style="padding: 6px 0; text-align: right; color: #111827; font-weight: 600;">${formatDateDDMMYYYY(params.startDate)}${params.startTime ? ` • ${params.startTime}` : ''}</td>
            </tr>
            ` : ''}
            ${params.endDate || params.endTime ? `
            <tr>
              <td style="padding: 6px 0; color: #6b7280;">To (Return)</td>
              <td style="padding: 6px 0; text-align: right; color: #111827; font-weight: 600;">${formatDateDDMMYYYY(params.endDate)}${params.endTime ? ` • ${params.endTime}` : ''}</td>
            </tr>
            ` : ''}
            <tr style="border-top: 1px solid #e5e7eb;">
              <td style="padding: 12px 0 4px 0; font-size: 14px; font-weight: bold; color: #111827;">Total Amount Paid Online</td>
              <td style="padding: 12px 0 4px 0; text-align: right; font-size: 18px; font-weight: 800; color: #111827; font-family: monospace;">₹${params.totalAmount.toLocaleString('en-IN')}</td>
            </tr>
            ${params.depositAmount && params.depositAmount > 0 ? `
            <tr style="border-top: 1px dashed #d1d5db;">
              <td style="padding: 10px 0 4px 0; font-size: 13px; font-weight: 600; color: #374151;">
                Security Deposit (Pay Later)
                <div style="font-size: 11px; color: #6b7280; font-weight: normal;">To be paid directly to host at delivery • Refundable</div>
              </td>
              <td style="padding: 10px 0 4px 0; text-align: right; font-size: 15px; font-weight: 700; color: #111827; font-family: monospace;">₹${params.depositAmount.toLocaleString('en-IN')}</td>
            </tr>
            ` : ''}
          </table>
        </div>

        <p style="font-size: 13px; color: #6b7280; line-height: 1.5; margin: 0 0 20px 0;">
          Your complete official invoice document has been generated and attached to this email as a PDF.
        </p>

        <div style="border-top: 1px solid #e5e7eb; padding-top: 16px; font-size: 11px; color: #6b7280; text-align: center;">
          After Brakes Car &amp; Bike Rentals Marketplace App
        </div>
      </div>
    </body>
    </html>
  `;

  if (process.env.SMTP_HOST && process.env.SMTP_HOST !== 'smtp.example.com') {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      }
    });

    const mailOptions: any = {
      from: '"After Brakes" <afterbrakes@gmail.com>',
      to: params.toEmail,
      subject: `Invoice ${params.invoiceNum} - ${params.vehicleName} Booking`,
      html: htmlContent,
    };

    const attachments: any[] = [
      {
        filename: 'afterbrakes-header.png',
        content: Buffer.from(AFTERBRAKES_TILLANA_LOGO_BASE64, 'base64'),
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

    const info = await transporter.sendMail(mailOptions);
    console.log(`[Email Service] Invoice email sent to ${params.toEmail}`, info.messageId);
    return { success: true, messageId: info.messageId };
  } else {
    console.log(`=========================================`);
    console.log(`[Email Service] INVOICE DISPATCHED (DEV MODE)`);
    console.log(`To: ${params.toEmail}`);
    console.log(`Invoice: ${params.invoiceNum} - ${params.vehicleName}`);
    console.log(`Amount: ₹${params.totalAmount}`);
    console.log(`Attachment: ${params.pdfBase64 ? 'PDF Included' : 'No attachment'}`);
    console.log(`=========================================`);
    return { success: true, mock: true };
  }
};

