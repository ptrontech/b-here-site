(() => {
  const {
    SUPABASE_URL: url,
    SUPABASE_ANON_KEY: key,
    CONTACT_EMAIL: contact
  } = window.BHERE || {};

  const $ = id => document.getElementById(id);

  const english = document.documentElement.lang.startsWith('en');
  const text = (fr, en) => english ? en : fr;
  const join = $('join');

  if (join) {
    // Seule la page racine choisit automatiquement une langue. Un lien direct
    // vers en/, une page légale ou un retrait ne renvoie jamais à l’accueil.
    const pref = 'bhere.site.language.v1';
    const current = english ? 'en' : 'fr';
    const here = new URL(location.href);
    const lang = here.searchParams.get('lang');
    const chosen = lang === 'fr' || lang === 'en';
    const browser = navigator.languages?.[0] || navigator.language || 'fr';
    let saved;
    try { saved = localStorage.getItem(pref); } catch { /* Stockage désactivé. */ }
    const automatic = saved === 'fr' || saved === 'en' ? saved : (/^fr/i.test(browser) ? 'fr' : 'en');
    const target = chosen ? lang : (english ? 'en' : automatic);

    if (target !== current) {
      // Routes fixes, sans recopier de paramètre arbitraire. replace évite
      // d’insérer la page de départ dans l’historique de navigation.
      const path = target === 'en' ? 'en/' : '../';
      location.replace(path + (chosen ? '?lang=' + target : '') + here.hash);
      return;
    }
    if (chosen) {
      try {
        localStorage.setItem(pref, current);
        here.searchParams.delete('lang');
        history.replaceState(history.state, '', here);
      } catch {
        // Si le stockage est bloqué, conserver ?lang=fr même au rechargement.
      }
    }

    // Le lien de la langue courante sert aussi à la mémoriser. Ne jamais
    // recharger un formulaire en cours ou perdre un code déjà affiché.
    const active = document.querySelector('.languages [aria-current]');
    active?.addEventListener('click', event => {
      event.preventDefault();
      try { localStorage.setItem(pref, current); } catch { /* Choix de la page actuelle. */ }
    });

    if (english && document.documentElement.dataset.legalEn === '1') {
      for (const link of document.querySelectorAll('a[data-legal]')) {
        link.href = link.dataset.legal;
        link.hreflang = 'en';
        link.querySelector('span').hidden = true;
      }
    }
  }

  const addressForSupport = typeof contact === 'string' ? contact.trim() : '';
  if (/^[^\s@?#%]+@[^\s@?#%]+\.[^\s@?#%]+$/.test(addressForSupport)) {
    for (const el of document.querySelectorAll('[data-contact]')) {
      const link = document.createElement('a');
      link.textContent = addressForSupport;
      link.href = 'mailto:' + addressForSupport;
      if (el.hasAttribute('data-deletion')) {
        link.href += '?subject=' + encodeURIComponent(text('Suppression de mon compte B-here', 'Delete my B-here account')) +
          '&body=' + encodeURIComponent(text('Je demande la suppression de mon compte B-here et des données associées.', 'Please delete my B-here account and associated data.'));
      }
      el.replaceChildren(link);
    }
    for (const el of document.querySelectorAll('[data-deletion-info]')) {
      el.hidden = false;
    }
  }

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
    // Le premier code reste le seul valable pendant 180 jours. Ne jamais le faire
    // transiter via l’URL, le stockage web ou une nouvelle demande dans l’autre langue.
    let copied = false;
    const other = document.querySelector('.languages a:not([aria-current])');
    other?.addEventListener('click', event => {
      if (form.querySelector('button').disabled) {
        event.preventDefault();
        say(text('Attends la réponse avant de changer de langue.', 'Wait for a response before switching languages.'));
      } else if (!$('receipt').hidden && !copied && !window.confirm(text(
        'Ton code ne sera plus visible sur la page suivante. L’as-tu enregistré ?',
        'Your removal code won’t appear on the next page. Have you saved it?'
      ))) {
        event.preventDefault();
        $('code').focus();
      }
    });
    $('copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText($('code').value);
        copied = true;
        $('copy').textContent = text('Code copié', 'Code copied');
      } catch {
        $('code').focus();
        $('code').select();
        $('copy').textContent = text('Copie le texte sélectionné', 'Copy the selected text');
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
        return say(text('Choisis au moins une activité.', 'Choose at least one activity.'));
      }

      if (!$('city').value.trim()) {
        return say(text('Indique ta ville.', 'Enter your city.'));
      }

      if (!$('consent').checked) {
        return say(text('Relis le consentement et confirme ton choix.', 'Review and confirm your consent.'));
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
    $('status').textContent = text('Envoi en cours…', 'Sending…');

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
        return say(text('Trop de demandes. Réessaie plus tard.', 'Too many requests. Try again later.'));
      }

      const result = await res.json();

      if (!res.ok && result?.code === 'PT400') {
        // Messages exacts de 0014. Une réponse inattendue ne doit pas
        // afficher un message technique ou un texte français dans la page EN.
        const errors = new Map([
          ['Vérifie ton adresse e-mail.', 'Check your email address.'],
          ['Vérifie ta ville.', 'Check your city.'],
          ['Choisis au moins une activité.', 'Choose at least one activity.'],
          ['Relis le consentement et confirme ton choix.', 'Review and confirm your consent.'],
          ['Code invalide. Recharge la page.', 'Invalid code. Reload this page.'],
          ['Vérifie ton e-mail et ton code.', 'Check your email and removal code.']
        ]);
        if (errors.has(result.message)) return say(text(result.message, errors.get(result.message)));
        return say(text('Vérifie les champs et réessaie.', 'Check the form and try again.'));
      }

      if (res.ok && !join && result === false) {
        return say(
          text('Vérifie ton e-mail et ton code. Tu as peut-être déjà quitté la liste.', 'Check your email and removal code. You may have already left the waitlist.')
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
          ? text('Demande reçue. Garde ton code de désinscription.', 'Request received. Save your removal code.')
          : text('Ton inscription a été supprimée.', 'You’ve been removed from the waitlist.')
      );
    } catch {
      say(text('Envoi non confirmé. Réessaie sans quitter cette page.', 'We couldn’t confirm your request. Try again without leaving this page.'));
    } finally {
      clearTimeout(timer);
      button.disabled = false;
    }
  };

  document.body.classList.add('ready');
  document.querySelector('.soon').hidden = true;
  form.hidden = false;
})();
