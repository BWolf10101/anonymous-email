const express = require('express');
const nodemailer = require('nodemailer');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const validator = require('validator');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors({
    origin: [
        'http://localhost:8080',
        'http://localhost:3001',    // Tambahkan ini untuk port 3001
        'http://localhost:3000',
        'http://localhost',         
        'http://127.0.0.1:8080',
        'http://127.0.0.1:3001',   // Tambahkan ini juga
        'http://127.0.0.1:3000',
        'http://127.0.0.1',
        process.env.FRONTEND_URL
    ].filter(Boolean),
    credentials: true
}));
app.use(express.json({ limit: '10mb' }));

// Rate limiting
const emailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // Limit each IP to 5 email requests per windowMs
    message: {
        error: 'Too many email requests from this IP, please try again later.'
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// Apply rate limiting to email sending endpoint
app.use('/api/send-email', emailLimiter);

// Email configuration - Configure these in your .env file
const createTransporter = () => {
    // You can use different email services
    const config = {
        gmail: {
            service: 'gmail',
            auth: {
                user: process.env.GMAIL_USER,
                pass: process.env.GMAIL_APP_PASSWORD // Use App Password, not regular password
            }
        },
        outlook: {
            service: 'hotmail',
            auth: {
                user: process.env.OUTLOOK_USER,
                pass: process.env.OUTLOOK_PASSWORD
            }
        },
        smtp: {
            host: process.env.SMTP_HOST,
            port: process.env.SMTP_PORT || 587,
            secure: process.env.SMTP_SECURE === 'true',
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASSWORD
            }
        }
    };

    const emailService = process.env.EMAIL_SERVICE || 'gmail';
    return nodemailer.createTransport(config[emailService]);
};

// Tambahkan route untuk root /api
app.get('/api', (req, res) => {
    res.json({ 
        message: 'Anonymous Email API',
        version: '1.0.0',
        endpoints: {
            health: '/api/health',
            sendEmail: '/api/send-email'
        }
    });
});

// Tambahkan route untuk root /
app.get('/', (req, res) => {
    res.json({ 
        message: 'Anonymous Email Service',
        api: '/api'
    });
});

// Input validation function
const validateEmailInput = (data) => {
    const errors = [];

    if (!data.to || !validator.isEmail(data.to)) {
        errors.push('Valid recipient email is required');
    }

    if (!data.subject || data.subject.trim().length < 1) {
        errors.push('Subject is required');
    }

    if (!data.message || data.message.trim().length < 1) {
        errors.push('Message is required');
    }

    if (data.subject && data.subject.length > 200) {
        errors.push('Subject must be less than 200 characters');
    }

    if (data.message && data.message.length > 10000) {
        errors.push('Message must be less than 10,000 characters');
    }

    // Check for suspicious patterns
    const suspiciousPatterns = [
        /click\s+here/i,
        /urgent.{0,20}(action|response)/i,
        /limited\s+time\s+offer/i,
        /act\s+now/i,
        /congratulations.{0,20}winner/i
    ];

    const content = `${data.subject} ${data.message}`.toLowerCase();
    const hasSuspiciousContent = suspiciousPatterns.some(pattern => pattern.test(content));
    
    if (hasSuspiciousContent) {
        errors.push('Content appears to be spam or suspicious');
    }

    return errors;
};

// Generate anonymous sender info
const generateAnonymousSender = (senderName) => {
    const anonymousEmails = [
        'anonymous.sender.001@tempmail.com',
        'privacy.guard.002@tempmail.com',
        'secure.msg.003@tempmail.com',
        'hidden.identity.004@tempmail.com',
        'ghost.mail.005@tempmail.com'
    ];
    
    const randomEmail = anonymousEmails[Math.floor(Math.random() * anonymousEmails.length)];
    const cleanName = (senderName || 'Anonymous').replace(/[<>]/g, '').trim();
    
    return {
        name: cleanName,
        email: randomEmail
    };
};

// API Routes
app.get('/api/health', (req, res) => {
    console.log('Health check accessed');
    res.json({ 
        status: 'OK', 
        message: 'Anonymous Email Service is running',
        timestamp: new Date().toISOString()
    });
});

app.post('/api/send-email', async (req, res) => {
    console.log('Send email endpoint accessed');
    console.log('Request body:', req.body);
    try {
        const { to, subject, message, senderName, priority, options } = req.body;

        // Validate input
        const validationErrors = validateEmailInput({ to, subject, message });
        if (validationErrors.length > 0) {
            return res.status(400).json({
                error: 'Validation failed',
                details: validationErrors
            });
        }

        // Generate unique tracking ID for logging
        const trackingId = crypto.randomBytes(16).toString('hex');
        
        console.log(`[${trackingId}] Processing anonymous email to: ${to.replace(/(.{2}).*(@.*)/, '$1***$2')}`);

        // Create email transporter
        const transporter = createTransporter();

        // Verify transporter configuration
        try {
            await transporter.verify();
        } catch (error) {
            console.error('Email transporter verification failed:', error);
            return res.status(500).json({
                error: 'Email service configuration error. Please contact administrator.'
            });
        }

        // Generate anonymous sender
        const sender = generateAnonymousSender(senderName);

        // Prepare email content
        let htmlMessage = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                    <h2 style="color: white; margin: 0;">📨 Anonymous Message</h2>
                    <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">You have received a message through our anonymous email service</p>
                </div>
                
                <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px;">
                    <div style="background: white; padding: 25px; border-radius: 8px; margin-bottom: 20px;">
                        <h3 style="color: #333; margin-top: 0;">Message Content:</h3>
                        <div style="background: #f8f9fa; padding: 20px; border-radius: 5px; border-left: 4px solid #667eea;">
                            ${message.replace(/\n/g, '<br>')}
                        </div>
                    </div>
                    
                    <div style="font-size: 12px; color: #666; border-top: 1px solid #dee2e6; padding-top: 15px;">
                        <p><strong>From:</strong> ${sender.name}</p>
                        <p><strong>Priority:</strong> ${priority || 'Normal'}</p>
                        <p><strong>Sent:</strong> ${new Date().toLocaleString()}</p>
                        ${options?.selfDestruct ? '<p><strong>⚠️ This message will self-destruct in 24 hours</strong></p>' : ''}
                        ${options?.noTracking ? '<p><strong>🔒 No tracking pixels included</strong></p>' : ''}
                    </div>
                    
                    <div style="margin-top: 20px; padding: 15px; background: #fff3cd; border-radius: 5px; font-size: 12px; color: #856404;">
                        <strong>Privacy Notice:</strong> This message was sent anonymously. Please do not reply to this email address as it is not monitored. If you believe this message violates our terms of service, please report it to our abuse team.
                    </div>
                </div>
            </div>
        `;

        // Email options
        const mailOptions = {
            from: {
                name: sender.name,
                address: process.env.SMTP_USER || process.env.GMAIL_USER
            },
            replyTo: sender.email, // Non-monitored reply address
            to: to,
            subject: `[Anonymous] ${subject}`,
            html: htmlMessage,
            text: `Anonymous Message:\n\n${message}\n\n---\nFrom: ${sender.name}\nSent: ${new Date().toLocaleString()}`,
            priority: priority === 'high' ? 'high' : priority === 'low' ? 'low' : 'normal',
            headers: {
                'X-Anonymous-Email': 'true',
                'X-Tracking-ID': trackingId,
                'X-Priority': priority || 'normal'
            }
        };

        // Remove tracking pixels if requested
        if (options?.noTracking) {
            mailOptions.headers['X-No-Tracking'] = 'true';
        }

        // Send email
        const result = await transporter.sendMail(mailOptions);
        
        console.log(`[${trackingId}] Email sent successfully. Message ID: ${result.messageId}`);

        // Log successful send (without sensitive data)
        const logEntry = {
            timestamp: new Date().toISOString(),
            trackingId: trackingId,
            recipient: to.replace(/(.{2}).*(@.*)/, '$1***$2'),
            subject: subject.substring(0, 50) + (subject.length > 50 ? '...' : ''),
            senderName: sender.name,
            priority: priority || 'normal',
            options: options || {},
            messageId: result.messageId,
            status: 'sent'
        };

        // In production, you might want to store this in a database
        console.log('Email Log:', JSON.stringify(logEntry, null, 2));

        res.json({
            success: true,
            message: 'Anonymous email sent successfully',
            trackingId: trackingId,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Email sending error:', error);
        
        res.status(500).json({
            error: 'Failed to send email',
            message: 'Internal server error occurred while sending the email'
        });
    }
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    res.status(500).json({
        error: 'Internal server error',
        message: 'Something went wrong on the server'
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: 'Not found',
        message: 'The requested endpoint does not exist'
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Anonymous Email Server running on port ${PORT}`);
    console.log(`📧 Email service: ${process.env.EMAIL_SERVICE || 'gmail'}`);
    console.log(`🔒 CORS origin: ${process.env.FRONTEND_URL || 'http://localhost:8080'}`);
    console.log(`⚡ Rate limit: 5 emails per 15 minutes per IP`);
    console.log('\n📋 Make sure to configure your .env file with email credentials!');
});

module.exports = app;