(() => {
  const el = {
    input: document.getElementById('inputClaimOrUrl'),
    btnCheck: document.getElementById('btnCheck'),
    results: document.getElementById('results'),
    verdictBadge: document.getElementById('verdictBadge'),
    resultSummary: document.getElementById('resultSummary'),
    issuesList: document.getElementById('issuesList'),
    domainCard: document.getElementById('domainCard'),
    savedChecks: document.getElementById('savedChecks'),
    btnSaveCheck: document.getElementById('btnSaveCheck'),
    btnCopyCheck: document.getElementById('btnCopyCheck'),
    submitForm: document.getElementById('submitForm'),
    submitToast: document.getElementById('submitToast'),
    year: document.getElementById('year'),
    examples: document.getElementById('examples'),
    cardsContainer: document.getElementById('cardsContainer'),
    noResults: document.getElementById('noResults'),
    verdictSelect: document.getElementById('verdictSelect'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    detailsModal: document.getElementById('detailsModal'),
    modalTitle: document.getElementById('modalTitle'),
    modalVerdict: document.getElementById('modalVerdict'),
    modalSummary: document.getElementById('modalSummary'),
    modalEvidence: document.getElementById('modalEvidence'),
    modalSource: document.getElementById('modalSource')
  };

  // Utilities
  const clamp = (num, min, max) => Math.min(Math.max(num, min), max);
  const tryParseUrl = (text) => {
    try { return new URL(text); } catch { return null; }
  };

  const knownBrands = ['bbc', 'cnn', 'reuters', 'nytimes', 'aljazeera', 'guardian', 'facebook', 'twitter', 'instagram', 'tiktok', 'whatsapp'];
  const suspiciousTlds = ['.info', '.top', '.xyz', '.click', '.country', '.live', '.lo', '.ru'];
  const clickbaitWords = ['shocking', 'unbelievable', 'you won\'t believe', 'miracle', 'guaranteed', 'banned', 'secret', 'exposed'];
  const parodyWords = ['satire', 'parody', 'humor', 'just for laughs'];

  function assessDomain(u) {
    if (!u) return { isUrl: false, domain: null, tld: null, scoreDelta: 0, notes: [] };
    const host = u.hostname.toLowerCase();
    let delta = 0; const notes = [];

    // TLD heuristic
    const tld = '.' + (host.split('.').pop() || '');
    if (suspiciousTlds.includes(tld)) { delta -= 12; notes.push(`Suspicious TLD ${tld}`); }

    // Brand impersonation heuristic
    const brandHit = knownBrands.find(b => host.includes(b) && !host.endsWith(`${b}.com`) && !host.endsWith(`${b}.co.uk`));
    if (brandHit) { delta -= 18; notes.push(`Contains brand-like term: ${brandHit}`); }

    // Numeric / hyphen heavy domains
    const digits = (host.match(/[0-9]/g) || []).length;
    const hyphens = (host.match(/-/g) || []).length;
    if (digits + hyphens >= 5) { delta -= 10; notes.push('Unusual domain pattern (digits/hyphens)'); }

    // Long path (possible tracker/spam)
    if (u.pathname.length + u.search.length > 120) { delta -= 6; notes.push('Very long URL path/query'); }

    return { isUrl: true, domain: host, tld, scoreDelta: delta, notes };
  }

  function analyzeInput(text) {
    const cleaned = (text || '').trim();
    if (!cleaned) {
      return {
        verdict: 'Unverified',
        confidence: 0,
        summary: 'No input provided. Paste a claim or URL to assess.',
        issues: [ { title: 'Missing input', detail: 'Provide a headline, claim text, or a URL.' } ],
        domainInfo: assessDomain(null),
        categories: []
      };
    }

    const url = tryParseUrl(cleaned);
    const domainInfo = assessDomain(url);
    let score = 62 + domainInfo.scoreDelta; // start neutral
    const issues = [];
    const categories = new Set();

    // Clickbait / sensational terms
    const lowered = cleaned.toLowerCase();
    clickbaitWords.forEach(w => { if (lowered.includes(w)) { score -= 10; issues.push({ title: 'Clickbait language detected', detail: `Contains term: "${w}"` }); categories.add('Fake Info'); } });

    // Parody cues
    parodyWords.forEach(w => { if (lowered.includes(w)) { score -= 5; issues.push({ title: 'Parody/satire cues present', detail: `Term found: "${w}"` }); categories.add('Parody Content'); } });

    // Old-year heuristic for wrong context (e.g., resurfaced old media)
    const yearMatch = lowered.match(/\b(200\d|201[0-9]|2020|2021)\b/);
    if (yearMatch) { score -= 6; issues.push({ title: 'Potential wrong context', detail: `Reference to older year: ${yearMatch[0]}` }); categories.add('Wrong Context'); }

    // Imposter site heuristic (brand in domain but odd suffix/prefix)
    if (domainInfo.isUrl) {
      const brand = knownBrands.find(b => domainInfo.domain.includes(b));
      if (brand && !domainInfo.domain.endsWith(`${brand}.com`)) {
        score -= 14; issues.push({ title: 'Possible imposter domain', detail: `Domain references ${brand} but isn\'t official.` }); categories.add('Imposter Site');
      }
    }

    // Path keywords implying manipulated content
    if (lowered.includes('deepfake') || lowered.includes('ai-generated') || lowered.includes('edited')) {
      score -= 8; issues.push({ title: 'Manipulated media indicator', detail: 'Contains terms like deepfake/AI-generated/edited.' }); categories.add('Manipulated Content');
    }

    // Generic fake site keywords
    if (lowered.includes('breaking-true-now') || lowered.includes('exclusive-real')) {
      score -= 8; issues.push({ title: 'Suspicious site phrasing', detail: 'Unusual path words often found on fake sites.' }); categories.add('Fake News Site');
    }

    // Summary and verdict mapping
    score = clamp(score, 0, 100);
    let verdict = 'Unverified';
    if (score >= 76) verdict = 'True';
    else if (score >= 60) verdict = 'Unverified';
    else if (score >= 45) verdict = 'Misleading';
    else verdict = 'False';

    const summary = url
      ? `Quick assessment of ${url.hostname} suggests a ${verdict.toLowerCase()} outcome.`
      : `Quick assessment of the claim suggests a ${verdict.toLowerCase()} outcome.`;

    return { verdict, confidence: score, summary, issues, domainInfo, categories: Array.from(categories) };
  }

  function setVerdictBadge(verdict) {
    const cls = el.verdictBadge.classList;
    cls.remove('text-bg-success', 'text-bg-danger', 'text-bg-warning', 'text-bg-secondary', 'text-bg-info');
    switch (verdict) {
      case 'True': cls.add('text-bg-success'); break;
      case 'False': cls.add('text-bg-danger'); break;
      case 'Misleading': cls.add('text-bg-warning'); break;
      case 'Unverified': cls.add('text-bg-secondary'); break;
      case 'Satire': cls.add('text-bg-info'); break;
      default: cls.add('text-bg-secondary');
    }
    el.verdictBadge.textContent = verdict;
  }

  function renderResult(result, inputText) {
    setVerdictBadge(result.verdict);
    el.resultSummary.textContent = `${result.summary} Confidence: ${result.confidence}%`;

    // Issues
    el.issuesList.innerHTML = '';
    if (result.issues.length === 0) {
      const li = document.createElement('li');
      li.className = 'list-group-item';
      li.textContent = 'No notable red flags detected by the demo checks.';
      el.issuesList.appendChild(li);
    } else {
      result.issues.forEach(i => {
        const li = document.createElement('li');
        li.className = 'list-group-item';
        li.innerHTML = `<strong>${i.title}:</strong> <span class="text-secondary">${i.detail}</span>`;
        el.issuesList.appendChild(li);
      });
    }

    // Domain card
    el.domainCard.innerHTML = '';
    if (result.domainInfo.isUrl) {
      const d = result.domainInfo;
      const notes = d.notes.length ? `<ul class="mb-0 small text-secondary">${d.notes.map(n => `<li>${n}</li>`).join('')}</ul>` : '<span class="small text-secondary">No specific domain warnings.</span>';
      el.domainCard.innerHTML = `
        <div class="mb-1"><strong>Domain:</strong> ${d.domain}</div>
        <div class="mb-1"><strong>TLD:</strong> ${d.tld}</div>
        <div class="mb-1"><strong>Domain signals:</strong> ${d.scoreDelta}</div>
        ${notes}
      `;
    } else {
      el.domainCard.innerHTML = '<span class="small text-secondary">Non-URL claim. Domain checks not applicable.</span>';
    }

    // Reveal results
    el.results.hidden = false;

    // Save/Copy interactions
    const payload = { input: inputText, result };
    el.btnSaveCheck.onclick = () => {
      const saved = JSON.parse(localStorage.getItem('fc_saved') || '[]');
      saved.unshift({ time: Date.now(), ...payload });
      localStorage.setItem('fc_saved', JSON.stringify(saved.slice(0, 10)));
      renderSavedChecks();
    };
    el.btnCopyCheck.onclick = async () => {
      const text = `FACTCHECK.COM demo\nInput: ${inputText}\nVerdict: ${result.verdict}\nConfidence: ${result.confidence}%\nSummary: ${result.summary}`;
      try { await navigator.clipboard.writeText(text); el.btnCopyCheck.textContent = 'Copied!'; setTimeout(() => el.btnCopyCheck.textContent = 'Copy', 1200); } catch {}
    };
  }

  function renderSavedChecks() {
    const saved = JSON.parse(localStorage.getItem('fc_saved') || '[]');
    el.savedChecks.innerHTML = '';
    if (saved.length === 0) {
      el.savedChecks.innerHTML = '<div class="col-12"><div class="text-secondary small">No saved checks yet.</div></div>';
      return;
    }
    saved.forEach(({ input, result, time }) => {
      const col = document.createElement('div'); col.className = 'col-md-6 col-lg-4';
      const date = new Date(time);
      col.innerHTML = `
        <div class="card check-card h-100">
          <div class="card-body">
            <span class="verdict-pin badge text-bg-secondary">${result.verdict}</span>
            <h6 class="card-title">${input.length > 80 ? input.slice(0, 80) + '…' : input}</h6>
            <p class="card-text small text-secondary">${result.summary}</p>
            <div class="d-flex justify-content-between align-items-center">
              <small class="text-muted">${date.toLocaleString()}</small>
              <button class="btn btn-sm btn-outline-primary">Re-check</button>
            </div>
          </div>
        </div>`;
      const btn = col.querySelector('button');
      btn.onclick = () => renderResult(analyzeInput(input), input);
      el.savedChecks.appendChild(col);
    });
  }

  // Demo dataset
  const demoChecks = [
    {
      title: 'Government relief portal announces new grants',
      verdict: 'Unverified',
      summary: 'Domain appears unofficial. No corroboration on official pages.',
      source: 'https://gov-relief-grants.top/apply',
      category: 'Government regulation/programme',
      evidence: ['No press release on official sites', 'Suspicious TLD and URL pattern']
    },
    {
      title: 'Miracle device cures chronic pain in 7 days',
      verdict: 'False',
      summary: 'Clickbait phrasing and no peer-reviewed evidence.',
      source: 'https://health-news.example/ads/miracle-device',
      category: 'Advert (product/service)',
      evidence: ['No clinical trial citations', 'Language suggests deceptive marketing']
    },
    {
      title: 'Video shows event from 2016 presented as current',
      verdict: 'Misleading',
      summary: 'Authentic footage used out of context.',
      source: 'https://video-platform.example/watch?v=abc',
      category: 'Public news/story',
      evidence: ['Timestamp mismatch', 'Old event reposted as current']
    },
    {
      title: 'Satire site publishes parody of a politician',
      verdict: 'Satire',
      summary: 'Clearly labeled parody content.',
      source: 'https://the-parody-times.com/politics/just-for-laughs',
      category: 'Political information',
      evidence: ['Satire label present', 'Humorous tone']
    },
    {
      title: 'Major outlet reports confirmed education policy change',
      verdict: 'True',
      summary: 'Multiple credible sources confirm.',
      source: 'https://bbc.com/news/education-123',
      category: 'Education',
      evidence: ['Official statement', 'Multiple reputable outlets corroborate']
    }
  ];

  function renderDemoCards(list) {
    el.cardsContainer.innerHTML = '';
    if (list.length === 0) { el.noResults.classList.remove('d-none'); return; }
    el.noResults.classList.add('d-none');
    list.forEach(item => {
      const col = document.createElement('div'); col.className = 'col-md-6 col-lg-4';
      col.innerHTML = `
        <div class="card check-card h-100">
          <div class="card-body">
            <span class="verdict-pin badge text-bg-secondary">${item.verdict}</span>
            <h6 class="card-title">${item.title}</h6>
            <p class="card-text small text-secondary">${item.summary}</p>
            <div class="d-flex justify-content-between align-items-center">
              <a class="small" href="${item.source}" target="_blank" rel="noopener">Source</a>
              <button class="btn btn-sm btn-outline-primary">Details</button>
            </div>
          </div>
        </div>`;
      const btn = col.querySelector('button');
      btn.onclick = () => openDetails(item);
      const pin = col.querySelector('.verdict-pin');
      // Colorize pin
      switch (item.verdict) {
        case 'True': pin.className = 'verdict-pin badge text-bg-success'; break;
        case 'False': pin.className = 'verdict-pin badge text-bg-danger'; break;
        case 'Misleading': pin.className = 'verdict-pin badge text-bg-warning'; break;
        case 'Unverified': pin.className = 'verdict-pin badge text-bg-secondary'; break;
        case 'Satire': pin.className = 'verdict-pin badge text-bg-info'; break;
      }
      el.cardsContainer.appendChild(col);
    });
  }

  function openDetails(item) {
    el.modalTitle.textContent = item.title;
    el.modalSummary.textContent = item.summary;
    el.modalSource.textContent = item.source; el.modalSource.href = item.source;
    el.modalEvidence.innerHTML = item.evidence.map(e => `<li>${e}</li>`).join('');
    el.modalVerdict.innerHTML = `<span class="badge">${item.verdict}</span> <span class="small text-secondary">${item.category}</span>`;
    const modal = new bootstrap.Modal(el.detailsModal);
    modal.show();
  }

  function filterByVerdict(v) {
    if (!v || v === 'All') return demoChecks;
    return demoChecks.filter(c => c.verdict === v);
  }

  function resetFilters() {
    el.verdictSelect.value = 'All';
    renderDemoCards(demoChecks);
  }

  function renderExamples() {
    const suggestions = [
      'Miracle drink cures all diseases in 24 hours',
      'https://gov-relief-grants.top/apply',
      'Video from 2016 shared as current event'
    ];
    suggestions.forEach(s => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn btn-sm btn-outline-secondary';
      btn.textContent = s;
      btn.onclick = () => { el.input.value = s; runCheck(); };
      el.examples.appendChild(btn);
    });
  }

  function runCheck() {
    const text = el.input.value;
    const res = analyzeInput(text);
    renderResult(res, text);
  }

  // Submit form handling
  function wireSubmitForm() {
    if (!el.submitForm) return;
    el.submitForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      if (!form.checkValidity()) {
        form.classList.add('was-validated');
        return;
      }
      const toast = new bootstrap.Toast(el.submitToast);
      toast.show();
      form.reset();
      form.classList.remove('was-validated');
    });
  }

  // Events
  function wireEvents() {
    el.btnCheck?.addEventListener('click', runCheck);
    el.input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runCheck(); });
    el.verdictSelect?.addEventListener('change', () => renderDemoCards(filterByVerdict(el.verdictSelect.value)));
    el.resetFiltersBtn?.addEventListener('click', resetFilters);
  }

  // Init
  function init() {
    if (el.year) el.year.textContent = new Date().getFullYear();
    setupTheme();
    injectThemeToggle();
    renderExamples();
    renderDemoCards(demoChecks);
    renderSavedChecks();
    wireEvents();
    wireSubmitForm();
  }

  // Theme handling
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-bs-theme', theme);
  }

  function setupTheme() {
    const saved = localStorage.getItem('fc_theme');
    const theme = saved === 'dark' ? 'dark' : 'light';
    applyTheme(theme);
  }

  function updateThemeIcon() {
    const btn = document.getElementById('themeToggle');
    if (!btn) return;
    const theme = document.documentElement.getAttribute('data-bs-theme') || 'light';
    btn.innerHTML = theme === 'dark' ? '<i class="bi bi-sun"></i>' : '<i class="bi bi-moon"></i>';
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }

  function injectThemeToggle() {
    const navList = document.querySelector('.navbar .navbar-nav');
    if (!navList) return;
    if (document.getElementById('themeToggle')) { updateThemeIcon(); return; }
    const li = document.createElement('li');
    li.className = 'nav-item ms-lg-2';
    const btn = document.createElement('button');
    btn.id = 'themeToggle';
    btn.type = 'button';
    btn.className = 'btn btn-outline-secondary btn-sm';
    btn.innerHTML = '<i class="bi bi-moon"></i>';
    btn.setAttribute('aria-label', 'Toggle dark mode');
    li.appendChild(btn);
    navList.appendChild(li);

    btn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-bs-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem('fc_theme', next);
      updateThemeIcon();
    });
    updateThemeIcon();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();