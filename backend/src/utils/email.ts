import nodemailer from 'nodemailer';

export const sendOTP = async (email: string, otp: string) => {
  console.log(`[Email Service] Sending OTP ${otp} to ${email}`);
  let transporter;
  if (process.env.SMTP_HOST && process.env.SMTP_HOST !== 'smtp.example.com') {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      }
    });
  } else {
    console.log(`[Email Service] Missing real SMTP credentials. Generating Ethereal test account...`);
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
  }

  const info = await transporter.sendMail({
    from: '"After Brakes" <afterbrakes@gmail.com>',
    to: email,
    subject: 'Your Login Code',
    text: `Your After Brakes login code is ${otp}. It expires in 10 minutes.`
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  console.log(`[Email Service] Sent! Preview URL: ${previewUrl}`);
  return previewUrl;
};
