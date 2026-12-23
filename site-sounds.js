/* Original, low-volume sound feedback for Moinul Islam's academic portfolio.
 * Standalone enhancement. No requests, cookies, tracking, or sound files.
 * Add after the existing scripts; leave contact and analytics scripts unchanged.
 */
(() => {
    'use strict';
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine || document.getElementById('portfolioSoundToggle')) return;

    const preferenceKey = 'moinul-portfolio-sound-v1';
    function readPreference() {
        try { return localStorage.getItem(preferenceKey) !== 'off'; }
        catch { return true; }
    }

    let enabled = readPreference();
    let context = null;
    let master = null;
    let welcomed = false;
    let lastClick = -Infinity;
    let welcomeEnds = 0;

    // A compact, theme-matched control, separate from the portfolio's layout.
    const style = document.createElement('style');
    style.textContent = `
        #portfolioSoundToggle {
            position: fixed;
            left: max(16px, env(safe-area-inset-left));
            bottom: max(18px, env(safe-area-inset-bottom));
            z-index: 1001;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            min-height: 44px;
            padding: 10px 14px;
            border: 1px solid var(--gray-light, #cbd5e1);
            border-radius: 999px;
            background: var(--white, #fff);
            color: var(--primary-dark, #4f46e5);
            box-shadow: 0 3px 16px rgba(15,23,42,.12);
            font: 600 12px/1.2 var(--font-primary, Inter, system-ui, sans-serif);
            cursor: pointer;
            -webkit-tap-highlight-color: transparent;
        }
        #portfolioSoundToggle[aria-pressed="false"] {
            color: var(--gray, #64748b);
        }
        #portfolioSoundToggle:focus-visible {
            outline: 3px solid var(--primary, #6366f1);
            outline-offset: 4px;
        }
        #portfolioSoundToggle i { font-size: 14px; }
        #portfolioSoundToggle:hover {
            border-color: var(--primary, #6366f1);
        }
        @media (max-width: 480px) {
            #portfolioSoundToggle {
                left: max(10px, env(safe-area-inset-left));
                bottom: max(12px, env(safe-area-inset-bottom));
                padding: 9px 12px;
            }
        }
    `;
    document.head.appendChild(style);
    const toggle = document.createElement('button');
    toggle.id = 'portfolioSoundToggle';
    toggle.type = 'button';
    toggle.setAttribute('aria-label', 'Website sounds');
    const icon = document.createElement('i');
    icon.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    toggle.append(icon, label);
    document.body.appendChild(toggle);

    function renderToggle() {
        toggle.setAttribute('aria-pressed', String(enabled));
        toggle.title = enabled ? 'Mute website sounds' : 'Enable website sounds';
        icon.className = enabled ? 'fas fa-volume-up' : 'fas fa-volume-mute';
        label.textContent = enabled ? 'Sound on' : 'Sound off';
    }
    renderToggle();

    function getEngine() {
        if (context && context.state !== 'closed') return context;
        try {
            context = new AudioEngine();
            master = context.createGain();
            master.gain.value = enabled ? .20 : 0;
            master.connect(context.destination);
            return context;
        } catch {
            context = null;
            master = null;
            return null;
        }
    }

    function updateMaster() {
        if (!master || !context) return;
        const now = context.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(enabled ? .20 : 0, now, .012);
    }

    // Smooth attacks/decays prevent abrupt pops and keep every cue quiet.
    function note(start, duration, frequency, gain, endFrequency = frequency, shape = 'sine') {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = shape;
        oscillator.frequency.setValueAtTime(frequency, start);
        if (endFrequency !== frequency) {
            oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration * .8);
        }
        const attack = Math.min(.016, duration * .22);
        envelope.gain.setValueAtTime(.0001, start);
        envelope.gain.exponentialRampToValueAtTime(gain, start + attack);
        envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
        oscillator.connect(envelope);
        envelope.connect(master);
        oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
        oscillator.start(start);
        oscillator.stop(start + duration + .015);
    }

    function welcome() {
        if (welcomed || !enabled || document.hidden || context?.state !== 'running') return;
        const now = context.currentTime + .005;
        // Three-note, soft branded chime: warm, modern, under 0.5 seconds.
        note(now, .25, 392, .18);
        note(now + .065, .28, 493.88, .15);
        note(now + .13, .32, 587.33, .12);
        note(now + .13, .16, 1174.66, .016);
        welcomed = true;
        welcomeEnds = now + .45;
    }

    function tap() {
        if (!enabled || document.hidden || context?.state !== 'running') return;
        const now = context.currentTime;
        if (now < welcomeEnds || now - lastClick < .095) return;
        lastClick = now;
        note(now + .003, .086, 660, .115, 440);
        note(now + .003, .047, 990, .025, 660);
    }

    function activate() {
        if (!enabled || document.hidden) return;
        const engine = getEngine();
        if (!engine) return;
        const play = () => {
            if (!enabled || document.hidden || engine !== context || engine.state !== 'running') return;
            if (!welcomed) welcome();
            else tap();
        };
        try {
            // Called directly from the trusted click so it satisfies mobile autoplay restrictions.
            if (engine.state === 'running') play();
            else Promise.resolve(engine.resume()).then(play).catch(() => {});
        } catch { /* Sound must never interfere with site navigation. */ }
    }

    toggle.addEventListener('click', event => {
        if (!event.isTrusted) return;
        enabled = !enabled;
        try { localStorage.setItem(preferenceKey, enabled ? 'on' : 'off'); }
        catch { /* Private browsing: still mute for this page. */ }
        renderToggle();
        updateMaster();
        if (enabled) activate();
    });

    // Delegation covers dynamically rendered navigation, modals and publications.
    const actionable = 'a[href], button, summary, select, [role="button"], [role="tab"], input[type="button"], input[type="submit"], input[type="checkbox"], input[type="radio"]';
    document.addEventListener('click', event => {
        if (!event.isTrusted || !enabled || document.hidden) return;
        const target = event.target;
        if (!(target instanceof Element) || target.closest('#portfolioSoundToggle')) return;
        const control = target.closest(actionable);
        if (control?.matches(':disabled, [aria-disabled="true"]') || control?.closest('[inert]')) return;
        // Welcome on first genuine interaction if autoplay was blocked; after that,
        // only meaningful actions sound, never ordinary background taps or typing.
        if (!welcomed || control) activate();
    }, true);

    // Play once on arrival only when the browser allows audible autoplay.
    // Do not force resume or bypass the browser's autoplay policy.
    function tryArrival() {
        if (!enabled || welcomed || document.hidden) return;
        try {
            const policy = typeof navigator.getAutoplayPolicy === 'function'
                ? navigator.getAutoplayPolicy('audiocontext') : null;
            if (policy && policy !== 'allowed') return;
            const engine = getEngine();
            if (engine?.state === 'running') welcome();
        } catch { /* First trusted click is the reliable fallback. */ }
    }
    if (document.readyState === 'complete') tryArrival();
    else window.addEventListener('load', tryArrival, { once: true });
})();
