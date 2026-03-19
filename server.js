const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const nodemailer = require('nodemailer');

const app = express();

// Middleware
app.use(cors({
    origin: ['http://localhost:5500', 'http://127.0.0.1:5500'],
    credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve static files
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use('/frontend', express.static(path.join(__dirname, '../frontend')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/voice-notes', express.static(path.join(__dirname, 'voice-notes')));

// Create directories
const dirs = ['uploads', 'voice-notes'];
dirs.forEach(dir => {
    const dirPath = path.join(__dirname, dir);
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
        console.log(`✅ Created directory: ${dir}`);
    }
});

// ===========================================
// DATABASE CONNECTION
// ===========================================
const pool = new Pool({
    user: 'postgres',
    password: 'B@kye2003',
    host: 'localhost',
    port: 5432,
    database: 'denam_services'
});

pool.connect((err) => {
    if (err) {
        console.error('❌ Database connection error:', err.message);
    } else {
        console.log('✅ Database connected successfully');
        initDatabase();
    }
});

// ===========================================
// INITIALIZE DATABASE
// ===========================================
async function initDatabase() {
    try {
        // Create admin_users table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS admin_users (
                id SERIAL PRIMARY KEY,
                username VARCHAR(50) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                full_name VARCHAR(100),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                last_login TIMESTAMP
            )
        `);
        console.log('✅ Admin table ready');

        // Create clients table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS clients (
                id SERIAL PRIMARY KEY,
                full_name VARCHAR(100) NOT NULL,
                email VARCHAR(100) NOT NULL,
                phone VARCHAR(20) NOT NULL,
                tracking_number VARCHAR(50) UNIQUE NOT NULL,
                service_type VARCHAR(100),
                message TEXT,
                status VARCHAR(50) DEFAULT 'new',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP,
                last_login TIMESTAMP
            )
        `);
        console.log('✅ Clients table ready');

        // Create messages table
        await pool.query(`
            CREATE TABLE IF NOT EXISTS messages (
                id SERIAL PRIMARY KEY,
                client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
                sender VARCHAR(20) NOT NULL,
                message TEXT,
                file_name VARCHAR(255),
                file_path VARCHAR(500),
                file_size INTEGER,
                voice_note_path VARCHAR(500),
                is_read BOOLEAN DEFAULT false,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Messages table ready');

        // Check if admin exists
        const adminCheck = await pool.query('SELECT * FROM admin_users WHERE username = $1', ['admin']);
        
        if (adminCheck.rows.length === 0) {
            const hashedPassword = await bcrypt.hash('Admin123!', 10);
            await pool.query(
                'INSERT INTO admin_users (username, password_hash, full_name) VALUES ($1, $2, $3)',
                ['admin', hashedPassword, 'System Administrator']
            );
            console.log('✅ Default admin created (admin/Admin123!)');
        }

    } catch (error) {
        console.error('❌ Database init error:', error);
    }
}

// ===========================================
// EMAIL CONFIGURATION
// ===========================================
const transporter = nodemailer.createTransport({
    host: 'smtp.mail.yahoo.com',
    port: 587,
    secure: false,
    auth: {
        user: 'denamservices@yahoo.com',
        pass: 'fgdpvvbopoddiuow'
    },
    tls: {
        rejectUnauthorized: false
    }
});

transporter.verify((error, success) => {
    if (error) {
        console.log('❌ Email configuration error:', error.message);
    } else {
        console.log('✅ Email server ready');
    }
});

// ===========================================
// FILE UPLOAD CONFIG
// ===========================================
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (file.fieldname === 'voice_note') {
            cb(null, path.join(__dirname, 'voice-notes/'));
        } else {
            cb(null, path.join(__dirname, 'uploads/'));
        }
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, uniqueSuffix + ext);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 },
});

// ===========================================
// AUTHENTICATION MIDDLEWARE
// ===========================================
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ message: 'Access token required' });
    }
    
    jwt.verify(token, 'denam-services-secret-key-2024', (err, user) => {
        if (err) {
            return res.status(403).json({ message: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
}

// ===========================================
// PUBLIC INQUIRY
// ===========================================
app.post('/api/inquiry', async (req, res) => {
    try {
        const { fullName, email, phone, serviceType, message } = req.body;
        
        if (!fullName || !email || !phone) {
            return res.status(400).json({ message: 'Please fill all required fields' });
        }
        
        const trackingNumber = 'DEN' + Date.now().toString().slice(-8) + Math.random().toString(36).substring(2, 5).toUpperCase();
        
        const result = await pool.query(
            `INSERT INTO clients (full_name, email, phone, tracking_number, service_type, message, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'new') RETURNING id`,
            [fullName, email, phone, trackingNumber, serviceType, message]
        );
        
        const clientId = result.rows[0].id;
        
        await pool.query(
            'INSERT INTO messages (client_id, sender, message) VALUES ($1, $2, $3)',
            [clientId, 'client', message]
        );
        
        // Send email to client
        const clientEmailHtml = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f8f9fa; border-radius: 10px;">
                <div style="text-align: center; margin-bottom: 30px;">
                    <h1 style="color: #0066CC;">DENAM <span style="color: #1A1A1A;">SERVICES</span></h1>
                </div>
                <h2 style="color: #333;">Thank you for contacting us, ${fullName}!</h2>
                <p style="color: #666;">Your inquiry has been received.</p>
                <p style="color: #666;"><strong>Tracking Number:</strong> ${trackingNumber}</p>
                <p style="color: #666;">Use your email and phone to track your inquiry.</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="http://localhost:5500/frontend/client-portal.html" style="background: #0066CC; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">Track Your Inquiry</a>
                </div>
                <p style="color: #999; font-size: 12px; text-align: center;">&copy; 2026 Denam Services Ltd.</p>
            </div>
        `;
        
        await transporter.sendMail({
            from: '"Denam Services" <denamservices@yahoo.com>',
            to: email,
            subject: '✅ Inquiry Received - Denam Services',
            html: clientEmailHtml
        }).catch(e => console.log('Email error (client):', e));
        
        // Send email to ADMIN
        const adminEmailHtml = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
                <h2 style="color: #0066CC; margin-bottom: 20px;">🔔 New Client Inquiry</h2>
                <table style="width: 100%; border-collapse: collapse;">
                    <tr><td style="padding: 8px; background: #f0f0f0;"><strong>Name:</strong></td><td style="padding: 8px;">${fullName}</td></tr>
                    <tr><td style="padding: 8px; background: #f0f0f0;"><strong>Email:</strong></td><td style="padding: 8px;">${email}</td></tr>
                    <tr><td style="padding: 8px; background: #f0f0f0;"><strong>Phone:</strong></td><td style="padding: 8px;">${phone}</td></tr>
                    <tr><td style="padding: 8px; background: #f0f0f0;"><strong>Service:</strong></td><td style="padding: 8px;">${serviceType}</td></tr>
                    <tr><td style="padding: 8px; background: #f0f0f0;"><strong>Message:</strong></td><td style="padding: 8px;">${message}</td></tr>
                    <tr><td style="padding: 8px; background: #f0f0f0;"><strong>Tracking:</strong></td><td style="padding: 8px;">${trackingNumber}</td></tr>
                </table>
                <div style="text-align: center; margin-top: 30px;">
                    <a href="http://localhost:5000/admin/inquiry-details.html?id=${clientId}" style="background: #0066CC; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">View in Admin Dashboard</a>
                </div>
            </div>
        `;
        
        await transporter.sendMail({
            from: '"Denam Services" <denamservices@yahoo.com>',
            to: 'denamservices@yahoo.com',
            subject: '🔔 New Client Inquiry',
            html: adminEmailHtml
        }).catch(e => console.log('Email error (admin):', e));
        
        res.json({
            success: true,
            message: '✅ Inquiry sent successfully',
            trackingNumber
        });
        
    } catch (error) {
        console.error('Inquiry error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// CLIENT LOGIN
// ===========================================
app.post('/api/client/login', async (req, res) => {
    try {
        const { email, phone } = req.body;
        
        const client = await pool.query(
            'SELECT * FROM clients WHERE email = $1 AND phone = $2',
            [email, phone]
        );
        
        if (client.rows.length === 0) {
            return res.status(404).json({ message: 'No account found with these credentials' });
        }
        
        const clientData = client.rows[0];
        
        const token = jwt.sign(
            { id: clientData.id, email: clientData.email },
            'denam-services-secret-key-2024',
            { expiresIn: '30d' }
        );
        
        await pool.query(
            'UPDATE clients SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
            [clientData.id]
        );
        
        const messages = await pool.query(
            'SELECT * FROM messages WHERE client_id = $1 ORDER BY created_at ASC',
            [clientData.id]
        );
        
        res.json({
            success: true,
            token,
            client: clientData,
            messages: messages.rows
        });
        
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// CLIENT SEND MESSAGE
// ===========================================
app.post('/api/client/send-message', authenticateToken, upload.single('file'), async (req, res) => {
    try {
        const { message } = req.body;
        const clientId = req.user.id;
        
        await pool.query(
            `INSERT INTO messages (client_id, sender, message, file_name, file_path, file_size)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
                clientId,
                'client',
                message || (req.file ? 'Sent a file' : ''),
                req.file ? req.file.originalname : null,
                req.file ? req.file.filename : null,
                req.file ? req.file.size : null
            ]
        );
        
        await pool.query(
            "UPDATE clients SET status = 'replied', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
            [clientId]
        );
        
        // Get client info for admin notification
        const client = await pool.query('SELECT full_name FROM clients WHERE id = $1', [clientId]);
        
        // Send notification to ADMIN only
        await transporter.sendMail({
            from: '"Denam Services" <denamservices@yahoo.com>',
            to: 'denamservices@yahoo.com',
            subject: `💬 New Message from ${client.rows[0].full_name}`,
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px;">
                    <h2 style="color: #0066CC;">New Message from ${client.rows[0].full_name}</h2>
                    <p><strong>Message:</strong> ${message || 'Sent a file'}</p>
                    ${req.file ? `<p><strong>File:</strong> ${req.file.originalname}</p>` : ''}
                    <a href="http://localhost:5000/admin/inquiry-details.html?id=${clientId}">View in Admin</a>
                </div>
            `
        }).catch(e => console.log('Email error:', e));
        
        res.json({ success: true, message: 'Message sent' });
        
    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// CLIENT GET DATA
// ===========================================
app.get('/api/client/data', authenticateToken, async (req, res) => {
    try {
        const client = await pool.query('SELECT * FROM clients WHERE id = $1', [req.user.id]);
        
        if (client.rows.length === 0) {
            return res.status(404).json({ message: 'Client not found' });
        }
        
        const messages = await pool.query(
            'SELECT * FROM messages WHERE client_id = $1 ORDER BY created_at ASC',
            [req.user.id]
        );
        
        // Mark admin messages as read when client views them
        await pool.query(
            "UPDATE messages SET is_read = true WHERE client_id = $1 AND sender = 'admin' AND is_read = false",
            [req.user.id]
        );
        
        res.json({
            client: client.rows[0],
            messages: messages.rows
        });
        
    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// ADMIN LOGIN
// ===========================================
app.post('/api/admin/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        const result = await pool.query('SELECT * FROM admin_users WHERE username = $1', [username]);
        
        if (result.rows.length === 0) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }
        
        const admin = result.rows[0];
        const validPassword = await bcrypt.compare(password, admin.password_hash);
        
        if (!validPassword) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }
        
        await pool.query('UPDATE admin_users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [admin.id]);
        
        const token = jwt.sign(
            { id: admin.id, username: admin.username },
            'denam-services-secret-key-2024',
            { expiresIn: '7d' }
        );
        
        res.json({
            success: true,
            token,
            admin: {
                id: admin.id,
                username: admin.username,
                full_name: admin.full_name
            }
        });
        
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// ADMIN STATS - FIXED
// ===========================================
app.get('/api/admin/stats', authenticateToken, async (req, res) => {
    try {
        const totalClients = await pool.query('SELECT COUNT(*) FROM clients');
        const newToday = await pool.query("SELECT COUNT(*) FROM clients WHERE DATE(created_at) = CURRENT_DATE");
        const unreadMessages = await pool.query("SELECT COUNT(*) FROM messages WHERE is_read = false AND sender = 'client'");
        const pendingInquiries = await pool.query("SELECT COUNT(*) FROM clients WHERE status = 'new'");
        
        const recentInquiries = await pool.query(
            `SELECT id, full_name, email, service_type, status, created_at,
                    (SELECT COUNT(*) FROM messages WHERE client_id = clients.id AND is_read = false AND sender = 'client') as unread_count
             FROM clients 
             ORDER BY created_at DESC 
             LIMIT 10`
        );
        
        res.json({
            stats: {
                totalClients: parseInt(totalClients.rows[0].count),
                newToday: parseInt(newToday.rows[0].count),
                unreadMessages: parseInt(unreadMessages.rows[0].count),
                pendingInquiries: parseInt(pendingInquiries.rows[0].count)
            },
            recentInquiries: recentInquiries.rows
        });
        
    } catch (error) {
        console.error('Stats error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// ADMIN GET INQUIRIES - FIXED
// ===========================================
app.get('/api/admin/inquiries', authenticateToken, async (req, res) => {
    try {
        const inquiries = await pool.query(`
            SELECT 
                c.*, 
                (SELECT COUNT(*) FROM messages WHERE client_id = c.id AND is_read = false AND sender = 'client') as unread_count,
                (SELECT COUNT(*) FROM messages WHERE client_id = c.id) as message_count,
                (SELECT MAX(created_at) FROM messages WHERE client_id = c.id) as last_message_time
            FROM clients c
            ORDER BY 
                CASE WHEN (SELECT COUNT(*) FROM messages WHERE client_id = c.id AND is_read = false AND sender = 'client') > 0 
                     THEN 1 ELSE 2 END,
                c.created_at DESC
        `);
        
        res.json(inquiries.rows);
        
    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// ADMIN GET SINGLE INQUIRY - FIXED (CRITICAL)
// ===========================================
app.get('/api/admin/inquiry/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        const inquiry = await pool.query('SELECT * FROM clients WHERE id = $1', [id]);
        
        if (inquiry.rows.length === 0) {
            return res.status(404).json({ message: 'Inquiry not found' });
        }
        
        const messages = await pool.query(
            'SELECT * FROM messages WHERE client_id = $1 ORDER BY created_at ASC',
            [id]
        );
        
        // CRITICAL: MARK ALL CLIENT MESSAGES AS READ WHEN ADMIN VIEWS THEM
        const updateResult = await pool.query(
            "UPDATE messages SET is_read = true WHERE client_id = $1 AND sender = 'client' AND is_read = false RETURNING id",
            [id]
        );
        
        console.log(`✅ Marked ${updateResult.rowCount} messages as read for client ${id}`);
        
        res.json({
            inquiry: inquiry.rows[0],
            messages: messages.rows
        });
        
    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// ADMIN SEND REPLY
// ===========================================
app.post('/api/admin/reply', authenticateToken, upload.single('file'), async (req, res) => {
    try {
        const { clientId, message } = req.body;
        
        if (!message && !req.file) {
            return res.status(400).json({ message: 'Message or file required' });
        }
        
        // Save message to database
        await pool.query(
            `INSERT INTO messages (client_id, sender, message, file_name, file_path, file_size)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
                clientId,
                'admin',
                message || (req.file ? 'Sent a file' : ''),
                req.file ? req.file.originalname : null,
                req.file ? req.file.filename : null,
                req.file ? req.file.size : null
            ]
        );
        
        // Update client status
        await pool.query(
            "UPDATE clients SET status = 'replied', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
            [clientId]
        );
        
        // Get client email
        const client = await pool.query('SELECT email, full_name FROM clients WHERE id = $1', [clientId]);
        const clientEmail = client.rows[0].email;
        const clientName = client.rows[0].full_name;
        
        console.log(`📧 Sending reply email to client: ${clientEmail}`);
        
        // Send email ONLY to client
        await transporter.sendMail({
            from: '"Denam Services" <denamservices@yahoo.com>',
            to: clientEmail,
            subject: '📬 New Reply from Denam Services',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f8f9fa; border-radius: 10px;">
                    <div style="text-align: center; margin-bottom: 30px;">
                        <h1 style="color: #0066CC;">DENAM <span style="color: #1A1A1A;">SERVICES</span></h1>
                    </div>
                    
                    <h2 style="color: #333;">You have a new reply, ${clientName}!</h2>
                    
                    <div style="background: white; padding: 25px; border-radius: 10px; margin: 20px 0;">
                        <p style="color: #666;">Our team has responded to your inquiry. Click the button below to view the message:</p>
                        
                        <div style="text-align: center; margin: 30px 0;">
                            <a href="http://localhost:5500/frontend/client-portal.html" 
                               style="background: #0066CC; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                                View Reply
                            </a>
                        </div>
                    </div>
                    
                    <p style="color: #999; font-size: 12px; text-align: center;">&copy; 2026 Denam Services Ltd. All rights reserved.</p>
                </div>
            `
        }).catch(e => console.log('Email error:', e));
        
        console.log(`✅ Reply sent to client: ${clientEmail}`);
        
        res.json({ success: true, message: 'Reply sent' });
        
    } catch (error) {
        console.error('Reply error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// VIEW FILE
// ===========================================
app.get('/api/view/:filename', (req, res) => {
    const filename = req.params.filename;
    const filepath = path.join(__dirname, 'uploads', filename);
    
    if (fs.existsSync(filepath)) {
        res.sendFile(filepath);
    } else {
        res.status(404).json({ message: 'File not found' });
    }
});

// ===========================================
// DOWNLOAD FILE
// ===========================================
app.get('/api/download/:filename', (req, res) => {
    const filename = req.params.filename;
    const filepath = path.join(__dirname, 'uploads', filename);
    
    if (fs.existsSync(filepath)) {
        res.download(filepath);
    } else {
        res.status(404).json({ message: 'File not found' });
    }
});

// ===========================================
// SETUP ADMIN
// ===========================================
app.get('/api/setup-admin', async (req, res) => {
    try {
        await pool.query('DROP TABLE IF EXISTS messages CASCADE');
        await pool.query('DROP TABLE IF EXISTS clients CASCADE');
        await pool.query('DROP TABLE IF EXISTS admin_users CASCADE');
        
        await initDatabase();
        
        res.send(`
            <html>
                <body style="font-family: Arial; text-align: center; padding: 50px;">
                    <h2 style="color: #0066CC;">✅ Setup Complete!</h2>
                    <p><strong>Username:</strong> admin</p>
                    <p><strong>Password:</strong> Admin123!</p>
                    <a href="/admin/index.html">Go to Admin Login</a>
                </body>
            </html>
        `);
    } catch (error) {
        res.status(500).send('Error: ' + error.message);
    }
});

// ===========================================
// TEST ROUTE
// ===========================================
app.get('/api/test', (req, res) => {
    res.json({ message: 'API is working', time: new Date() });
});

// ===========================================
// INVOICE MANAGEMENT ENDPOINTS
// ===========================================

// GET all invoices with filters
app.get('/api/admin/invoices', authenticateToken, async (req, res) => {
    try {
        const { status, date, search } = req.query;
        
        let query = `
            SELECT 
                i.*,
                c.full_name as client_name,
                c.email as client_email
            FROM invoices i
            JOIN clients c ON i.client_id = c.id
            WHERE 1=1
        `;
        const params = [];
        
        if (status && status !== 'all') {
            params.push(status);
            query += ` AND i.status = $${params.length}`;
        }
        
        if (search) {
            params.push(`%${search}%`);
            query += ` AND (i.invoice_number ILIKE $${params.length} OR c.full_name ILIKE $${params.length})`;
        }
        
        query += ` ORDER BY i.created_at DESC`;
        
        const invoices = await pool.query(query, params);
        
        // Get stats
        const stats = await pool.query(`
            SELECT 
                COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
                COUNT(CASE WHEN status = 'paid' THEN 1 END) as paid,
                COUNT(CASE WHEN status = 'overdue' THEN 1 END) as overdue,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) as total
            FROM invoices
        `);
        
        res.json({
            invoices: invoices.rows,
            stats: stats.rows[0]
        });
        
    } catch (error) {
        console.error('Error loading invoices:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// CREATE new invoice
app.post('/api/admin/invoices/create', authenticateToken, async (req, res) => {
    try {
        const { clientId, invoiceDate, dueDate, items, notes, total } = req.body;
        
        // Generate invoice number
        const invoiceNumber = 'INV-' + Date.now().toString().slice(-8) + '-' + Math.random().toString(36).substring(2, 5).toUpperCase();
        
        // Start transaction
        await pool.query('BEGIN');
        
        // Insert invoice
        const invoiceResult = await pool.query(
            `INSERT INTO invoices (client_id, invoice_number, amount, description, status, due_date, invoice_date)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            [clientId, invoiceNumber, total, notes || 'Invoice for services', 'pending', dueDate, invoiceDate]
        );
        
        const invoiceId = invoiceResult.rows[0].id;
        
        // Insert invoice items
        for (const item of items) {
            await pool.query(
                `INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, amount)
                 VALUES ($1, $2, $3, $4, $5)`,
                [invoiceId, item.description, item.quantity, item.unit_price, item.amount]
            );
        }
        
        // Commit transaction
        await pool.query('COMMIT');
        
        // Add message to client chat
        await pool.query(
            `INSERT INTO messages (client_id, sender, message, invoice_id)
             VALUES ($1, $2, $3, $4)`,
            [clientId, 'admin', `📄 Invoice #${invoiceNumber} has been created for UGX ${Number(total).toLocaleString()}`, invoiceId]
        );
        
        res.json({ success: true, invoiceId, invoiceNumber });
        
    } catch (error) {
        await pool.query('ROLLBACK');
        console.error('Error creating invoice:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// GET single invoice with items
app.get('/api/admin/invoices/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        const invoice = await pool.query(`
            SELECT i.*, c.full_name as client_name, c.email as client_email, c.phone as client_phone
            FROM invoices i
            JOIN clients c ON i.client_id = c.id
            WHERE i.id = $1
        `, [id]);
        
        if (invoice.rows.length === 0) {
            return res.status(404).json({ message: 'Invoice not found' });
        }
        
        const items = await pool.query(
            'SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id',
            [id]
        );
        
        res.json({
            ...invoice.rows[0],
            items: items.rows
        });
        
    } catch (error) {
        console.error('Error loading invoice:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// MARK invoice as paid
app.put('/api/admin/invoices/:id/pay', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        await pool.query(
            "UPDATE invoices SET status = 'paid', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
            [id]
        );
        
        // Get invoice details for notification
        const invoice = await pool.query(`
            SELECT i.*, c.full_name, c.email
            FROM invoices i
            JOIN clients c ON i.client_id = c.id
            WHERE i.id = $1
        `, [id]);
        
        if (invoice.rows.length > 0) {
            // Add message to chat
            await pool.query(
                `INSERT INTO messages (client_id, sender, message)
                 VALUES ($1, $2, $3)`,
                [invoice.rows[0].client_id, 'admin', `✅ Invoice #${invoice.rows[0].invoice_number} has been marked as paid. Thank you!`]
            );
        }
        
        res.json({ success: true });
        
    } catch (error) {
        console.error('Error updating invoice:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// SEND invoice to client via email
app.post('/api/admin/invoices/:id/send', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        const invoice = await pool.query(`
            SELECT i.*, c.full_name, c.email
            FROM invoices i
            JOIN clients c ON i.client_id = c.id
            WHERE i.id = $1
        `, [id]);
        
        if (invoice.rows.length === 0) {
            return res.status(404).json({ message: 'Invoice not found' });
        }
        
        const inv = invoice.rows[0];
        
        // Send email to client
        const emailHtml = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #0066CC;">Invoice from Denam Services</h2>
                <p>Dear ${inv.full_name},</p>
                <p>An invoice has been created for your recent inquiry.</p>
                <div style="background: #f5f5f5; padding: 20px; border-radius: 10px; margin: 20px 0;">
                    <p><strong>Invoice Number:</strong> ${inv.invoice_number}</p>
                    <p><strong>Amount:</strong> UGX ${Number(inv.amount).toLocaleString()}</p>
                    <p><strong>Due Date:</strong> ${new Date(inv.due_date).toLocaleDateString()}</p>
                    <p><strong>Status:</strong> ${inv.status}</p>
                </div>
                <p>Log in to your client portal to view and download the invoice.</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="http://localhost:5500/frontend/client-portal.html" 
                       style="background: #0066CC; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px;">
                        View Invoice
                    </a>
                </div>
            </div>
        `;
        
        await transporter.sendMail({
            from: '"Denam Services" <denamservices@yahoo.com>',
            to: inv.email,
            subject: `📄 Invoice #${inv.invoice_number} from Denam Services`,
            html: emailHtml
        }).catch(e => console.log('Email error:', e));
        
        // Add message to chat
        await pool.query(
            `INSERT INTO messages (client_id, sender, message)
             VALUES ($1, $2, $3)`,
            [inv.client_id, 'admin', `📧 Invoice #${inv.invoice_number} has been sent to your email.`]
        );
        
        res.json({ success: true });
        
    } catch (error) {
        console.error('Error sending invoice:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// CLIENT INVOICE ENDPOINTS
// ===========================================

// GET client invoice with items
app.get('/api/client/invoice/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const clientId = req.user.id;
        
        const invoice = await pool.query(`
            SELECT i.* 
            FROM invoices i
            WHERE i.id = $1 AND i.client_id = $2
        `, [id, clientId]);
        
        if (invoice.rows.length === 0) {
            return res.status(404).json({ message: 'Invoice not found' });
        }
        
        const items = await pool.query(
            'SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id',
            [id]
        );
        
        res.json({
            ...invoice.rows[0],
            items: items.rows
        });
        
    } catch (error) {
        console.error('Error loading invoice:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// DOWNLOAD invoice PDF (simplified - returns JSON for now)
app.get('/api/client/invoice/:id/download', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const clientId = req.user.id;
        
        const invoice = await pool.query(`
            SELECT i.*, c.full_name as client_name, c.email
            FROM invoices i
            JOIN clients c ON i.client_id = c.id
            WHERE i.id = $1 AND i.client_id = $2
        `, [id, clientId]);
        
        if (invoice.rows.length === 0) {
            return res.status(404).json({ message: 'Invoice not found' });
        }
        
        const items = await pool.query(
            'SELECT * FROM invoice_items WHERE invoice_id = $1',
            [id]
        );
        
        // For now, return JSON that can be printed
        res.json({
            invoice: invoice.rows[0],
            items: items.rows
        });
        
    } catch (error) {
        console.error('Error downloading invoice:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// CLIENT INVOICE ENDPOINTS
// ===========================================

// GET client invoice with items
app.get('/api/client/invoice/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const clientId = req.user.id;
        
        const invoice = await pool.query(`
            SELECT i.* 
            FROM invoices i
            WHERE i.id = $1 AND i.client_id = $2
        `, [id, clientId]);
        
        if (invoice.rows.length === 0) {
            return res.status(404).json({ message: 'Invoice not found' });
        }
        
        const items = await pool.query(
            'SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id',
            [id]
        );
        
        res.json({
            ...invoice.rows[0],
            items: items.rows
        });
        
    } catch (error) {
        console.error('Error loading invoice:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// DOWNLOAD invoice PDF (simplified - returns JSON for now)
app.get('/api/client/invoice/:id/download', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const clientId = req.user.id;
        
        const invoice = await pool.query(`
            SELECT i.*, c.full_name as client_name, c.email
            FROM invoices i
            JOIN clients c ON i.client_id = c.id
            WHERE i.id = $1 AND i.client_id = $2
        `, [id, clientId]);
        
        if (invoice.rows.length === 0) {
            return res.status(404).json({ message: 'Invoice not found' });
        }
        
        const items = await pool.query(
            'SELECT * FROM invoice_items WHERE invoice_id = $1',
            [id]
        );
        
        // For now, return JSON that can be printed
        res.json({
            invoice: invoice.rows[0],
            items: items.rows
        });
        
    } catch (error) {
        console.error('Error downloading invoice:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// ===========================================
// START SERVER
// ===========================================
const PORT = 5000;
app.listen(PORT, () => {
    console.log('\n' + '='.repeat(50));
    console.log('🚀 DENAM SERVICES BACKEND');
    console.log('='.repeat(50));
    console.log(`📍 Server: http://localhost:${PORT}`);
    console.log(`🔧 Setup: http://localhost:${PORT}/api/setup-admin`);
    console.log(`🔑 Admin: http://localhost:${PORT}/admin/index.html`);
    console.log('='.repeat(50) + '\n');
});