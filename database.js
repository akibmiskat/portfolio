const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.resolve(__dirname, 'portfolio.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error connecting to SQLite database:', err);
  } else {
    console.log('Connected to SQLite database successfully.');
  }
});

// Run raw SQL and return a promise
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

// Get single row
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

// Get all rows
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

// Initialize tables
async function initializeDatabase() {
  db.serialize(async () => {
    // 1. Admin Table
    db.run(`CREATE TABLE IF NOT EXISTS admin (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password TEXT
    )`);

    // 2. Profile/About Settings
    db.run(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )`);

    // 3. Education Table
    db.run(`CREATE TABLE IF NOT EXISTS education (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      institution TEXT,
      degree TEXT,
      duration TEXT DEFAULT '',
      details TEXT DEFAULT ''
    )`);

    // 4. Experience Table
    db.run(`CREATE TABLE IF NOT EXISTS experience (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT,
      role TEXT,
      duration TEXT DEFAULT '',
      details TEXT DEFAULT ''
    )`);

    // 5. Skills Table
    db.run(`CREATE TABLE IF NOT EXISTS skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE,
      category TEXT DEFAULT 'General'
    )`);

    // 6. Contact Messages Table
    db.run(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT,
      phone TEXT,
      message TEXT,
      status TEXT DEFAULT 'unread',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Wait slightly to ensure tables are created before seeding
    setTimeout(async () => {
      try {
        // Seed default Admin if not exists (username: admin, password: admin123)
        const adminCheck = await get('SELECT id FROM admin WHERE username = ?', ['admin']);
        if (!adminCheck) {
          const hashedPassword = await bcrypt.hash('admin123', 10);
          await run('INSERT INTO admin (username, password) VALUES (?, ?)', ['admin', hashedPassword]);
          console.log('Default admin account seeded successfully (admin/admin123)');
        }

        // Seed settings
        const settingsCount = await get('SELECT COUNT(*) as count FROM settings');
        if (settingsCount.count === 0) {
          const defaultSettings = [
            ['name', 'Miskat Hossain Akib'],
            ['title', 'Software Engineering Student | Full Stack Developer'],
            ['about_summary', 'Software Engineering student at Daffodil International University with practical full-stack development experience.'],
            ['about_details', 'Passionate full-stack developer with strong expertise in modern web development, software engineering, and creating scalable digital solutions.'],
            ['phone', '+8801810432208'],
            ['email', 'akibmiskat@gmail.com'],
            ['linkedin', 'https://linkedin.com/in/akibmiskat'],
            ['github', 'https://github.com/akibmiskat'],
            ['resume_url', '#']
          ];
          for (const [key, value] of defaultSettings) {
            await run('INSERT INTO settings (key, value) VALUES (?, ?)', [key, value]);
          }
          console.log('Default settings seeded successfully.');
        }

        // Seed education if empty
        const eduCount = await get('SELECT COUNT(*) as count FROM education');
        if (eduCount.count === 0) {
          await run('INSERT INTO education (institution, degree, duration, details) VALUES (?, ?, ?, ?)', [
            'Daffodil International University',
            'B.Sc. in Software Engineering',
            '2022 - Present',
            'Focusing on Software Architecture, Web Engineering, Algorithms, and Database Management Systems.'
          ]);
          console.log('Default education seeded successfully.');
        }

        // Seed experience if empty
        const expCount = await get('SELECT COUNT(*) as count FROM experience');
        if (expCount.count === 0) {
          await run('INSERT INTO experience (company, role, duration, details) VALUES (?, ?, ?, ?)', [
            'Pearl Global Ltd.',
            'Intern Software Developer',
            '3 Months (2025)',
            'Assisted in full-stack web application development, debugging backend services, and optimizing database queries.'
          ]);
          console.log('Default experience seeded successfully.');
        }

        // Seed skills if empty
        const skillsCount = await get('SELECT COUNT(*) as count FROM skills');
        if (skillsCount.count === 0) {
          const defaultSkills = [
            ['HTML', 'Frontend'],
            ['CSS', 'Frontend'],
            ['JavaScript', 'Frontend'],
            ['Node.js', 'Backend'],
            ['MongoDB', 'Database'],
            ['MySQL', 'Database'],
            ['Python', 'Languages'],
            ['Java', 'Languages']
          ];
          for (const [name, cat] of defaultSkills) {
            await run('INSERT OR IGNORE INTO skills (name, category) VALUES (?, ?)', [name, cat]);
          }
          console.log('Default skills seeded successfully.');
        }
      } catch (err) {
        console.error('Error during database seeding:', err);
      }
    }, 100);
  });
}

module.exports = {
  db,
  run,
  get,
  all,
  initializeDatabase
};
