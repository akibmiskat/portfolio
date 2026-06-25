const express = require('express');
const session = require('express-session');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Database
db.initializeDatabase();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session Setup
app.use(session({
  secret: 'miskat_akib_portfolio_secret_key_2026',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 2 * 60 * 60 * 1000 } // 2 hours
}));

// Serve static assets from public folder
app.use(express.static(path.join(__dirname, 'public')));

// Authentication check middleware
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized access. Please log in as admin.' });
  }
}

// --- PUBLIC API ENDPOINTS ---

// Get all portfolio contents
app.get('/api/portfolio', async (req, res) => {
  try {
    const settingsRows = await db.all('SELECT key, value FROM settings');
    const settings = {};
    settingsRows.forEach(row => {
      settings[row.key] = row.value;
    });

    const education = await db.all('SELECT * FROM education ORDER BY id DESC');
    const experience = await db.all('SELECT * FROM experience ORDER BY id DESC');
    const skills = await db.all('SELECT * FROM skills ORDER BY id ASC');

    res.json({
      settings,
      education,
      experience,
      skills
    });
  } catch (err) {
    console.error('Error fetching portfolio data:', err);
    res.status(500).json({ error: 'Database query failed.' });
  }
});

// Submit contact form message
app.post('/api/contact', async (req, res) => {
  const { name, email, phone, message } = req.body;
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required.' });
  }

  try {
    await db.run(
      'INSERT INTO messages (name, email, phone, message, status) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone || '', message, 'unread']
    );
    res.json({ success: 'Message received! We will get back to you soon.' });
  } catch (err) {
    console.error('Error inserting message:', err);
    res.status(500).json({ error: 'Failed to save message. Please try again.' });
  }
});

// --- ADMIN AUTH ROUTES ---

// Login
app.post('/api/admin/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  try {
    const admin = await db.get('SELECT * FROM admin WHERE username = ?', [username]);
    if (!admin) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const bcrypt = require('bcryptjs');
    const match = await bcrypt.compare(password, admin.password);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    req.session.isAdmin = true;
    req.session.username = username;
    res.json({ success: 'Successfully logged in!', user: username });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server authentication error.' });
  }
});

// Logout
app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      return res.status(500).json({ error: 'Could not log out.' });
    }
    res.clearCookie('connect.sid');
    res.json({ success: 'Logged out successfully.' });
  });
});

// Authentication Status Check
app.get('/api/admin/check', (req, res) => {
  if (req.session && req.session.isAdmin) {
    res.json({ loggedIn: true, user: req.session.username });
  } else {
    res.json({ loggedIn: false });
  }
});

// --- ADMIN SECURED API ENDPOINTS ---

// Get analytics stats for admin dashboard
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  try {
    const messagesCount = await db.get('SELECT COUNT(*) as total, SUM(case when status="unread" then 1 else 0 end) as unread FROM messages');
    const skillsCount = await db.get('SELECT COUNT(*) as total FROM skills');
    const expCount = await db.get('SELECT COUNT(*) as total FROM experience');
    const eduCount = await db.get('SELECT COUNT(*) as total FROM education');

    res.json({
      messages: {
        total: messagesCount.total || 0,
        unread: messagesCount.unread || 0
      },
      skills: skillsCount.total || 0,
      experience: expCount.total || 0,
      education: eduCount.total || 0
    });
  } catch (err) {
    console.error('Error fetching dashboard stats:', err);
    res.status(500).json({ error: 'Failed to fetch analytics statistics.' });
  }
});

// Update portfolio settings
app.post('/api/admin/settings', requireAdmin, async (req, res) => {
  const settingsData = req.body; // e.g. { name: '...', title: '...' }
  try {
    for (const [key, value] of Object.entries(settingsData)) {
      await db.run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?',
        [key, value, value]
      );
    }
    res.json({ success: 'Settings updated successfully!' });
  } catch (err) {
    console.error('Settings update error:', err);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

// Manage Education (CRUD)
app.post('/api/admin/education', requireAdmin, async (req, res) => {
  const { institution, degree, duration, details } = req.body;
  if (!institution || !degree) {
    return res.status(400).json({ error: 'Institution and degree are required.' });
  }
  try {
    const result = await db.run(
      'INSERT INTO education (institution, degree, duration, details) VALUES (?, ?, ?, ?)',
      [institution, degree, duration || '', details || '']
    );
    res.json({ success: 'Education entry created!', id: result.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add education entry.' });
  }
});

app.put('/api/admin/education/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { institution, degree, duration, details } = req.body;
  if (!institution || !degree) {
    return res.status(400).json({ error: 'Institution and degree are required.' });
  }
  try {
    await db.run(
      'UPDATE education SET institution = ?, degree = ?, duration = ?, details = ? WHERE id = ?',
      [institution, degree, duration || '', details || '', id]
    );
    res.json({ success: 'Education entry updated!' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update education entry.' });
  }
});

app.delete('/api/admin/education/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await db.run('DELETE FROM education WHERE id = ?', [id]);
    res.json({ success: 'Education entry deleted!' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete education entry.' });
  }
});

// Manage Experience (CRUD)
app.post('/api/admin/experience', requireAdmin, async (req, res) => {
  const { company, role, duration, details } = req.body;
  if (!company || !role) {
    return res.status(400).json({ error: 'Company and role are required.' });
  }
  try {
    const result = await db.run(
      'INSERT INTO experience (company, role, duration, details) VALUES (?, ?, ?, ?)',
      [company, role, duration || '', details || '']
    );
    res.json({ success: 'Experience entry created!', id: result.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add experience entry.' });
  }
});

app.put('/api/admin/experience/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { company, role, duration, details } = req.body;
  if (!company || !role) {
    return res.status(400).json({ error: 'Company and role are required.' });
  }
  try {
    await db.run(
      'UPDATE experience SET company = ?, role = ?, duration = ?, details = ? WHERE id = ?',
      [company, role, duration || '', details || '', id]
    );
    res.json({ success: 'Experience entry updated!' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update experience entry.' });
  }
});

app.delete('/api/admin/experience/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await db.run('DELETE FROM experience WHERE id = ?', [id]);
    res.json({ success: 'Experience entry deleted!' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete experience entry.' });
  }
});

// Manage Skills (CRUD)
app.post('/api/admin/skills', requireAdmin, async (req, res) => {
  const { name, category } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Skill name is required.' });
  }
  try {
    const result = await db.run(
      'INSERT INTO skills (name, category) VALUES (?, ?)',
      [name, category || 'General']
    );
    res.json({ success: 'Skill added!', id: result.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add skill (might already exist).' });
  }
});

app.delete('/api/admin/skills/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await db.run('DELETE FROM skills WHERE id = ?', [id]);
    res.json({ success: 'Skill deleted!' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete skill.' });
  }
});

// View Contact Messages
app.get('/api/admin/messages', requireAdmin, async (req, res) => {
  try {
    const messages = await db.all('SELECT * FROM messages ORDER BY id DESC');
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch messages.' });
  }
});

// Mark message as read
app.put('/api/admin/messages/:id/read', requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await db.run('UPDATE messages SET status = "read" WHERE id = ?', [id]);
    res.json({ success: 'Message marked as read.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update message status.' });
  }
});

// Delete message
app.delete('/api/admin/messages/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await db.run('DELETE FROM messages WHERE id = ?', [id]);
    res.json({ success: 'Message deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete message.' });
  }
});

// Admin Password Update
app.post('/api/admin/password', requireAdmin, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }
  try {
    const admin = await db.get('SELECT * FROM admin WHERE username = ?', [req.session.username]);
    const bcrypt = require('bcryptjs');
    const match = await bcrypt.compare(currentPassword, admin.password);
    if (!match) {
      return res.status(401).json({ error: 'Incorrect current password.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.run('UPDATE admin SET password = ? WHERE id = ?', [hashedPassword, admin.id]);
    res.json({ success: 'Password changed successfully!' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password.' });
  }
});

// Serve Admin UI directly
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Fallback to portfolio main index.html for undefined HTML requests
app.get('*', (req, res, next) => {
  if (req.accepts('html')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  } else {
    next();
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
