const nodemailer = require('nodemailer');

// Create reusable transporter for Yahoo
const transporter = nodemailer.createTransport({
    host: 'smtp.mail.yahoo.com',
    port: 587,
    secure: false,
    auth: {
        user: 'denamservices@yahoo.com',
        pass: 'fgdpvvbopoddiuow' // Your app password
    },
    tls: {
        rejectUnauthorized: false
    }
});

// Verify connection
transporter.verify((error, success) => {
    if (error) {
        console.log('❌ Yahoo email configuration error:', error);
    } else {
        console.log('✅ Yahoo email server is ready to send messages');
    }
});

// Email templates
const emailTemplates = {
    // Welcome email for new registrations
    welcomeEmail: (name) => ({
        subject: 'Welcome to Denam Services!',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
                <div style="text-align: center; margin-bottom: 30px;">
                    <h1 style="color: #0066CC;">DENAM <span style="color: #1A1A1A;">SERVICES</span></h1>
                </div>
                <h2 style="color: #333;">Welcome ${name}!</h2>
                <p style="color: #666; line-height: 1.6;">Thank you for registering with Denam Services. We're excited to help you with your clearing and forwarding needs.</p>
                <div style="background: #f5f5f5; padding: 20px; border-radius: 10px; margin: 20px 0;">
                    <h3 style="color: #0066CC; margin-bottom: 10px;">What you can do now:</h3>
                    <ul style="color: #666; line-height: 1.8;">
                        <li>Track your shipments in real-time</li>
                        <li>Submit new clearance requests</li>
                        <li>View your inquiry history</li>
                        <li>Update your profile</li>
                    </ul>
                </div>
                <p style="color: #666;">Click the button below to access your dashboard:</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="http://localhost:5500/frontend/client-portal.html" style="background: #0066CC; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">Go to Dashboard</a>
                </div>
                <p style="color: #999; font-size: 12px; text-align: center; margin-top: 30px;">© 2026 Denam Services Ltd. All rights reserved.</p>
            </div>
        `
    }),

    // New inquiry confirmation for client
    inquiryConfirmation: (name, serviceType, trackingNumber) => ({
        subject: 'We Received Your Inquiry - Denam Services',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
                <div style="text-align: center; margin-bottom: 30px;">
                    <h1 style="color: #0066CC;">DENAM <span style="color: #1A1A1A;">SERVICES</span></h1>
                </div>
                <h2 style="color: #333;">Hello ${name},</h2>
                <p style="color: #666; line-height: 1.6;">Thank you for contacting Denam Services. We have received your inquiry regarding <strong>${serviceType}</strong>.</p>
                <div style="background: #e3f2fd; padding: 20px; border-radius: 10px; margin: 20px 0;">
                    <p style="color: #0066CC; margin: 0;"><strong>Tracking Number: ${trackingNumber}</strong></p>
                    <p style="color: #666; margin: 10px 0 0 0;">Our team will review your inquiry and get back to you within 24 hours.</p>
                </div>
                <p style="color: #666;">If you have any urgent matters, please call us at <strong>0772 484252</strong>.</p>
                <p style="color: #666;">Best regards,<br>Denam Services Team</p>
            </div>
        `
    }),

    // New inquiry notification for admin
    adminNotification: (name, email, phone, serviceType, message) => ({
        subject: '🔔 New Inquiry Received - Denam Services',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
                <h2 style="color: #0066CC; margin-bottom: 20px;">New Client Inquiry</h2>
                <table style="width: 100%; border-collapse: collapse;">
                    <tr>
                        <td style="padding: 10px; background: #f5f5f5; font-weight: bold; width: 120px;">Name:</td>
                        <td style="padding: 10px;">${name}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px; background: #f5f5f5; font-weight: bold;">Email:</td>
                        <td style="padding: 10px;">${email}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px; background: #f5f5f5; font-weight: bold;">Phone:</td>
                        <td style="padding: 10px;">${phone}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px; background: #f5f5f5; font-weight: bold;">Service:</td>
                        <td style="padding: 10px;">${serviceType}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px; background: #f5f5f5; font-weight: bold;">Message:</td>
                        <td style="padding: 10px;">${message}</td>
                    </tr>
                </table>
                <div style="text-align: center; margin-top: 30px;">
                    <a href="http://localhost:5000/admin/inquiry-details.html" style="background: #0066CC; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">View in Admin Dashboard</a>
                </div>
            </div>
        `
    }),

    // New message notification for admin
    newMessageNotification: (name, message) => ({
        subject: `💬 New Message from ${name}`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; padding: 20px;">
                <h2 style="color: #0066CC;">New Message from ${name}</h2>
                <p><strong>Message:</strong> ${message}</p>
                <a href="http://localhost:5000/admin/inquiry-details.html">View in Admin</a>
            </div>
        `
    }),

    // Reply notification for client
    replyNotification: (name) => ({
        subject: '📬 New Reply from Denam Services',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #0066CC;">You have a new reply!</h2>
                <p>Dear ${name},</p>
                <p>Our team has replied to your inquiry. Log in to your dashboard to view the message.</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="http://localhost:5500/frontend/client-portal.html" style="background: #0066CC; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px;">View Reply</a>
                </div>
            </div>
        `
    })
};

// Function to send email
async function sendEmail(to, template, data) {
    try {
        const templateFn = emailTemplates[template];
        if (!templateFn) {
            throw new Error(`Template ${template} not found`);
        }

        const emailContent = templateFn(...data);
        
        const mailOptions = {
            from: '"Denam Services" <denamservices@yahoo.com>',
            to: to,
            subject: emailContent.subject,
            html: emailContent.html
        };

        const info = await transporter.sendMail(mailOptions);
        console.log(`✅ Email sent to ${to}: ${info.messageId}`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('❌ Email sending failed:', error);
        return { success: false, error: error.message };
    }
}

module.exports = { sendEmail };