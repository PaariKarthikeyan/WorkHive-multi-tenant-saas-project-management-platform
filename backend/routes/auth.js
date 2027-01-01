const codes = require('../verification');
// backend/routes/auth.js
// Public routes — no auth middleware needed
// POST /api/auth/register  → Create tenant + admin user
// POST /api/auth/login     → Verify credentials, return JWT
//
// Schema fixes applied:
//   - users.first_name + last_name  (replaces users.name)
//   - users.role_id FK → roles.name (replaces users.role ENUM)
//   - users.is_active check added

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const db = require('../db');
const router = express.Router();

// ─── Email Transporter (for failed login security alerts) ─────────────────────
const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,          // false for port 587 (STARTTLS), true for port 465
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS   // Gmail App Password
  }
});

// ── Verify on startup ──────────────────────────────────────────
transporter.verify((error, success) => {
  if (error) {
    console.error('❌ Mailer config error:', error.message);
  } else {
    console.log('✅ Mailer ready to send');
  }
});

// ─── POST /api/auth/register ──────────────────────────────────────────────────
// Body: { org_name, plan, admin_name, admin_email, admin_password }
router.post('/register', async (req, res) => {
  const {
    org_name, plan, admin_name, admin_email: workInput, admin_password,
    secondary_email: recoveryInput, phone, two_factor_enabled
  } = req.body || {};

  const workEmail = typeof workInput === 'string' ? workInput.trim().toLowerCase() : '';
  const recoveryEmail = typeof recoveryInput === 'string' ? recoveryInput.trim().toLowerCase() : '';
  const invalid = (field, error, status = 400) => res.status(status).json({ success: false, field, error });
  const validEmail = value => value.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  if (!org_name || !admin_password || !admin_name) {
    return res.status(400).json({ success: false, error: 'Fill in all required account details.' });
  }
  if (!validEmail(workEmail)) {
    return invalid('admin_email', 'Enter a valid work email.');
  }
  if (recoveryInput != null && (typeof recoveryInput !== 'string' || !validEmail(recoveryEmail))) {
    return invalid('secondary_email', 'Enter a valid secondary email.');
  }
  if (two_factor_enabled && !recoveryEmail) {
    return invalid('secondary_email', 'Two-step verification requires a secondary email.');
  }
  if (recoveryEmail === workEmail) {
    return invalid('secondary_email', 'Use a different email from your work address.');
  }
  if (phone && !/^[+]?[\d\s\-()]{7,15}$/.test(phone)) {
    return invalid('phone', 'Enter a valid phone number.');
  }

  const selectedPlan = plan ?? 'free';
  const cycle = req.body.billing_cycle ?? 'monthly';
  try {
    require('../prices')(selectedPlan,cycle);
  } catch {
    return res.status(400).json({success:false,error:'Invalid subscription selection.'});
  }
  const workConflict = () => invalid(
    'admin_email', 'This work email is already registered. Sign in or use another work email.', 409
  );
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Work addresses identify accounts. A conflict here takes priority over recovery details.
    const [existing] = await conn.query('SELECT 1 FROM users WHERE email=? LIMIT 1', [workEmail]);
    if (existing.length) {
      await conn.rollback();
      return workConflict();
    }

    if (recoveryEmail) {
      const [matches] = await conn.execute(
        'SELECT 1 FROM users WHERE email=? OR LOWER(TRIM(secondary_email))=? LIMIT 1',
        [recoveryEmail, recoveryEmail]
      );
      if (matches.length) {
        await conn.rollback();
        return invalid('secondary_email', 'This secondary email is in use. Choose another recovery address.', 409);
      }
    }

    const [tenantResult] = await conn.query(
      'INSERT INTO tenants (name, plan) VALUES (?, ?)',
      [org_name, 'free']
    );
    const tenant_id = tenantResult.insertId;

    const nameParts = admin_name.trim().split(' ');
    const first_name = nameParts[0] || admin_name;
    const last_name = nameParts.slice(1).join(' ') || '';
    const password_hash = await bcrypt.hash(admin_password, 12);

    const [userResult] = await conn.query(
      `INSERT INTO users
         (tenant_id, role_id, first_name, last_name, email, password_hash,
          secondary_email, phone, two_factor_enabled, is_active)
       VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [tenant_id, first_name, last_name, workEmail, password_hash,
        recoveryEmail || null, phone || null, two_factor_enabled ? 1 : 0]
    );

    await conn.query(
      `INSERT INTO analytics_summary
         (tenant_id, total_projects, active_projects, total_tasks,
          completed_tasks, pending_tasks, inprogress_tasks, total_teams, total_employees)
       VALUES (?, 0,0,0,0,0,0,0,0)`,
      [tenant_id]
    );

    const invoice = await require('../billing').invoice(conn,tenant_id,selectedPlan,cycle);
    await conn.commit();
    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: { tenant_id, invoice, user_id: userResult.insertId, role: 'admin' }
    });
  } catch (err) {
    await conn.rollback();
    // Concurrent requests may pass the first check before the email unique key is committed.
    if (err.code === 'ER_DUP_ENTRY' && /users\.email|key 'email'/i.test(err.sqlMessage)) return workConflict();
    console.error('Register error:', err);
    res.status(500).json({ success: false, error: 'Registration failed.' });
  } finally {
    conn.release();
  }
});


// ─── POST /api/auth/forgot-password ──────────────────────────
// Deliver a password reset code to the verified recovery contact.
router.post('/forgot-password', async (req, res) => {
  const { work_email, identifier } = req.body;

  if (!work_email || !identifier) {
    return res.status(400).json({
      success: false,
      error: 'Please enter both your work email and secondary email/phone.'
    });
  }

  try {
    // ✅ Both work_email AND secondary/phone must belong to the same user
    const [users] = await db.query(
      `SELECT user_id, email, secondary_email, phone,
              CONCAT(first_name,' ',last_name) AS name
       FROM users
       WHERE email = ?
         AND (secondary_email = ? OR phone = ?)
         AND is_active = 1`,
      [work_email.toLowerCase(), identifier, identifier]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No account found. Make sure your work email and secondary contact match.'
      });
    }

    const user = users[0];
    const otp = await codes.issue(user.user_id, 'reset');

    // Send to secondary email
    if (user.secondary_email && user.secondary_email.toLowerCase() === identifier.toLowerCase()) {
      try {
        await transporter.sendMail({
          from: `"ProjexPM Security" <${process.env.EMAIL_USER}>`,
          to: user.secondary_email,
          subject: '🔐 Password Reset OTP — ProjexPM',
          html: `
            <div style="font-family:sans-serif;max-width:480px;margin:auto">
              <h2 style="color:#01696f">Password Reset OTP</h2>
              <p>Hi ${user.name},</p>
              <p>Your OTP code is:</p>
              <div style="font-size:42px;font-weight:800;letter-spacing:10px;color:#01696f;padding:16px 0">${otp}</div>
              <p>This code expires in <strong>10 minutes</strong>.</p>
              <p style="color:#999;font-size:12px">If you didn't request this, ignore this email.</p>
            </div>
          `
        });
        console.log('✅ OTP sent to:', user.secondary_email);
      } catch (e) {
        console.error('❌ Email failed:', e.message);
        await codes.consume(user.user_id,'reset',otp);
        return res.status(503).json({ success: false, error: 'Failed to send OTP. Please try again.' });
      }
    }

    else if (user.phone && user.phone === identifier) {
      try {
        const { SMS_GATEWAY_URL, SMS_GATEWAY_TOKEN } = process.env;
        if (!SMS_GATEWAY_URL?.startsWith('https://') || !SMS_GATEWAY_TOKEN) throw Error('SMS unavailable');
        const response = await fetch(SMS_GATEWAY_URL, {
          method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
          headers:{ Authorization:'Bearer '+SMS_GATEWAY_TOKEN, 'Content-Type':'application/json' },
          body:JSON.stringify({ to:user.phone, message:'Your password reset code is '+otp+'. It expires in 10 minutes.' })
        });
        if (!response.ok) throw Error('SMS failed');
      } catch {
        await codes.consume(user.user_id,'reset',otp);
        return res.status(503).json({success:false,error:'SMS unavailable. Try recovery by email.'});
      }
    } else {
      return res.status(400).json({success:false,error:'Invalid recovery contact.'});
    }

    res.json({
      success: true,
      message: `OTP sent to ${identifier.includes('@') ? identifier : 'your phone number'}.`
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Something went wrong. Please try again.' });
  }
});



// ─── POST /api/auth/reset-password ───────────────────────────
router.post('/reset-password', async (req, res) => {
  const { work_email, identifier, otp, new_password } = req.body;

  if (!work_email || !identifier || !otp || !new_password) {
    return res.status(400).json({ success: false, error: 'All fields are required.' });
  }
  if (new_password.length < 8) {
    return res.status(400).json({ success: false, error: 'Password must be at least 8 characters.' });
  }

  try {
    const [users] = await db.query(
      `SELECT user_id FROM users WHERE email=? AND (secondary_email=? OR phone=?) AND is_active=1`,
      [work_email, identifier, identifier]
    );

    if (users.length === 0) {
      return res.status(400).json({ success: false, error: 'Invalid or expired OTP. Please try again.' });
    }

    const user = users[0];
    if (!await codes.consume(user.user_id,'reset',otp)) {
      return res.status(400).json({success:false,error:'Invalid or expired code.'});
    }
    const password_hash = await bcrypt.hash(new_password, 12);

    await db.query(
      'UPDATE users SET password_hash=?, session_version=session_version+1 WHERE user_id=?',
      [password_hash, user.user_id]
    );

    res.json({ success: true, message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Failed to reset password.' });
  }
});


// ─── POST /api/auth/verify-2fa ────────────────────────────────
// Called after login if user has 2FA enabled — verify OTP
// ✅ Full verify-2fa route — clean version
router.post('/verify-2fa', async (req, res) => {
  const { user_id, otp } = req.body;

  if (!user_id || !otp)
    return res.status(400).json({ success: false, error: 'user_id and otp are required.' });

  try {
    const [[user]] = await db.query(
      `SELECT u.user_id, u.session_version, u.tenant_id,
              CONCAT(u.first_name,' ',u.last_name) AS name, u.email,
              r.name AS role, t.name AS org_name, t.plan
       FROM users u
       JOIN roles r ON u.role_id = r.role_id
       JOIN tenants t ON u.tenant_id = t.tenant_id
       WHERE u.user_id=? AND u.is_active=1 AND u.two_factor_enabled=1 AND t.is_active=1`,
      [user_id]
    );

    if (!user || !await codes.consume(user.user_id,'login',otp))
      return res.status(401).json({ success: false, error: 'Invalid or expired verification code.' });

    // Issue JWT — user is now fully authenticated
    const token = jwt.sign(
      { user_id: user.user_id, tenant_id: user.tenant_id, role: user.role, email: user.email, session_version:user.session_version },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    // Optional: send login alert email — wrapped in try/catch so it never crashes the route
    try {
      await transporter.sendMail({
        from: `"ProjexPM Security" <${process.env.EMAIL_USER}>`,
        to: user.email,
        subject: `New login detected — ProjexPM`,
        html: `<p>Hi ${user.name}, a new login to your account was verified successfully.</p>`
      });
    } catch (emailErr) {
      console.warn('Login alert email failed (non-fatal):', emailErr.message);
      // Do NOT re-throw — email failure should not block login
    }

    // ✅ Send response ONCE, at the very end
    return res.json({
      success: true,
      message: 'Login successful.',
      data: {
        token,
        user: {
          user_id: user.user_id,
          name: user.name,
          email: user.email,
          role: user.role,
          org_name: user.org_name,
          plan: user.plan
        }
      }
    });

  } catch (err) {
    console.error('verify-2fa error:', err);
    return res.status(500).json({ success: false, error: 'Verification failed. Please try again.' });
  }
});


// ─── POST /api/auth/login ─────────────────────────────────────────────────────
// Body: { email, password }
// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password)
    return res.status(400).json({ success: false, error: 'Email and password are required.' });

  try {
    const [[user]] = await db.query(
      `SELECT u.user_id, u.session_version, u.email, u.password_hash, u.two_factor_enabled,
              u.secondary_email, u.phone, u.is_active, u.tenant_id,
              CONCAT(u.first_name,' ',u.last_name) AS name,
              r.name AS role, t.name AS org_name, t.plan
       FROM users u
       JOIN roles r ON u.role_id = r.role_id
       JOIN tenants t ON u.tenant_id = t.tenant_id
       WHERE u.email = ?`,
      [email]
    );

    if (!user)
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });

    if (!user.is_active)
      return res.status(403).json({ success: false, error: 'Your account has been deactivated.' });

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch)
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });

    // ── 2FA CHECK ──────────────────────────────────────────────
    if (user.two_factor_enabled) {
      if (!user.secondary_email) return res.status(409).json({success:false,error:'Recovery email missing. Contact your administrator.'});
      const otp = await codes.issue(user.user_id, 'login');

      // Send OTP to secondary email
      if (user.secondary_email) {
        try {
          await transporter.sendMail({
            from: `"ProjexPM Security" <${process.env.EMAIL_USER}>`,
            to: user.secondary_email,
            subject: '🔐 Your Login Verification Code — ProjexPM',
            html: `
              <div style="font-family:sans-serif;max-width:480px;margin:auto">
                <h2 style="color:#01696f">Two-Step Verification</h2>
                <p>Hi ${user.name},</p>
                <p>Someone is trying to log in to your ProjexPM account. Enter this code to continue:</p>
                <div style="font-size:48px;font-weight:800;letter-spacing:12px;color:#01696f;
                            padding:24px;background:#f3f0ec;border-radius:12px;text-align:center;margin:24px 0">
                  ${otp}
                </div>
                <p>This code expires in <strong>10 minutes</strong>.</p>
                <p style="color:#7a7974;font-size:13px">
                  If you didn't try to log in, your password may be compromised. 
                  Change it immediately at <a href="#">projexpm.com</a>.
                </p>
              </div>
            `
          });
        } catch (emailErr) {
          console.error('2FA email send failed:', emailErr.message);
          await codes.consume(user.user_id,'login',otp);
          return res.status(503).json({success:false,error:'Verification email unavailable. Please try again later.'});
        }
      }

      // ⚠️ Return WITHOUT a JWT — user is not authenticated yet
      return res.json({
        success: true,
        requires_2fa: true,
        user_id: user.user_id,
        message: `A verification code has been sent to your secondary email.`
      });
    }
    // ── END 2FA CHECK ──────────────────────────────────────────

    // 2FA not enabled — issue JWT immediately
    const token = jwt.sign(
      { user_id: user.user_id, tenant_id: user.tenant_id, role: user.role, email: user.email, session_version:user.session_version },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      success: true,
      message: 'Login successful.',
      data: {
        token,
        user: {
          user_id: user.user_id,
          name: user.name,
          email: user.email,
          role: user.role,
          org_name: user.org_name,
          plan: user.plan
        }
      }
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, error: 'Login failed. Please try again.' });
  }
});


module.exports = router;