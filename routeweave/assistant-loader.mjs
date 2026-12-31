// Load the optional AI UI only when the visitor opens it. Local planning and
// direct peer consent/trace are independent and must not wait on this boot.
// Mark the actual controls supplied by the reference runtime, using the
// published Stage 1 control convention. No alternate test-only chat or key path.
export function markAssistantControls(mount) {
  for (const [id, mark] of Object.entries({
    'ns-key': 'key', 'ns-apply': 'key-save', 'ns-input': 'input', 'ns-send': 'send',
  })) {
    mount.querySelector?.('#' + id)?.setAttribute('data-agent-check', mark);
  }
}

export function installAssistantLoader({details, mount, status, start, launcher, location}) {
  let state = 'idle';
  let pending = null;
  function update(next, message) {
    state = next;
    details.dataset.assistantState = next;
    mount.setAttribute('aria-busy', String(next === 'loading'));
    if (message !== undefined) status.textContent = message;
  }
  function activate() {
    if (!details.open || state !== 'idle') return pending;
    update('loading', 'Connecting assistant…');
    // Single flight. Closing and reopening preserves the same runtime/chat.
    // A partial boot is not safe to repeat; reload is the explicit recovery.
    pending = Promise.resolve().then(start).then(engine => {
      if (!engine) throw new Error('Assistant did not start');
      markAssistantControls(mount);
      update('ready'); // Preserve the provider status supplied by start().
      return engine;
    }).catch(() => {
      update('failed', 'Assistant unavailable. Reload the page to retry, or continue planning locally.');
      return null;
    });
    return pending;
  }
  update('idle', 'Open to load the optional assistant.');
  details.addEventListener('toggle', activate);
  if (launcher) {
    const sync = () => launcher.setAttribute('aria-expanded', String(details.open));
    launcher.addEventListener('click', () => {
      // Ordinary visitor intent: open the same optional assistant. Retain the
      // fragment so the reference runtime's key-save reload reopens the chat.
      details.open = true;
      if (location.hash !== '#assistant') location.hash = '#assistant';
      details.scrollIntoView({block: 'start'});
      sync();
      activate();
    });
    details.addEventListener('toggle', sync);
    sync();
  }
  activate(); // Also handle an already-open disclosure or initial deep link.
  return {activate};
}

// Preserve the runtime's existing early URL-key hygiene even when AI boot is
// deferred. Never consume or log the value; leave all other settings alone.
export function stripIgnoredUrlKey(location, history) {
  const url = new URL(location.href);
  if (!url.searchParams.has('key')) return;
  url.searchParams.delete('key');
  try { history.replaceState(null, '', url.pathname + url.search + url.hash); } catch {}
}
