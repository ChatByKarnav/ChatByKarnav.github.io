(() => {
  'use strict';
  if (window.__CBKAdminToolkitLoaded) return;
  window.__CBKAdminToolkitLoaded = true;

  const areas = [
    'Child account onboarding','Parent email verification','Sign-in and sessions','Account recovery','Profile screening',
    'Display names and bios','Profile picture moderation','Misspelling and evasion detection','Unicode lookalike detection','Bad-word filtering',
    'Safety reports','Abuse reports','Support inbox','Application reviews','Beta access',
    'User directory','Administrator roles','Protected owner accounts','Account blocking','Account deletion safeguards',
    'Private conversations','Message delivery','Message deletion','Conversation loading','Realtime subscriptions',
    'Attachments and storage','Push notifications','Email notifications','Password security','Email verification',
    'Gems balances','Gem requests','Gem grants','Theme purchases','Feature flags',
    'GitHub Pages deployment','Frontend reliability','Appwrite TablesDB integration','beta-api function','AI provider status'
  ];

  const tasks = [
    'explain the safest design and implementation','create a step-by-step diagnostic checklist','identify likely failure points and evidence to collect',
    'write a test plan with positive and negative cases','review authorization and abuse-prevention risks','propose a rollback-safe repair plan',
    'define input validation and boundary cases','design clear user-facing error messages','prepare an administrator operating procedure',
    'identify privacy and data-minimization concerns','suggest monitoring signals and alert thresholds','create a regression test matrix',
    'explain how to verify the feature without production writes','map frontend-to-backend request flow','identify missing server-side checks',
    'review race conditions and duplicate submissions','recommend rate limits and anti-automation controls','design audit-log fields without storing secrets',
    'prepare a release-readiness checklist','write a troubleshooting decision tree','compare safe implementation options',
    'identify accessibility and mobile usability issues','review session-expiry and reconnect behaviour','define expected API request and response contracts',
    'plan a staged rollout and feature-flag strategy','create a security review checklist','explain common error codes and their causes',
    'propose data consistency checks','design recovery and retry behaviour','review failure handling and user messaging',
    'identify misuse cases and mitigations','prepare a support response template','write a QA checklist for a new release',
    'document dependencies and configuration requirements','suggest performance improvements','identify compatibility risks',
    'create a privacy impact checklist','plan a read-only investigation','write acceptance criteria for the fix',
    'explain what an admin should and should not do','summarize the safest next action','draft a developer task with clear scope',
    'prepare a manual verification script','review logging and observability','identify dangerous destructive-operation paths',
    'design confirmation steps for sensitive actions','create a child-safety edge-case review','explain how to test with a non-production account',
    'prepare a concise incident report template','produce a prioritized improvement backlog'
  ];

  const knowledge = [
    'ChatByKarnav (CBK) is a child-focused messaging web app hosted on GitHub Pages at chatbykarnav.github.io.',
    'The repository is ChatByKarnav/ChatByKarnav.github.io on main. The admin portal is /admin/ and beta is /beta/.',
    'The backend currently uses Appwrite and a function named beta-api; the frontend uses Appwrite Web SDK and TablesDB.',
    'The admin portal already has email OTP sign-in, beta application review, support inbox, bug reports, account management, Gems management, and CBK Buddy.',
    'CBK Buddy currently calls the existing admin AI chat endpoint and must not claim it has executed privileged actions.',
    'Child safety priorities include profile screening, strict rejection of unsafe or uncertain content, evasion detection, and careful handling of child accounts.',
    'Never expose API keys, passwords, OTPs, private member data, or message contents. Do not recommend weakening authorization.',
    'Do not make Appwrite API calls, alter database data, change permissions, or deploy backend functions from this toolkit. Give instructions and plans only.',
    'The protected owner account must never be deleted or have its administrator access revoked. Treat protected-owner safeguards as mandatory.',
    'Prefer small reversible changes, verify the exact current code and schema before implementation, and distinguish confirmed facts from hypotheses.'
  ].join(' ');

  const root = document.createElement('section');
  root.id = 'cbk-admin-toolkit';
  root.className = 'panel';
  root.style.marginTop = '18px';
  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap">
      <div><div style="font-size:11px;font-weight:800;letter-spacing:.13em;text-transform:uppercase;color:#9dbaff">Operations library</div>
      <h2 style="margin:5px 0">⚙ CBK Admin Toolkit</h2>
      <p class="muted" style="margin:0">2,000 searchable AI-assisted admin playbooks across 40 CBK areas. Select a playbook to send its task to CBK Buddy.</p></div>
      <span class="pill approved">2,000 playbooks</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:9px;margin:15px 0">
      <input id="cbk-tool-search" type="search" placeholder="Search 2,000 tools…" aria-label="Search tools">
      <select id="cbk-tool-area" aria-label="Filter by area"><option value="">All 40 areas</option>${areas.map((a,i)=>'<option value="'+i+'">'+a+'</option>').join('')}</select>
      <select id="cbk-tool-task" aria-label="Filter by task"><option value="">All task types</option>${tasks.map((t,i)=>'<option value="'+i+'">'+t+'</option>').join('')}</select>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
      <span id="cbk-tool-count" class="muted" role="status">Showing 2,000 playbooks</span>
      <button id="cbk-tool-random" class="btn" type="button">Surprise me</button>
    </div>
    <div id="cbk-tool-list" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:9px"></div>
    <p class="foot">Important: these are 2,000 distinct AI-guided workflows, not 2,000 independent backend permissions or direct database controls. The toolkit never performs account, moderation, payment, database or deployment actions itself; CBK Buddy provides guidance only.</p>
  `;
  const dashboard = document.getElementById('dashboard');
  if (!dashboard || document.getElementById(root.id)) return;
  const footer = dashboard.querySelector('.foot');
  dashboard.insertBefore(root, footer || null);

  const tools = areas.flatMap((area, ai) => tasks.map((task, ti) => ({
    id: ai * tasks.length + ti + 1, area, task, areaIndex: ai, taskIndex: ti,
    title: area + ': ' + task.charAt(0).toUpperCase() + task.slice(1),
    prompt: 'You are assisting the administrator of ChatByKarnav. Use this project knowledge: ' + knowledge +
      '\\n\\nAdmin task: For "' + area + '", ' + task +
      '. Give a concise, CBK-specific answer. State assumptions, avoid inventing current system state, and do not claim to execute changes. If code or schema is needed, identify exactly what must be inspected first.'
  })));

  const $ = id => document.getElementById(id);
  let visible = tools;
  function render() {
    const q = $('cbk-tool-search').value.trim().toLowerCase();
    const area = $('cbk-tool-area').value;
    const task = $('cbk-tool-task').value;
    visible = tools.filter(t => (!q || (t.title + ' ' + t.area + ' ' + t.task).toLowerCase().includes(q)) &&
      (area === '' || t.areaIndex === Number(area)) && (task === '' || t.taskIndex === Number(task)));
    $('cbk-tool-count').textContent = 'Showing ' + visible.length.toLocaleString() + ' of 2,000 playbooks';
    const list = $('cbk-tool-list');
    list.replaceChildren();
    visible.slice(0, 60).forEach(t => {
      const card = document.createElement('article');
      card.style.cssText = 'border:1px solid var(--line);background:var(--panel2);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px';
      const title = document.createElement('strong'); title.textContent = '#' + t.id + ' · ' + t.title;
      title.style.fontSize = '13px';
      const meta = document.createElement('small'); meta.className = 'muted'; meta.textContent = t.area;
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn primary'; btn.textContent = 'Ask CBK Buddy';
      btn.addEventListener('click', () => run(t));
      card.append(title, meta, btn); list.append(card);
    });
    if (!visible.length) list.textContent = 'No matching playbooks. Try another search.';
    if (visible.length > 60) {
      const more = document.createElement('p'); more.className = 'muted';
      more.textContent = 'Showing first 60 matches. Refine your search to narrow the list.'; list.append(more);
    }
  }
  function run(tool) {
    const input = document.getElementById('cbk-ai-admin-input');
    const form = document.getElementById('cbk-ai-admin-form');
    if (!input || !form) {
      const buddy = document.getElementById('cbk-ai-admin');
      if (buddy) buddy.scrollIntoView({behavior:'smooth',block:'start'});
      return;
    }
    input.value = tool.prompt;
    form.requestSubmit();
    document.getElementById('cbk-ai-admin').scrollIntoView({behavior:'smooth',block:'start'});
  }
  ['cbk-tool-search','cbk-tool-area','cbk-tool-task'].forEach(id => $(id).addEventListener(id === 'cbk-tool-search' ? 'input' : 'change', render));
  $('cbk-tool-random').addEventListener('click', () => run(tools[Math.floor(Math.random() * tools.length)]));
  render();
  window.addEventListener('cbk-admin-dashboard-ready', render);
})();
