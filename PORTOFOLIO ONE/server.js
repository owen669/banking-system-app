const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const { v4: uuidv4 } = require('uuid');

const app = express();
const dbPath = path.join(__dirname, 'bank.db');
const db = new sqlite3.Database(dbPath);

app.use(express.json());
app.use(express.static(path.join(__dirname)));

function initializeDatabase() {
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE,
        password TEXT,
        name TEXT,
        account_number TEXT,
        balance REAL,
        monthly_spending REAL,
        savings REAL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        title TEXT,
        date TEXT,
        amount REAL,
        type TEXT,
        FOREIGN KEY(user_id) REFERENCES users(id)
      )
    `);

    db.get('SELECT COUNT(*) AS count FROM users', (err, row) => {
      if (err) {
        console.error(err);
        return;
      }

      if (row.count === 0) {
        const userId = uuidv4();
        db.run(
          `INSERT INTO users (id, username, password, name, account_number, balance, monthly_spending, savings) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [userId, 'demo', '1234', 'Demo User', '1234 5678 9012 3421', 3245.5, 412.67, 720.0],
          (insertErr) => {
            if (insertErr) {
              console.error(insertErr);
              return;
            }

            const transactions = [
              { title: 'Direct deposit', date: '2026-06-16', amount: 1200.0, type: 'credit' },
              { title: 'Grocery checkout', date: '2026-06-15', amount: -68.75, type: 'debit' },
              { title: 'Mobile bill', date: '2026-06-13', amount: -45.0, type: 'debit' },
            ];

            const stmt = db.prepare('INSERT INTO transactions (id, user_id, title, date, amount, type) VALUES (?, ?, ?, ?, ?, ?)');
            transactions.forEach((tx) => {
              stmt.run(uuidv4(), userId, tx.title, tx.date, tx.amount, tx.type);
            });
            stmt.finalize();
          }
        );
      }
    });
  });
}

initializeDatabase();

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  // Basic input validation: lengths and types
  if (typeof username !== 'string' || typeof password !== 'string' || username.length > 100 || password.length > 100) {
    return res.status(400).json({ error: 'Invalid input.' });
  }

  db.get('SELECT * FROM users WHERE username = ? AND password = ?', [username, password], (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Database error.' });
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const response = {
      userId: user.id,
      name: user.name,
      accountNumber: user.account_number,
      balance: user.balance,
      monthlySpending: user.monthly_spending,
      savings: user.savings,
    };

    res.json(response);
  });
});

app.get('/api/account/:userId', (req, res) => {
  const { userId } = req.params;
  db.get('SELECT * FROM users WHERE id = ?', [userId], (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Database error.' });
    }

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json({
      name: user.name,
      accountNumber: user.account_number,
      balance: user.balance,
      monthlySpending: user.monthly_spending,
      savings: user.savings,
    });
  });
});

app.get('/api/transactions/:userId', (req, res) => {
  const { userId } = req.params;
  db.all('SELECT title, date, amount FROM transactions WHERE user_id = ? ORDER BY rowid DESC LIMIT 20', [userId], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error.' });
    }

    res.json(rows);
  });
});

app.post('/api/transfer', (req, res) => {
  const { userId, recipient } = req.body;
  let { amount } = req.body;
  amount = Number(amount);
  if (!userId || !recipient || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Invalid transfer data.' });
  }

  db.get('SELECT * FROM users WHERE id = ?', [userId], (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Database error.' });
    }

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (amount > user.balance) {
      return res.status(400).json({ error: 'Insufficient funds.' });
    }

    const updatedBalance = user.balance - amount;
    const updatedSpending = user.monthly_spending + amount;

    db.run(
      'UPDATE users SET balance = ?, monthly_spending = ? WHERE id = ?',
      [updatedBalance, updatedSpending, userId],
      (updateErr) => {
        if (updateErr) {
          return res.status(500).json({ error: 'Unable to update balance.' });
        }

        const transactionId = uuidv4();
        const date = new Date().toISOString().split('T')[0];

        db.run(
          'INSERT INTO transactions (id, user_id, title, date, amount, type) VALUES (?, ?, ?, ?, ?, ?)',
          [transactionId, userId, `Transfer to ${recipient}`, date, -amount, 'debit'],
          (txErr) => {
            if (txErr) {
              return res.status(500).json({ error: 'Unable to create transaction.' });
            }
            res.json({ balance: updatedBalance, monthlySpending: updatedSpending });
          }
        );
      }
    );
  });
});

app.post('/api/pay-bill', (req, res) => {
  const { userId, payee } = req.body;
  let { amount } = req.body;
  amount = Number(amount);
  if (!userId || !payee || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Invalid bill payment data.' });
  }

  db.get('SELECT * FROM users WHERE id = ?', [userId], (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Database error.' });
    }

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (amount > user.balance) {
      return res.status(400).json({ error: 'Insufficient funds.' });
    }

    const updatedBalance = user.balance - amount;
    const updatedSpending = user.monthly_spending + amount;

    db.run(
      'UPDATE users SET balance = ?, monthly_spending = ? WHERE id = ?',
      [updatedBalance, updatedSpending, userId],
      (updateErr) => {
        if (updateErr) {
          return res.status(500).json({ error: 'Unable to update balance.' });
        }

        const transactionId = uuidv4();
        const date = new Date().toISOString().split('T')[0];

        db.run(
          'INSERT INTO transactions (id, user_id, title, date, amount, type) VALUES (?, ?, ?, ?, ?, ?)',
          [transactionId, userId, `Paid ${payee}`, date, -amount, 'debit'],
          (txErr) => {
            if (txErr) {
              return res.status(500).json({ error: 'Unable to create transaction.' });
            }
            res.json({ balance: updatedBalance, monthlySpending: updatedSpending });
          }
        );
      }
    );
  });
});

app.listen(3000, () => {
  console.log('Online Banking server running on http://localhost:3000');
});
