/* Form and visitor analytics: independent from the original portfolio animation code. */
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const config = window.PORTFOLIO_CONFIG || {};
    const node = (tag, content, className) => {
        const item = document.createElement(tag);
        if (content !== undefined) item.textContent = content;
        if (className) item.className = className;
        return item;
    };
    const storage = (name, key, value) => {
        try { return value === undefined ? window[name].getItem(key) : window[name].setItem(key, value); }
        catch { return null; }
    };
    const status = (id, message, type = '') => { const el = $(id); el.textContent = message; el.dataset.type = type; };
    const getFormEndpoint = value => {
        try {
            const u = new URL(value);
            return u.protocol === 'https:' && u.hostname === 'formspree.io' && /^\/f\/[A-Za-z0-9]+$/.test(u.pathname) && !u.username && !u.password && !u.search && !u.hash ? u.href : '';
        } catch { return ''; }
    };
    const getAnalyticsEndpoint = value => {
        try {
            const u = new URL(value, location.href);
            return u.protocol === 'https:' && u.pathname === '/api/analytics' && !u.username && !u.password ? u.href : '';
        } catch { return ''; }
    };

    // Contact form: the public Formspree endpoint is not a secret. Recipient configured in Formspree.
    const form = $('portfolioContactForm'), fields = $('contactFields'), submit = $('contactSubmit');
    const contactEndpoint = getFormEndpoint(config.contactFormEndpoint);
    if (contactEndpoint) {
        form.action = contactEndpoint;
        fields.disabled = false;
        status('contactFormNotice', 'All fields are required.');
    } else {
        fields.disabled = true;
        status('contactFormNotice', 'The online contact form is not yet connected. Please use the email address above.');
    }
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!contactEndpoint || submit.disabled || !form.reportValidity()) return;
        const data = new FormData(form);
        submit.disabled = true;
        submit.setAttribute('aria-busy', 'true');
        submit.textContent = 'Sending…';
        status('contactFormNotice', 'Sending your message…');
        try {
            const response = await fetch(contactEndpoint, {
                method: 'POST', body: data, headers: { Accept: 'application/json' },
                signal: AbortSignal.timeout(15000), credentials: 'omit'
            });
            const result = await response.json().catch(() => null);
            if (!response.ok || result?.ok === false) throw new Error('Submission failed');
            form.reset();
            status('contactFormNotice', 'Thank you! Your message has been received by the form service.', 'success');
        } catch {
            status('contactFormNotice', 'Could not confirm delivery. Please try again or contact me by email. Your message has been kept in the form.', 'error');
        } finally {
            submit.disabled = false;
            submit.removeAttribute('aria-busy');
            submit.replaceChildren(node('i', undefined, 'fas fa-paper-plane'), document.createTextNode(' Send Message'));
        }
    });

    // Visitors: counts are persisted in the Vercel API's Redis database.
    const analytics = getAnalyticsEndpoint(config.analyticsEndpoint);
    const fmt = n => Number(n).toLocaleString('en-US');
    const dateLabel = date => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric', timeZone:'UTC' });
    const countryLabel = code => {
        if (code === 'ZZ') return 'Unknown location';
        try { return new Intl.DisplayNames(['en'], {type:'region'}).of(code) || code; } catch { return code; }
    };
    let period = 7, countryPeriod = 'all', chosenDate = '', snapshot = null, busy = false, localOptOut = false;
    const browserPrivacy = () => navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;
    const optedOut = () => localOptOut || browserPrivacy() || storage('localStorage', 'moinul-analytics-optout') === 'true';
    const optButton = $('visitorOptOut');
    function updatePrivacy() {
        optButton.textContent = browserPrivacy() ? 'Visit counting disabled by browser privacy settings' : optedOut() ? 'Enable counting for future visits' : 'Opt out of counting my visits';
        optButton.disabled = browserPrivacy();
    }
    updatePrivacy();
    optButton.addEventListener('click', () => {
        if (browserPrivacy()) return;
        localOptOut = !optedOut();
        storage('localStorage', 'moinul-analytics-optout', String(localOptOut));
        updatePrivacy();
    });
    function validSummary(data) {
        return data && ['total','today','countries'].every(k => Number.isSafeInteger(data[k]) && data[k] >= 0)
            && Array.isArray(data.daily) && data.daily.length === 30 && data.daily.every(x => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number.isSafeInteger(x.count) && x.count >= 0)
            && ['all','selected','today'].every(k => Array.isArray(data.locations?.[k]) && data.locations[k].every(x => /^[A-Z]{2}$/.test(x.country) && Number.isSafeInteger(x.count) && x.count >= 0));
    }
    function render() {
        if (!snapshot) return;
        $('visitorTotal').textContent = fmt(snapshot.total);
        $('visitorToday').textContent = fmt(snapshot.today);
        $('visitorCountries').textContent = fmt(snapshot.countries);
        const daily = snapshot.daily.slice(-period);
        const max = Math.max(1, ...daily.map(x => x.count));
        const chart = $('visitorChart');
        chart.className = '';
        const bars = node('div', undefined, 'visitor-chart-bars');
        bars.setAttribute('role','img');
        bars.setAttribute('aria-label', daily.map(x => dateLabel(x.date) + ': ' + x.count + ' visits').join('; '));
        for (const day of daily) {
            const slot = node('div', undefined, 'visitor-bar-slot');
            const bar = node('div', undefined, 'visitor-bar');
            bar.style.height = (day.count / max * 100) + '%';
            bar.title = dateLabel(day.date) + ': ' + fmt(day.count) + ' visits';
            slot.append(bar); bars.append(slot);
        }
        const labels = node('div',undefined,'visitor-chart-labels');
        labels.append(node('span',dateLabel(daily[0].date)),node('span',dateLabel(daily.at(-1).date)));
        chart.replaceChildren(bars, labels);
        const table = node('table', undefined, 'visitor-data-table');
        const head = node('thead'), header = node('tr');
        for (const name of ['Date','Visits']) { const h = node('th',name); h.scope='col'; header.append(h); }
        head.append(header); table.append(head);
        const body = node('tbody');
        for (const day of daily.slice().reverse()) { const row=node('tr'); row.append(node('td',dateLabel(day.date)),node('td',fmt(day.count))); body.append(row); }
        table.append(body);
        const scroll = node('div',undefined,'visitor-table-scroll'); scroll.append(table);
        $('visitorDayTable').replaceChildren(scroll);
        const chosen = chosenDate || snapshot.daily.at(-1).date;
        const isDaily = countryPeriod === 'daily';
        const dateSelect = $('visitorDate');
        $('visitorDateControl').hidden = !isDaily;
        dateSelect.replaceChildren(...snapshot.daily.slice().reverse().map(x => {const option=node('option',dateLabel(x.date)); option.value=x.date; return option;}));
        dateSelect.value = chosen;
        const list = $('visitorCountryList');
        list.className = 'visitor-country-rows';
        list.replaceChildren();
        if (isDaily && chosen !== snapshot.locations.selectedDate) { list.append(node('p','Loading selected day…','visitor-empty')); return; }
        const rows = isDaily ? snapshot.locations.selected : snapshot.locations.all;
        const total = isDaily ? (snapshot.daily.find(x=>x.date===chosen)?.count || 0) : snapshot.total;
        if (!rows.length) { list.append(node('p','No visits recorded for this period.','visitor-empty')); return; }
        for (const item of rows.slice(0,10)) {
            const row = node('div',undefined,'visitor-country-row');
            const percent = total ? Math.min(100, item.count / total * 100) : 0;
            row.append(node('strong',countryLabel(item.country)), node('span',fmt(item.count) + ' · ' + Math.round(percent) + '%'));
            const track = node('div',undefined,'visitor-country-track'), fill=node('div');
            fill.style.width=percent+'%'; track.append(fill); row.append(track); list.append(row);
        }
        if (rows.length > 10) list.append(node('p','Showing the top 10 countries.','portfolio-status'));
    }
    async function fetchAnalytics(record = false) {
        if (busy) return;
        if (!analytics) {
            status('visitorStatus','Visitor analytics is not yet connected.');
            $('visitorRefresh').disabled = true;
            return;
        }
        busy = true;
        $('visitorRefresh').disabled = true; $('visitorDate').disabled = true;
        try {
            const url = new URL(analytics);
            if (chosenDate) url.searchParams.set('date',chosenDate);
            const options={method:'GET',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)};
            if (record && !optedOut()) {
                let session=storage('sessionStorage','moinul-visit-session');
                if (!session && crypto.randomUUID) { session=crypto.randomUUID(); storage('sessionStorage','moinul-visit-session',session); }
                if (session) { options.method='POST';options.headers={'Content-Type':'application/json'};options.body=JSON.stringify({session}); }
            }
            const response=await fetch(url,options);
            if (!response.ok) throw new Error('Analytics unavailable');
            const result=await response.json();
            if (!validSummary(result)) throw new Error('Invalid analytics response');
            snapshot=result;chosenDate=result.locations.selectedDate || result.daily.at(-1).date;
            render();
            status('visitorStatus','Last updated: '+new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dhaka'})+' (Dhaka).','success');
        } catch {
            status('visitorStatus',snapshot?'Could not refresh; showing the last available statistics.':'Visitor statistics are temporarily unavailable.','error');
        } finally { busy=false;$('visitorRefresh').disabled=false;$('visitorDate').disabled=false; }
    }
    document.querySelectorAll('[data-visit-days]').forEach(b=>b.addEventListener('click',()=>{
        period=Number(b.dataset.visitDays);
        document.querySelectorAll('[data-visit-days]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render();
    }));
    document.querySelectorAll('[data-country-period]').forEach(b=>b.addEventListener('click',()=>{
        countryPeriod=b.dataset.countryPeriod;
        document.querySelectorAll('[data-country-period]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render();
        if (countryPeriod==='daily' && chosenDate && chosenDate!==snapshot?.locations.selectedDate) fetchAnalytics();
    }));
    $('visitorDate').addEventListener('change', e=>{chosenDate=e.target.value;fetchAnalytics();});
    $('visitorRefresh').addEventListener('click',()=>fetchAnalytics());
    fetchAnalytics(true);
})();
