(() => {
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const forms = document.querySelectorAll('form[data-waitlist-form]');
  for (const form of forms) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const emailInput = form.querySelector('input[name="email"]');
      const hpInput = form.querySelector('input[name="website_hp"]');
      const statusEl = form.querySelector('[data-waitlist-status]');
      const submitBtn = form.querySelector('button[type="submit"]');
      const email = emailInput ? emailInput.value.trim() : '';

      if (!email || !EMAIL_RE.test(email)) {
        if (statusEl) {
          statusEl.dataset.state = 'err';
          statusEl.textContent = 'Enter a valid email address.';
        }
        emailInput?.focus();
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      if (statusEl) {
        statusEl.dataset.state = 'pending';
        statusEl.textContent = 'Saving your email…';
      }

      try {
        const res = await fetch(form.action || 'https://waitlist.oriancy.com/api/waitlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            email,
            product: form.dataset.product || 'general',
            source: form.dataset.source || 'web',
            website_hp: hpInput ? hpInput.value : '',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        if (statusEl) {
          statusEl.dataset.state = 'ok';
          statusEl.textContent =
            data.status === 'already_subscribed'
              ? (form.dataset.alreadyMsg || 'You are already on the list — watch your inbox for updates.')
              : (form.dataset.successMsg || 'Confirmed. You are on the list — zero spam.');
        }
        if (emailInput) emailInput.value = '';
      } catch {
        if (statusEl) {
          statusEl.dataset.state = 'err';
          statusEl.textContent = 'Could not submit right now. Please retry or email support@oriancy.com.';
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
