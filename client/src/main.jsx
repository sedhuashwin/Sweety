import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { request } from './api.js';
import './style.css';

const SLOTS = [
  ['morning', 'Morning (fasting)', 'Before breakfast', 'sunrise'],
  ['after_breakfast', 'After breakfast', 'After your first meal', 'sun'],
  ['after_lunch', 'After lunch', 'After your midday meal', 'sun'],
  ['after_dinner', 'After dinner', 'After your evening meal', 'moon']
];
const dateFormat = (date, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
const rangeFormat = (start, end) => start === end ? dateFormat(start) : dateFormat(start, { day: 'numeric', month: 'short' }) + ' – ' + dateFormat(end);

function Icon({ name, size = 20 }) {
  const paths = {
    drop: <><path d="M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12Z"/><path d="M8 15a4 4 0 0 0 4 4"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    sunrise: <><path d="M3 18h18M6 14a6 6 0 0 1 12 0M12 2v5M4 6l3 3m13-3-3 3"/></>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>,
    moon: <path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>,
    edit: <><path d="m15 5 4 4M5 19l4-1L20 7l-4-4L5 14l-1 6Z"/></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3m11-9h6v18h-6"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M7 3v4m10-4v4"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></>
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function Brand() {
  return <span className="brand"><span className="brand-mark"><Icon name="drop" size={24}/></span><span>Sweety<span className="brand-dot">.</span></span></span>;
}

function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const change = e => setForm(old => ({ ...old, [e.target.name]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setPending(true); setError(''); setNotice('');
    try {
      const data = await request('/auth/' + (register ? 'register' : 'login'), { method: 'POST', body: form });
      if (register) {
        setRegister(false);
        setForm(old => ({ ...old, password: '' }));
        setNotice(data.message);
      } else onLogin(data);
    } catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  function switchMode() {
    setRegister(!register); setError(''); setNotice('');
    setForm(old => ({ ...old, password: '' }));
  }
  return <div className="auth-layout">
    <section className="auth-panel">
      <Brand/>
      <div className="auth-content">
        <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
        <p className="muted">{register ? 'Start keeping track of your daily glucose readings.' : 'Log in to view and manage your glucose readings.'}</p>
        <form onSubmit={submit} className="auth-form">
          {register && <label>Full name<input name="name" value={form.name} onChange={change} autoComplete="name" required maxLength={100} placeholder="Your name"/></label>}
          <label>Email address<input name="email" type="email" value={form.email} onChange={change} autoComplete="email" required placeholder="you@example.com"/></label>
          <label>Password<input name="password" type="password" value={form.password} onChange={change} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : undefined} placeholder={register ? 'At least 8 characters' : 'Your password'}/></label>
          {error && <Alert>{error}</Alert>}
          {notice && <Alert success>{notice}</Alert>}
          <button className="primary wide" disabled={pending}>{pending ? 'Please wait…' : register ? 'Create account' : 'Log in'}</button>
        </form>
        <p className="auth-switch">{register ? 'Already registered?' : 'New to Sweety?'} <button type="button" className="text-button" onClick={switchMode} disabled={pending}>{register ? 'Log in' : 'Create an account'}</button></p>
      </div>
      <p className="auth-footer">Your readings are private to your account.</p>
    </section>
    <aside className="auth-visual" aria-label="Example of a daily glucose log">
      <div className="visual-inner">
        <div className="visual-drop"><Icon name="drop" size={44}/></div>
        <h2>Keep your daily readings in one place.</h2>
        <div className="sample-card">
          <div className="sample-top"><span>Daily log</span><span className="sample-label">Example</span></div>
          <div className="sample-number">3 <small>of 4 readings</small></div>
          <div className="progress">{SLOTS.map(([key], i) => <span key={key} className={i < 3 ? 'filled' : ''}/>)}</div>
          <div className="sample-row"><span><Icon name="sunrise"/> Morning (fasting)</span><strong>108 <small>mg/dl</small></strong></div>
          <div className="sample-row"><span><Icon name="sun"/> After lunch</span><strong>132 <small>mg/dl</small></strong></div>
          <div className="sample-row"><span><Icon name="moon"/> After dinner</span><span className="muted">Not recorded</span></div>
        </div>
        <p>Record up to four readings each day and review your daily and monthly summaries.</p>
      </div>
    </aside>
  </div>;
}

function Alert({ children, success = false }) {
  return <div className={'alert ' + (success ? 'success' : 'error')} role={success ? 'status' : 'alert'}><Icon name={success ? 'check' : 'info'} size={18}/><span>{children}</span></div>;
}

function Report({ report, title }) {
  return <article className="report-card">
    <h3>{title}</h3>
    <p className="range">{rangeFormat(report.start, report.end)}</p>
    {report.count === 0 ? <div className="empty-report"><Icon name="drop" size={24}/><p>No readings in this period.</p></div> : <div className="stats">
      <div className="main-stat"><span>Average</span><strong>{report.average.toFixed(1)} <small>mg/dl</small></strong></div>
      <div className="minor-stats">
        <div><span>Lowest</span><b>{report.lowest}</b></div>
        <div><span>Highest</span><b>{report.highest}</b></div>
        <div><span>Readings</span><b>{report.count}</b></div>
      </div>
    </div>}
    {report.count === 0 && <div className="minor-stats"><div><span>Lowest</span><b>—</b></div><div><span>Highest</span><b>—</b></div><div><span>Readings</span><b>0</b></div></div>}
  </article>;
}

function ReadingDialog({ dialog, selected, today, onClose, onSaved }) {
  const ref = useRef();
  const [date, setDate] = useState(dialog.reading?.date || selected);
  const [slot, setSlot] = useState(dialog.reading?.slot || dialog.slot || 'morning');
  const [value, setValue] = useState(dialog.reading?.value?.toString() || '');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  useEffect(() => { ref.current.showModal(); return () => ref.current?.close(); }, []);
  async function submit(e) {
    e.preventDefault();
    setError('');
    const number = value.trim() === '' ? null : Number(value);
    if (number === null) return setError('Please enter a glucose value.');
    if (!Number.isInteger(number) || number < 40 || number > 600) return setError('Value must be a whole number between 40 and 600 mg/dl.');
    if (!date) return setError('Please enter a valid date.');
    if (date > today) return setError('Date cannot be in the future.');
    setPending(true);
    try {
      await request('/readings' + (dialog.reading ? '/' + dialog.reading.id : ''), {
        method: dialog.reading ? 'PUT' : 'POST', body: { date, slot, value: number }
      });
      onSaved(date, dialog.reading ? 'Reading updated.' : 'Reading added.');
    } catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); if (!pending) onClose(); }}>
    <div className="dialog-head"><h2 id="dialog-title">{dialog.reading ? 'Edit reading' : 'Add reading'}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose} disabled={pending}><Icon name="close"/></button></div>
    <form onSubmit={submit} noValidate className="reading-form">
      <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} max={today}/></label>
      <label>Time slot<select value={slot} onChange={e => setSlot(e.target.value)}>{SLOTS.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
      <label>Glucose value (mg/dl)<input type="number" inputMode="decimal" min={40} max={600} step={1} placeholder="e.g. 120" value={value} onChange={e => setValue(e.target.value)} autoFocus/>
        <span className="hint">Enter a whole number from 40 to 600.</span>
      </label>
      {error && <Alert>{error}</Alert>}
      <div className="dialog-actions"><button className="secondary" type="button" onClick={onClose} disabled={pending}>Cancel</button><button className="primary" disabled={pending}>{pending ? 'Saving…' : 'Save reading'}</button></div>
    </form>
  </dialog>;
}

function Dashboard({ session, onLogout }) {
  const { user, today } = session;
  const [selected, setSelected] = useState(today);
  const [reports, setReports] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let canceled = false;
    setBusy(true); setError(''); setReports(null);
    request('/reports?date=' + encodeURIComponent(selected)).then(data => {
      if (!canceled) setReports(data);
    }).catch(err => {
      if (!canceled) {
        if (err.status === 401) onLogout();
        else setError(err.message);
      }
    }).finally(() => { if (!canceled) setBusy(false); });
    return () => { canceled = true; };
  }, [selected, refresh]);

  const readings = reports?.daily.readings || [];
  const readingFor = key => readings.find(item => item.slot === key);
  const complete = readings.length === 4;
  async function deleteReading(reading) {
    if (!window.confirm('Delete this reading? This action cannot be undone.')) return;
    setDeleting(true); setError(''); setNotice('');
    try {
      await request('/readings/' + reading.id, { method: 'DELETE', body: {} });
      setNotice('Reading deleted.'); setRefresh(n => n + 1);
    } catch (err) { setError(err.message); }
    finally { setDeleting(false); }
  }
  async function logout() {
    try { await request('/auth/logout', { method: 'POST', body: {} }); onLogout(); }
    catch (err) { setError(err.message); }
  }
  return <div className="dashboard">
    <header className="topbar"><div className="topbar-inner"><Brand/><div className="account"><span className="avatar">{user.name.charAt(0).toUpperCase()}</span><span className="account-name">{user.name}</span><button type="button" className="text-button logout" onClick={logout}><Icon name="logout" size={17}/> Log out</button></div></div></header>
    <main className="container">
      <div className="welcome"><div><h1>Glucose tracker</h1><p className="muted">Manage your readings and review your summaries.</p></div><button className="primary" onClick={() => { setNotice(''); setDialog({ slot: SLOTS.find(([key]) => !readingFor(key))?.[0] }); }} disabled={busy || !reports || complete}><Icon name="plus"/> Add reading</button></div>
      <div className="date-toolbar"><div className="date-intro"><Icon name="calendar" size={21}/><span>Report date</span></div><div className="date-controls"><input aria-label="Report date" type="date" max={today} value={selected} onChange={e => { if (e.target.value && e.target.value <= today) { setNotice(''); setSelected(e.target.value); } else if (e.target.value > today) setError('Date cannot be in the future.'); }}/><button className="secondary small" onClick={() => { setNotice(''); setSelected(today); setRefresh(n => n + 1); }}>Today</button></div></div>
      {error && <Alert>{error}</Alert>}
      {notice && <Alert success>{notice}</Alert>}
      <section aria-labelledby="summary-heading">
        <div className="section-heading"><h2 id="summary-heading">Report summary</h2><span className="unit">Glucose in mg/dl</span></div>
        {busy ? <p className="loading" role="status">Loading reports…</p> : reports ? <div className="report-grid">
          <Report report={reports.daily} title="Daily"/>
          <Report report={reports.monthToDate} title="Month-to-date"/>
          <Report report={reports.monthly} title="Previous month"/>
        </div> : <p className="loading">Reports are unavailable. <button className="text-button" onClick={() => setRefresh(n => n + 1)}>Try again</button></p>}
      </section>
      <section className="log" aria-labelledby="log-heading">
        <div className="log-heading"><div><h2 id="log-heading">Daily readings</h2><p className="muted">{dateFormat(selected, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
          <div className="completion"><span>{reports ? readings.length : '–'} / 4 recorded</span><div className="progress" aria-hidden="true">{SLOTS.map(([key]) => <span className={readingFor(key) ? 'filled' : ''} key={key}/>)}</div></div>
        </div>
        {reports && readings.length === 0 && <div className="empty-day">No readings yet. Add your first reading for this date.</div>}
        <div className="table-scroll"><table><thead><tr><th>Time slot</th><th>Reading (mg/dl)</th><th className="actions-head">Actions</th></tr></thead><tbody>
          {SLOTS.map(([key, label, hint, icon]) => {
            const reading = readingFor(key);
            return <tr key={key}><td><div className="slot"><span className="slot-icon"><Icon name={icon}/></span><div><strong>{label}</strong><small>{hint}</small></div></div></td>
              <td>{reading ? <span className="reading-value">{reading.value}</span> : <span className="muted">Not recorded</span>}</td>
              <td className="row-actions">{reading ? <><button className="icon-btn" aria-label={'Edit ' + label} title={'Edit ' + label} onClick={() => setDialog({ reading })} disabled={deleting || busy}><Icon name="edit" size={17}/></button><button className="icon-btn danger" aria-label={'Delete ' + label} title={'Delete ' + label} onClick={() => deleteReading(reading)} disabled={deleting || busy}><Icon name="trash" size={17}/></button></> : <button className="row-add" disabled={busy || !reports} onClick={() => setDialog({ slot: key })}><Icon name="plus" size={15}/><span>Add</span></button>}</td>
            </tr>;
          })}
        </tbody></table></div>
        {complete && <p className="complete"><Icon name="check" size={18}/> All four time slots are recorded for this date.</p>}
      </section>
      <footer className="footer">Sweety records personal glucose readings and summaries. It does not provide medical advice.</footer>
    </main>
    {dialog && <ReadingDialog dialog={dialog} selected={selected} today={today} onClose={() => setDialog(null)} onSaved={(date, message) => { setDialog(null); setSelected(date); setNotice(message); setRefresh(n => n + 1); }}/>}
  </div>;
}

function App() {
  const [session, setSession] = useState(undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    request('/auth/session').then(setSession).catch(err => { if (err.status !== 401) setError(err.message); setSession(null); });
  }, []);
  if (session === undefined) return <div className="app-loading" role="status"><Brand/><p>Loading your account…</p></div>;
  return session ? <Dashboard session={session} onLogout={() => setSession(null)}/> : <>{error && <div className="startup-error"><Alert>{error}</Alert></div>}<Auth onLogin={data => { setError(''); setSession(data); }}/></>;
}

createRoot(document.getElementById('root')).render(<App/>);
