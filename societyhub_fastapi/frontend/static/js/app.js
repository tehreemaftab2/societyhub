let token = null;

function toggleTheme() {
  const html = document.documentElement;
  const next = html.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-bs-theme', next);
  localStorage.setItem('sh_theme', next);
}

const savedTheme = localStorage.getItem('sh_theme');
if (savedTheme) document.documentElement.setAttribute('data-bs-theme', savedTheme);

document.getElementById('themeToggle')?.addEventListener('click', toggleTheme);
document.getElementById('themeToggleDash')?.addEventListener('click', toggleTheme);

document.getElementById('contactForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await fetch('/api/public/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.fromEntries(fd.entries())),
  });
  const data = await res.json();
  document.getElementById('contactAlert').textContent = data.message || data.detail;
});

document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    document.getElementById('loginError').textContent = data.detail || 'Sign in failed';
    return;
  }
  token = data.token;
  document.getElementById('loginView').classList.add('d-none');
  document.getElementById('dashView').classList.remove('d-none');
  document.getElementById('userBadge').textContent = `${data.user.full_name} (${data.user.role})`;
  loadDashboardData();
});

document.getElementById('logoutBtn')?.addEventListener('click', async () => {
  if (token) {
    await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  }
  token = null;
  document.getElementById('dashView').classList.add('d-none');
  document.getElementById('loginView').classList.remove('d-none');
});

async function loadDashboardData() {
  const headers = { Authorization: `Bearer ${token}` };
  const [invRes, notRes] = await Promise.all([
    fetch('/api/invoices', { headers }),
    fetch('/api/notifications', { headers }),
  ]);
  const invoices = invRes.ok ? await invRes.json() : [];
  const notifications = notRes.ok ? await notRes.json() : [];
  document.getElementById('moduleContent').innerHTML = `
    <h6 class="fw-semibold mb-3">Live Invoices (${invoices.length}) &amp; Notifications (${notifications.length})</h6>
    <p class="text-secondary small mb-0">Authenticated via FastAPI JWT Bearer token and isolated by society.</p>
  `;
  const ctx = document.getElementById('mainChart');
  if (ctx && window.Chart) {
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels: invoices.map((i) => i.invoice_number),
        datasets: [{ label: 'Invoice Total ($)', data: invoices.map((i) => Number(i.total_amount)), backgroundColor: '#E8490F' }],
      },
    });
  }
}
