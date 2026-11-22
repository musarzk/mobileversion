import nodemailer from 'nodemailer';

interface BookingEmailData {
  bookingId: string;
  propertyTitle: string;
  propertyLocation?: string;
  propertyPrice?: number;
  visitDate: string;
  visitTime: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  notes?: string;
}

// Create reusable transporter object using environment variables
const createTransporter = () => {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
};

/**
 * Send booking confirmation email to client and notification to administrator
 * Gracefully logs without throwing if email service is unconfigured or encounters an error.
 */
export async function sendBookingNotifications(data: BookingEmailData): Promise<boolean> {
  const transporter = createTransporter();
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@realconnect.com';
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@realconnect.com';

  if (!transporter) {
    console.log('ℹ️ [Email Service] SMTP configuration not present. Email notification skipped for booking:', data.bookingId);
    return false;
  }

  try {
    // 1. Client Acknowledgement Email
    const clientMailOptions = {
      from: `"Realconnect Properties" <${fromAddress}>`,
      to: data.clientEmail,
      subject: `Property Inspection Confirmed: ${data.propertyTitle} [Ref: #${data.bookingId.slice(-6).toUpperCase()}]`,
      html: `
        <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #07648f; padding: 24px; text-align: center;">
            <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700;">Realconnect Properties</h1>
            <p style="color: #e0f2fe; margin: 6px 0 0 0; font-size: 14px;">Appointment Request Received</p>
          </div>
          <div style="padding: 24px;">
            <h2 style="color: #111827; font-size: 18px; margin-top: 0;">Hello ${data.clientName},</h2>
            <p style="color: #4b5563; line-height: 1.6; font-size: 15px;">
              Thank you for scheduling a physical visit to inspect <strong>${data.propertyTitle}</strong>. Your appointment request has been logged successfully and our property management team has been notified.
            </p>
            
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin: 20px 0;">
              <h3 style="color: #07648f; font-size: 15px; margin: 0 0 12px 0; text-transform: uppercase; letter-spacing: 0.5px;">Appointment Details</h3>
              <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #334155;">
                <tr>
                  <td style="padding: 6px 0; font-weight: 600; width: 140px;">Booking Ref:</td>
                  <td style="padding: 6px 0;">#${data.bookingId.slice(-6).toUpperCase()}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; font-weight: 600;">Property:</td>
                  <td style="padding: 6px 0;">${data.propertyTitle}</td>
                </tr>
                ${data.propertyLocation ? `
                <tr>
                  <td style="padding: 6px 0; font-weight: 600;">Location:</td>
                  <td style="padding: 6px 0;">${data.propertyLocation}</td>
                </tr>` : ''}
                <tr>
                  <td style="padding: 6px 0; font-weight: 600;">Visit Date:</td>
                  <td style="padding: 6px 0; color: #0284c7; font-weight: 600;">${data.visitDate}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; font-weight: 600;">Visit Time:</td>
                  <td style="padding: 6px 0; color: #0284c7; font-weight: 600;">${data.visitTime}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; font-weight: 600;">Status:</td>
                  <td style="padding: 6px 0;"><span style="background-color: #fef3c7; color: #b45309; padding: 3px 8px; border-radius: 4px; font-size: 12px; font-weight: 600;">Pending Confirmation</span></td>
                </tr>
              </table>
            </div>

            <p style="color: #64748b; font-size: 13px; line-height: 1.5;">
              An agent will reach out via phone at <strong>${data.clientPhone}</strong> prior to your visit to confirm access and provide arrival directions.
            </p>
          </div>
          <div style="background-color: #f1f5f9; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8;">
            &copy; ${new Date().getFullYear()} Realconnect Properties. All rights reserved.
          </div>
        </div>
      `,
    };

    // 2. Admin Alert Email
    const adminMailOptions = {
      from: `"Realconnect System" <${fromAddress}>`,
      to: adminEmail,
      subject: `[New Visit Booking] ${data.propertyTitle} by ${data.clientName}`,
      html: `
        <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #07648f;">New Inspection Appointment Scheduled</h2>
          <p>A new property inspection appointment has been booked via the mobile app.</p>
          <ul>
            <li><strong>Booking ID:</strong> ${data.bookingId}</li>
            <li><strong>Property:</strong> ${data.propertyTitle}</li>
            <li><strong>Date:</strong> ${data.visitDate}</li>
            <li><strong>Time:</strong> ${data.visitTime}</li>
            <li><strong>Client Name:</strong> ${data.clientName}</li>
            <li><strong>Client Email:</strong> <a href="mailto:${data.clientEmail}">${data.clientEmail}</a></li>
            <li><strong>Client Phone:</strong> <a href="tel:${data.clientPhone}">${data.clientPhone}</a></li>
            ${data.notes ? `<li><strong>Notes:</strong> ${data.notes}</li>` : ''}
          </ul>
        </div>
      `,
    };

    await Promise.allSettled([
      transporter.sendMail(clientMailOptions),
      transporter.sendMail(adminMailOptions),
    ]);

    console.log(`✅ [Email Service] Notifications dispatched for booking ${data.bookingId}`);
    return true;
  } catch (error) {
    console.error(`⚠️ [Email Service] Non-fatal error sending notification:`, error);
    return false;
  }
}
