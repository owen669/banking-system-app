const loginForm = document.getElementById('login-form');
const loginScreen = document.getElementById('login-screen');
const dashboardScreen = document.getElementById('dashboard-screen');
const displayName = document.getElementById('display-name');
const accountNumber = document.getElementById('account-number');
const balanceAmount = document.getElementById('balance-amount');
const monthlySpending = document.getElementById('monthly-spending');
const savingsAmount = document.getElementById('savings-amount');
const transactionList = document.getElementById('transaction-list');
const transferForm = document.getElementById('transfer-form');
const billForm = document.getElementById('bill-form');
const logoutBtn = document.getElementById('logout-btn');

let currentUserId = null;

function formatCurrency(value) {
  return `$${value.toFixed(2)}`;
}

function renderDashboard(account, transactions) {
  displayName.textContent = account.name;
  accountNumber.textContent = account.accountNumber;
  balanceAmount.textContent = formatCurrency(account.balance);
  monthlySpending.textContent = formatCurrency(account.monthlySpending);
  savingsAmount.textContent = formatCurrency(account.savings);

  transactionList.innerHTML = transactions
    .map(
      (item) => `
      <div class="transaction-item">
        <div>
          <strong>${item.title}</strong>
          <p>${item.date}</p>
        </div>
        <span>${item.amount < 0 ? '-$' + Math.abs(item.amount).toFixed(2) : '$' + item.amount.toFixed(2)}</span>
      </div>`
    )
    .join('');
}

function showDashboard() {
  loginScreen.classList.remove('active');
  dashboardScreen.classList.add('active');
}

function showLogin() {
  dashboardScreen.classList.remove('active');
  loginScreen.classList.add('active');
}

async function fetchAccount() {
  const response = await fetch(`/api/account/${currentUserId}`);
  if (!response.ok) throw new Error('Unable to load account data.');
  return response.json();
}

async function fetchTransactions() {
  const response = await fetch(`/api/transactions/${currentUserId}`);
  if (!response.ok) throw new Error('Unable to load transactions.');
  return response.json();
}

async function refreshDashboard() {
  const [account, transactions] = await Promise.all([fetchAccount(), fetchTransactions()]);
  renderDashboard(account, transactions);
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      const errorResult = await response.json();
      throw new Error(errorResult.error || 'Login failed.');
    }

    const data = await response.json();
    currentUserId = data.userId;
    showDashboard();
    await refreshDashboard();
  } catch (error) {
    alert(error.message);
  }
});

transferForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const recipient = document.getElementById('transfer-recipient').value.trim();
  const amount = parseFloat(document.getElementById('transfer-amount').value);

  if (!recipient || !amount || amount <= 0) {
    alert('Provide a recipient and a valid amount.');
    return;
  }

  try {
    const response = await fetch('/api/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUserId, recipient, amount }),
    });

    if (!response.ok) {
      const errorResult = await response.json();
      throw new Error(errorResult.error || 'Transfer failed.');
    }

    await refreshDashboard();
    transferForm.reset();
    alert(`Sent ${formatCurrency(amount)} to ${recipient}.`);
  } catch (error) {
    alert(error.message);
  }
});

billForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payee = document.getElementById('bill-payee').value.trim();
  const amount = parseFloat(document.getElementById('bill-amount').value);

  if (!payee || !amount || amount <= 0) {
    alert('Provide a payee and a valid amount.');
    return;
  }

  try {
    const response = await fetch('/api/pay-bill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUserId, payee, amount }),
    });

    if (!response.ok) {
      const errorResult = await response.json();
      throw new Error(errorResult.error || 'Bill payment failed.');
    }

    await refreshDashboard();
    billForm.reset();
    alert(`Paid ${formatCurrency(amount)} to ${payee}.`);
  } catch (error) {
    alert(error.message);
  }
});

logoutBtn.addEventListener('click', () => {
  currentUserId = null;
  showLogin();
});
