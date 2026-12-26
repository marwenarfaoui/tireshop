document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const authMessage = document.getElementById('auth-message');
  const tabs = document.querySelectorAll('[data-auth-tab]');
  const params = new URLSearchParams(window.location.search);
  const redirectTarget = params.get('redirect') || 'account.html';

  function apiUrl(route) {
    return `api/index.php?route=${encodeURIComponent(route)}`;
  }

  function showMessage(text, type = 'info') {
    authMessage.textContent = text;
    authMessage.dataset.type = type;
  }

  function showForm(view) {
    loginForm.classList.toggle('hidden', view !== 'login');
    registerForm.classList.toggle('hidden', view !== 'register');
    tabs.forEach(tab => tab.classList.toggle('active', tab.dataset.authTab === view));
  }

  async function postJson(path, payload) {
    const response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const raw = await response.text();
    let data = {};

    if (raw.trim()) {
      try {
        data = JSON.parse(raw);
      } catch (error) {
        throw new Error(raw || 'Unexpected server response');
      }
    }

    if (!response.ok) {
      throw new Error(data.error || 'Request failed');
    }
    return data;
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => showForm(tab.dataset.authTab));
  });

  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const formData = new FormData(loginForm);
      await postJson('auth/login', {
        email: formData.get('email'),
        password: formData.get('password'),
      });
      showMessage('Login successful. Redirecting...', 'success');
      setTimeout(() => {
          window.location.href = redirectTarget;
      }, 700);
    } catch (error) {
      showMessage(error.message, 'error');
    }
  });

  registerForm.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const formData = new FormData(registerForm);
      await postJson('auth/register', {
        name: formData.get('name'),
        email: formData.get('email'),
        address: formData.get('address'),
        password: formData.get('password'),
      });
      showMessage('Account created. Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = redirectTarget;
      }, 700);
    } catch (error) {
      showMessage(error.message, 'error');
    }
  });

  showForm(params.get('mode') === 'register' ? 'register' : 'login');
});
