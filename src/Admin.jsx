import { useEffect, useState } from 'react';

const labels = {
  page_view: 'Page loads',
  nav_services: 'What I do clicks',
  nav_process: 'How it works clicks',
  nav_about: 'About me clicks',
  nav_contact: 'Contact navigation clicks',
  contact_success: 'Successful contact submissions',
  booking_click: 'Booking link clicks',
};

function torontoToday() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function daysEarlier(date, days) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}

export default function Admin() {
  const [to, setTo] = useState(torontoToday);
  const [from, setFrom] = useState(() => daysEarlier(torontoToday(), 29));
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetch(`/api/admin/analytics?${new URLSearchParams({ from, to })}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) {
          const isJson = response.headers.get('content-type')?.includes('application/json');
          const data = isJson ? await response.json() : null;
          return { status: 'unauthorized', message: data?.error };
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load analytics.');
        return { status: 'ready', data };
      })
      .then(setState)
      .catch((error) => { if (error.name !== 'AbortError') setState({ status: 'error', message: error.message }); });
    return () => controller.abort();
  }, [from, to]);

  const days = state.data?.days || [];
  const totals = Object.fromEntries(Object.keys(labels).map((key) => [key, days.reduce((sum, day) => sum + day[key], 0)]));
  const max = Math.max(1, ...days.map((day) => day.page_view));

  return (
    <main className="admin container">
      <header className="admin-header"><a className="brand" href="/">gutty<span>.</span></a><a href="/">Back to website</a></header>
      <div className="eyebrow"><span className="eyebrow-dot" /> PRIVATE DASHBOARD</div>
      <h1>Website analytics.</h1>
      {state.status === 'unauthorized' ? (
        <div className="admin-panel"><p role="status">{state.message || 'Sign in with the authorized work or school account to view this dashboard.'}</p><a className="button button-dark" href="/.auth/login/aad?post_login_redirect_uri=%2Fadmin">Sign in with your Microsoft account</a><p className="admin-note">Using the wrong account? <a href="/.auth/logout?post_logout_redirect_uri=%2Fadmin">Sign out</a> and try again.</p></div>
      ) : (
        <>
          <div className="admin-controls">
            <label>From <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
            <label>To <input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
            <a href="/.auth/logout?post_logout_redirect_uri=%2Fadmin">Sign out</a>
          </div>
          <p className="admin-note">Daily counts use America/Toronto time. Page loads are not unique visitors; counts may be blocked or include bots. Booking clicks are not confirmed bookings.</p>
          {state.status === 'loading' && <p role="status">Loading analytics…</p>}
          {state.status === 'error' && <p role="alert">{state.message}</p>}
          {state.status === 'ready' && (
            <>
              <div className="admin-totals">{Object.entries(labels).map(([key, label]) => <div className="admin-panel" key={key}><span>{label}</span><strong>{totals[key].toLocaleString()}</strong></div>)}</div>
              <section className="admin-panel admin-chart"><h2>Page loads by day</h2>
                {days.length === 0 ? <p>No activity recorded for this range.</p> : (
                  <><p className="admin-note">Only days with recorded activity are shown.</p><div className="bar-list" aria-hidden="true">{days.map((day) => <div className="bar-row" key={day.date}><span>{day.date}</span><div><i style={{ width: `${day.page_view / max * 100}%` }} /></div><strong>{day.page_view}</strong></div>)}</div>
                    <details><summary>View daily data as a table</summary><div className="table-scroll"><table><thead><tr><th>Date</th>{Object.values(labels).map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{days.map((day) => <tr key={day.date}><th scope="row">{day.date}</th>{Object.keys(labels).map((key) => <td key={key}>{day[key]}</td>)}</tr>)}</tbody></table></div></details></>
                )}
              </section>
              <section className="admin-panel admin-chart"><h2>Interactions</h2><div className="bar-list">{Object.entries(labels).filter(([key]) => key !== 'page_view').map(([key, label]) => <div className="bar-row" key={key}><span>{label}</span><div aria-hidden="true"><i style={{ width: `${totals[key] / Math.max(1, ...Object.keys(labels).filter((name) => name !== 'page_view').map((name) => totals[name])) * 100}%` }} /></div><strong>{totals[key]}</strong></div>)}</div></section>
            </>
          )}
        </>
      )}
    </main>
  );
}
