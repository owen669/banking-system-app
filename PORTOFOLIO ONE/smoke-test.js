import fetch from 'node-fetch';
import assert from 'assert';

const base = 'http://localhost:3000';

async function run() {
  console.log('Starting smoke tests...');

  // 1) Login
  const loginRes = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'demo', password: '1234' }),
  });

  assert.strictEqual(loginRes.status, 200, 'Login failed');
  const loginData = await loginRes.json();
  assert.ok(loginData.userId, 'No userId returned from login');
  console.log('Login OK, userId:', loginData.userId);

  const userId = loginData.userId;

  // 2) Fetch account
  const acctRes = await fetch(`${base}/api/account/${userId}`);
  assert.strictEqual(acctRes.status, 200, 'Account fetch failed');
  const acct = await acctRes.json();
  assert.ok(typeof acct.balance === 'number', 'Account balance missing');
  console.log('Account fetch OK, balance:', acct.balance);

  // 3) Fetch transactions
  const txRes = await fetch(`${base}/api/transactions/${userId}`);
  assert.strictEqual(txRes.status, 200, 'Transactions fetch failed');
  const txs = await txRes.json();
  console.log('Transactions fetch OK, count:', txs.length);

  // 4) Do a transfer of $1.00 (if funds sufficient)
  const transferRes = await fetch(`${base}/api/transfer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, recipient: 'Smoke Tester', amount: 1.0 }),
  });

  assert.ok([200,400].includes(transferRes.status), 'Unexpected transfer response');
  const transferData = await transferRes.json();
  if (transferRes.status === 200) {
    console.log('Transfer OK, new balance:', transferData.balance);
  } else {
    console.log('Transfer rejected (possible insufficient funds):', transferData.error);
  }

  // 5) Pay a bill of $1.00
  const billRes = await fetch(`${base}/api/pay-bill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, payee: 'Smoke Utility', amount: 1.0 }),
  });

  assert.ok([200,400].includes(billRes.status), 'Unexpected bill payment response');
  const billData = await billRes.json();
  if (billRes.status === 200) {
    console.log('Bill payment OK, new balance:', billData.balance);
  } else {
    console.log('Bill payment rejected (possible insufficient funds):', billData.error);
  }

  console.log('Smoke tests completed.');
}

run().catch((err) => {
  console.error('Smoke tests failed:', err);
  process.exit(1);
});
