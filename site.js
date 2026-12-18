(() => {
  const {
    SUPABASE_URL: url,
    SUPABASE_ANON_KEY: key,
    CONTACT_EMAIL: contact
  } = window.BHERE || {};

  const $ = id => document.getElementById(id);

  const addressForSupport = typeof contact === 'string' ? contact.trim() : '';
  if (/^[^\s@?#%]+@[^\s@?#%]+\.[^\s@?#%]+$/.test(addressForSupport)) {
    for (const el of document.querySelectorAll('[data-contact]')) {
      const link = document.createElement('a');
      link.textContent = addressForSupport;
      link.href = 'mailto:' + addressForSupport;
      if (el.hasAttribute('data-deletion')) {
        link.href += '?subject=' + encodeURIComponent('Suppression de mon compte B-here') +
          '&body=' + encodeURIComponent('Je demande la suppression de mon compte B-here et des données associées.');
      }
      el.replaceChildren(link);
    }
    for (const el of document.querySelectorAll('[data-deletion-info]')) {
      el.hidden = false;
    }
  }

  const join = $('join');
  const form = join || $('leave');

  if (
    !form ||
    !url ||
    !key ||
    !url.startsWith('https://') ||
    key.startsWith('sb_secret_')
  ) return;

  const endpoint = new URL(
    'rest/v1/rpc/' + (join ? 'join_waitlist' : 'leave_waitlist'),
    url
  );

  let secret = '';
  let address = '';

  function say(message) {
    $('status').textContent = message;
    $('status').focus();
  }

  if (join) {
    $('copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText($('code').value);
        $('copy').textContent = 'Code copié';
      } catch {
        $('code').focus();
        $('code').select();
        $('copy').textContent = 'Copie le texte sélectionné';
      }
    };
  }

  form.onsubmit = async event => {
    event.preventDefault();

    const button = form.querySelector('button');

    if (button.disabled) return;

    const email = $('email').value.trim().toLowerCase();
    const data = { p_email: email };

    if (join) {
      if (!$('post').checked && !$('work').checked) {
        return say('Choisis au moins une activité.');
      }

      if (!$('city').value.trim()) {
        return say('Indique ta ville.');
      }

      // Réutiliser le code en cas de réponse réseau perdue.
      if (address !== email || !secret) {
        secret = Array.from(
          crypto.getRandomValues(new Uint8Array(32)),
          x => x.toString(16).padStart(2, '0')
        ).join('');

        address = email;
      }

      Object.assign(data, {
        p_city: $('city').value.trim(),
        p_post: $('post').checked,
        p_work: $('work').checked,
        p_consent: $('consent').checked,
        p_version: '2026-12-17.1',
        p_token: secret
      });
    } else {
      data.p_token = $('token').value.trim().toLowerCase();
    }

    button.disabled = true;
    $('status').textContent = 'Envoi en cours…';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          apikey: key,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      });

      if (res.status === 429) {
        return say('Trop de demandes. Réessaie plus tard.');
      }

      const result = await res.json();

      if (!res.ok && result?.code === 'PT400') {
        return say(result.message);
      }

      if (res.ok && !join && result === false) {
        return say(
          'Vérifie ton e-mail et ton code. Tu as peut-être déjà quitté la liste.'
        );
      }

      if (!res.ok || result !== true) {
        throw new Error();
      }

      form.reset();
      form.hidden = true;

      if (join) {
        $('code').value = secret;
        $('receipt').hidden = false;
      }

      say(
        join
          ? 'Demande reçue. Garde ton code de désinscription.'
          : 'Ton inscription a été supprimée.'
      );
    } catch {
      say('Envoi non confirmé. Réessaie sans quitter cette page.');
    } finally {
      clearTimeout(timer);
      button.disabled = false;
    }
  };

  document.body.classList.add('ready');
  document.querySelector('.soon').hidden = true;
  form.hidden = false;
})();
