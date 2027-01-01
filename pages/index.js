import { useState, useEffect, useRef, useCallback } from 'react';
import Head from 'next/head';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement,
  LineElement, Title, Tooltip, Legend, Filler
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

// ─── NEUBRUTALISM THEME ──────────────────────────────────────────────────────
// Flat colours, thick black outlines, hard offset shadows (no blur).
const TH = {
  bg:'#F3EEFF',
  card:'#FFFFFF',
  cardAlt:'#FAF7FF',
  input:'#FFFFFF',
  text:'#111111',
  textSec:'#2E2B38',
  textMuted:'#5E5970',
  accent:'#EC7487',
  success:'#4ADE80',
  border:'#111111',
  borderMed:'#111111',
  borderGlow:'#111111',
  borderSoft:'#D9D3E8',
  shadow:'6px 6px 0 #111111',
  shadowSm:'4px 4px 0 #111111',
  shadowXs:'3px 3px 0 #111111',
  glow:'none',
  radius:16,
  radiusSm:12,
  heading:"'Space Grotesk', sans-serif",
  body:"'Inter', sans-serif",
  cyan:'#111111',
  purple:'#9884E8',
  pink:'#EC7487',
  yellow:'#FFF296',
  blue:'#85D2FF',
  red:'#FFB4B4',
};

// ─── WORKOUT TYPES ─────────────────────────────────────────────────────────
const WORKOUT_TYPES = [
  { key:'L',label:'Legs',color:'#EC7480',textColor:'#111111' },
  { key:'B',label:'Back & Biceps',color:'#FFB069',textColor:'#111111' },
  { key:'C',label:'Chest & Triceps',color:'#FFF296',textColor:'#111111' },
  { key:'D',label:'Delts',color:'#85D2FF',textColor:'#111111' },
  { key:'R',label:'Rowing',color:'#FF9BE3',textColor:'#111111' },
  { key:'KB',label:'KB',color:'#9884E8',textColor:'#111111' },
  { key:'XT',label:'X Trainer',color:'#4ADE80',textColor:'#111111' },
  { key:'INJ',label:'Injured',color:'#D9D3E8',textColor:'#111111',emoji:'🤕' },
];

// A day can hold at most one 'primary' (weight-training) session and one
// 'secondary' (cardio) session. Slot is always derived from type, mirroring
// the server-side logic in /api/workouts — never trust a stored slot alone.
const CARDIO_KEYS = ['R','KB','XT'];
function slotForType(type) { return CARDIO_KEYS.includes(type) ? 'secondary' : 'primary'; }

// The four main workouts always lead the workout picker. Ones not yet done in
// the Monday–Sunday week containing dateStr come first; done ones drop below.
// The date itself is ignored, so changing a day's type doesn't count its own entry.
const MAIN_KEYS = ['L','B','C','D'];
function weekStartStr(dateStr) { const [y,m,d]=dateStr.split('-').map(Number); const dt=new Date(y,m-1,d); dt.setDate(dt.getDate()-(dt.getDay()+6)%7); return toDateStr(dt.getFullYear(),dt.getMonth(),dt.getDate()); }
function orderedWorkoutTypes(entries, dateStr) {
  const week = weekStartStr(dateStr);
  const done = new Set(entries.filter(e => e.date!==dateStr && weekStartStr(e.date)===week).map(e => e.type));
  const main = WORKOUT_TYPES.filter(w => MAIN_KEYS.includes(w.key));
  return [...main.filter(w => !done.has(w.key)),...main.filter(w => done.has(w.key)),...WORKOUT_TYPES.filter(w => !MAIN_KEYS.includes(w.key))];
}

const DEFAULT_EXERCISES = {
  L:['Squats','Smith Squats','Leg Extensions','Single Leg KB Squats','KB Lunges','Lying Ham Curl','Seated Leg Curl'],
  B:['Lying EZ Rows','Wide Grip Pulldowns','Seated Cable Row','Close Grip Pulldowns','Dbell Rows','Fixed Pulldowns','Assisted Pull Ups','Dbell Curls','Standing EZ Curls','EZ Preacher Curls','Preacher Dbell Curls','Cable Curls','Single Cable Curls','21s'],
  C:['Incline Bench Press','Incline Dbell Press','Pec Dec','Incline Smith Press','Flye Machine','Flat Dbell Press','Cable Cross Overs','Bench Dips','Dbell Raises','KB Kick Back','DB Kick Backs','Cable Pushdowns','Tri Bar Push Downs','Close Grip Bench'],
  D:['Dbell Press','Side Raises','Leaning Side Raises','Bar Raises','KB Swings','B.O Dbell Rows','Single Arm B.O Rows','EZ Rear Rows'],
  R:[],KB:[],XT:[],INJ:[],
};

const HEAT = {
  green1:'#4ADE80',green1Text:'#111111',
  green2:'#34D399',green2Text:'#111111',
  amber:'#FFB069',amberText:'#111111',
  red:'#FF8A8A',redText:'#111111',
  none:'#FFFFFF',noneText:'#5E5970',
};
function getDaysInMonth(y,m) { return new Date(y,m+1,0).getDate(); }
function getFirstDayOfMonth(y,m) { return new Date(y,m,1).getDay(); }
function getMondayOffset(y,m) { const fd=getFirstDayOfMonth(y,m); return fd===0?6:fd-1; }
function pad(n) { return String(n).padStart(2,'0'); }
function toDateStr(y,m,d) { return `${y}-${pad(m+1)}-${pad(d)}`; }
function todayStr() { const n=new Date(); return `${n.getFullYear()}-${pad(n.getMonth()+1)}-${pad(n.getDate())}`; }
function fmtDate(str) { if(!str) return ''; const [y,m,d]=str.split('-'); return new Date(y,m-1,d).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}); }

// ─── ROWING ─────────────────────────────────────────────────────────────────
const ROWING_CATEGORIES = [
  { key:'30 min row', label:'30 min', type:'time' },
  { key:'2k row', label:'2k', type:'distance' },
  { key:'5k row', label:'5k', type:'distance' },
  { key:'6k row', label:'6k', type:'distance' },
  { key:'10k row', label:'10k', type:'distance' },
];
function parseTimeToSeconds(str) {
  if(!str) return null;
  const parts = str.split(':').map(p=>parseFloat(p));
  if (parts.some(p=>isNaN(p))) return null;
  if (parts.length===2) return parts[0]*60+parts[1];
  if (parts.length===3) return parts[0]*3600+parts[1]*60+parts[2];
  return null;
}
function fmtMMSS(totalSeconds) {
  if (totalSeconds==null || isNaN(totalSeconds)) return '–';
  const s = Math.round(totalSeconds);
  const h = Math.floor(s/3600); const m = Math.floor((s%3600)/60); const sec = s%60;
  return h>0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
function fmtPace(workTimeSeconds, workDistance) {
  if (!workTimeSeconds || !workDistance) return null;
  return fmtMMSS((workTimeSeconds/workDistance)*500);
}
function fmtRowDate(str) { if(!str) return ''; const [datePart]=str.split(' '); const [y,m,d]=datePart.split('-'); return new Date(y,m-1,d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}); }

// ─── SHARED COMPONENTS ──────────────────────────────────────────────────────
function Modal({ title,onClose,children }) {
  return (<div style={{ position:'fixed',inset:0,background:'rgba(17,17,17,0.55)',display:'flex',alignItems:'flex-start',justifyContent:'center',zIndex:1000,overflowY:'auto',padding:'1rem' }}>
    <div style={{ background:TH.bg,borderRadius:TH.radius,padding:'1.5rem',width:360,maxWidth:'95vw',marginTop:'2rem',marginBottom:'2rem',boxShadow:'8px 8px 0 #111111',border:`3px solid ${TH.border}` }}>
      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,marginBottom:'1.25rem' }}>
        <span style={{ fontWeight:700,fontSize:19,fontFamily:TH.heading,color:TH.text }}>{title}</span>
        <button onClick={onClose} aria-label="Close" style={{ background:'#fff',border:`2px solid ${TH.border}`,fontSize:20,fontWeight:700,color:TH.text,width:40,height:40,flexShrink:0,cursor:'pointer',borderRadius:10,lineHeight:'1',boxShadow:TH.shadowXs }}>×</button>
      </div>{children}</div></div>);
}
function StatCard({ label,value,sub,bg }) {
  return (<div style={{ background:bg||TH.card,borderRadius:TH.radiusSm,padding:'12px 14px',boxShadow:TH.shadowSm,border:`3px solid ${TH.border}`,position:'relative',overflow:'hidden',minWidth:0 }}>
    <div style={{ fontSize:11,color:TH.text,marginBottom:4,fontWeight:700,textTransform:'uppercase',letterSpacing:'0.06em' }}>{label}</div>
    <div style={{ fontSize:26,fontWeight:700,fontFamily:TH.heading,color:TH.text,lineHeight:1.1 }}>{value}</div>
    {sub && <div style={{ fontSize:11,color:TH.textSec,marginTop:3,fontWeight:500 }}>{sub}</div>}</div>);
}
function Btn({ onClick,children,variant='primary',style={} }) {
  const base = { border:`2px solid ${TH.border}`,borderRadius:TH.radiusSm,padding:'12px 18px',fontWeight:700,fontSize:14,cursor:'pointer',fontFamily:'inherit',color:TH.text,boxShadow:TH.shadowXs,transition:'transform 80ms ease' };
  const variants = {
    primary:{background:TH.pink},
    secondary:{background:'#fff'},
    danger:{background:TH.red},
    ghost:{background:'none',border:'none',boxShadow:'none',color:TH.textSec,padding:'6px 10px'},
  };
  return <button onClick={onClick} style={{ ...base,...variants[variant],...style }}>{children}</button>;
}
function SplitIcon({ size=30,radius=8 }) {
  return (<span style={{ display:'inline-block',width:size,height:size,borderRadius:radius,overflow:'hidden',position:'relative',flexShrink:0,verticalAlign:'middle',border:`2px solid ${TH.border}`,boxSizing:'border-box' }}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position:'absolute',inset:0,width:'100%',height:'100%' }}>
      <polygon points="0,0 100,0 0,100" fill="#9884E8" /><polygon points="100,0 100,100 0,100" fill="#FF9BE3" /></svg></span>);
}

const inputStyle = {
  padding:'9px',borderRadius:10,
  border:`2px solid ${TH.borderMed}`,
  background:TH.input,color:TH.text,fontSize:14,textAlign:'center',fontFamily:'inherit',
  boxShadow:TH.glow,width:'100%',minWidth:0,boxSizing:'border-box',
};

// ─── EXERCISE NOTES ─────────────────────────────────────────────────────────
// A note is stored on the exercise itself (exercise.note) inside the session, so
// it saves, drafts, moves and deletes along with that session's sets.
// Notes up to RECENT_NOTE_DAYS old get the bold strip ("last week", with slack
// for a session that slips a few days); older ones get the faint link.
const RECENT_NOTE_DAYS = 10;
function hasNote(ex) { return !!(ex && ex.note && ex.note.trim()); }
function daysBetween(from,to) { return Math.round((Date.parse(to)-Date.parse(from))/86400000); }
function NoteIcon({ size=18 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display:'block',flexShrink:0 }}>
    <path d="M5 3h14v12l-6 6H5z" /><path d="M13 21v-6h6" /><path d="M9 8h6M9 12h3" /></svg>);
}
function NoteButton({ name,filled,open,onClick }) {
  return (<button onClick={onClick} aria-label={`${filled?'Edit':'Add'} note for ${name}`} aria-expanded={open}
    style={{ width:36,height:36,flexShrink:0,display:'flex',alignItems:'center',justifyContent:'center',padding:0,borderRadius:8,border:`2px solid ${TH.border}`,background:filled?TH.pink:'#fff',color:TH.text,cursor:'pointer',boxShadow:open?'none':'2px 2px 0 #111111' }}><NoteIcon /></button>);
}
function NoteEditor({ name,value,onChange }) {
  return (<textarea value={value||''} onChange={e => onChange(e.target.value)} aria-label={`Note for ${name}`} placeholder="Note for this exercise" rows={2} autoFocus
    style={{ display:'block',width:'100%',boxSizing:'border-box',padding:'9px 10px',marginBottom:10,borderRadius:10,border:`2px solid ${TH.border}`,background:TH.input,color:TH.text,fontSize:16,lineHeight:1.4,fontFamily:'inherit',resize:'vertical' }} />);
}
// View mode: the note stays hidden behind a button until tapped.
function NoteReveal({ name,note }) {
  const [open,setOpen] = useState(false);
  return (<div style={{ marginTop:8 }}>
    <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={`${open?'Hide':'View'} note for ${name}`} style={{ display:'inline-flex',alignItems:'center',gap:6,minHeight:36,padding:'6px 12px',borderRadius:8,border:`2px solid ${TH.border}`,background:TH.pink,color:TH.text,fontSize:13,fontWeight:700,fontFamily:'inherit',cursor:'pointer',boxShadow:open?'none':'2px 2px 0 #111111' }}>
      <NoteIcon size={16} />{open?'Hide note':'View note'}</button>
    {open && <div style={{ marginTop:8,padding:'9px 10px',background:'#fff',borderRadius:8,border:`2px solid ${TH.border}`,fontSize:14,lineHeight:1.4,color:TH.text,whiteSpace:'pre-wrap',overflowWrap:'anywhere' }}>{note}</div>}
  </div>);
}
// notes: [{date,note}] newest first
function PastNotes({ notes,sessionDate }) {
  const [open,setOpen] = useState(false);
  if (!notes || notes.length===0) return null;
  const recent = daysBetween(notes[0].date,sessionDate)<=RECENT_NOTE_DAYS;
  const older = notes.length-1;
  return (<div style={{ marginBottom:10 }}>
    {recent ? (
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ display:'flex',alignItems:'center',gap:8,width:'100%',padding:'9px 10px',borderRadius:8,border:`2px solid ${TH.border}`,background:TH.yellow,color:TH.text,fontSize:13,fontWeight:700,fontFamily:'inherit',cursor:'pointer',textAlign:'left' }}>
        <NoteIcon /><span style={{ flex:1 }}>Note from {shortDate(notes[0].date)}{older>0?` (+${older} older)`:''}</span><span>{open?'Hide':'View'}</span></button>
    ) : (
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ display:'flex',alignItems:'center',gap:6,padding:'6px 0',border:'none',background:'none',color:TH.textMuted,fontSize:12,fontWeight:500,fontFamily:'inherit',cursor:'pointer' }}>
        <NoteIcon size={14} />{open?'Hide':'View'} {notes.length===1?'older note':`${notes.length} older notes`}</button>
    )}
    {open && (<div style={{ marginTop:6,padding:'2px 10px',background:TH.cardAlt,borderRadius:8,border:`2px solid ${recent?TH.border:TH.borderSoft}` }}>
      {notes.map((n,i) => (<div key={n.date} style={{ padding:'7px 0',borderTop:i?`2px solid ${TH.borderSoft}`:'none' }}>
        <div style={{ fontSize:11,color:TH.textMuted,marginBottom:2 }}>{fmtDate(n.date)}</div>
        <div style={{ fontSize:14,color:TH.text,whiteSpace:'pre-wrap',overflowWrap:'anywhere' }}>{n.note}</div></div>))}
    </div>)}
  </div>);
}

// ─── EXERCISE RULES ─────────────────────────────────────────────────────────
// A rule belongs to the exercise, not the session (e.g. "Seat on 4"), so it
// shows every time. Stored in exercise_rules via /api/exercise-rules.
function RuleButton({ name,open,onClick }) {
  return (<button onClick={onClick} aria-label={`Rule for ${name}`} aria-expanded={open}
    style={{ width:36,height:36,flexShrink:0,display:'flex',alignItems:'center',justifyContent:'center',padding:0,borderRadius:8,border:`2px solid ${TH.border}`,background:TH.blue,color:TH.text,fontSize:16,fontWeight:800,lineHeight:1,fontFamily:'inherit',cursor:'pointer',boxShadow:open?'none':'2px 2px 0 #111111' }}>R</button>);
}
const ruleBtnStyle = { minHeight:36,padding:'6px 14px',borderRadius:8,border:`2px solid ${TH.border}`,background:'#fff',color:TH.text,fontSize:13,fontWeight:600,fontFamily:'inherit',cursor:'pointer' };
function RuleEditor({ name,value,onSave,onCancel }) {
  const [text,setText] = useState(value||''); const [saving,setSaving] = useState(false); const [failed,setFailed] = useState(false);
  async function save() {
    if(!text.trim()||saving) return;
    setSaving(true); setFailed(false);
    const ok = await onSave(text.trim());
    if(!ok) { setSaving(false); setFailed(true); } // on success the parent closes this editor
  }
  return (<div style={{ marginBottom:10 }}>
    <textarea value={text} onChange={e => setText(e.target.value)} aria-label={`Rule text for ${name}`} placeholder="e.g. Seat on 4, back pad on 2" rows={2} autoFocus
      style={{ display:'block',width:'100%',boxSizing:'border-box',padding:'9px 10px',borderRadius:10,border:`2px solid ${TH.border}`,background:TH.input,color:TH.text,fontSize:16,lineHeight:1.4,fontFamily:'inherit',resize:'vertical' }} />
    {failed && <div role="alert" style={{ fontSize:12,color:TH.text,fontWeight:600,marginTop:6 }}>That didn't save. Check your signal and try again.</div>}
    <div style={{ display:'flex',justifyContent:'flex-end',gap:8,marginTop:8 }}>
      <button onClick={onCancel} style={ruleBtnStyle}>Cancel</button>
      <button onClick={save} disabled={!text.trim()||saving} style={{ ...ruleBtnStyle,background:TH.blue,fontWeight:700,opacity:!text.trim()||saving?0.5:1 }}>{saving?'Saving…':'Save rule'}</button></div>
  </div>);
}
function RulePanel({ name,rule,onSave,onDelete }) {
  const [editing,setEditing] = useState(false); const [confirming,setConfirming] = useState(false); const [failed,setFailed] = useState(false);
  if (editing) return <RuleEditor name={name} value={rule} onCancel={() => setEditing(false)} onSave={async t => { const ok = await onSave(t); if(ok) setEditing(false); return ok; }} />;
  return (<div style={{ marginBottom:10,padding:'9px 10px',background:'#fff',borderRadius:8,border:`2px solid ${TH.border}` }}>
    <div style={{ fontSize:14,lineHeight:1.4,color:TH.text,whiteSpace:'pre-wrap',overflowWrap:'anywhere' }}>{rule}</div>
    {failed && <div role="alert" style={{ fontSize:12,color:TH.text,fontWeight:600,marginTop:6 }}>That didn't delete. Check your signal and try again.</div>}
    <div style={{ display:'flex',justifyContent:'flex-end',gap:8,marginTop:8 }}>
      {confirming ? (<>
        <button onClick={() => setConfirming(false)} style={ruleBtnStyle}>Keep</button>
        <button onClick={async () => { setFailed(false); if(!(await onDelete())) setFailed(true); }} style={{ ...ruleBtnStyle,background:TH.red }}>Yes, delete</button>
      </>) : (<>
        <button onClick={() => setConfirming(true)} style={ruleBtnStyle}>Delete</button>
        <button onClick={() => setEditing(true)} style={ruleBtnStyle}>Edit</button>
      </>)}</div>
  </div>);
}
// The discreet link in the bottom corner, shown only while there's no rule.
function AddRule({ name,open,onToggle,onSave }) {
  if (open) return <div style={{ marginTop:10 }}><RuleEditor name={name} onCancel={onToggle} onSave={onSave} /></div>;
  return (<div style={{ display:'flex',justifyContent:'flex-end',marginTop:6,marginBottom:-6 }}>
    <button onClick={onToggle} aria-label={`Add rule for ${name}`} style={{ minHeight:32,padding:'4px 2px',background:'none',border:'none',color:TH.textMuted,fontSize:11,fontWeight:500,fontFamily:'inherit',cursor:'pointer' }}>📌 Add rule</button></div>);
}
// Loads and saves the rules for one workout type; pass null when not needed.
// If loading fails, rules stays null and "Add rule" is hidden, so an existing
// rule that couldn't be loaded can't be overwritten by accident.
function useExerciseRules(bodyPart) {
  const [rules,setRules] = useState(null); // exercise name -> rule text
  const [openRules,setOpenRules] = useState({}); // exercise name -> rule panel (or add box) open
  useEffect(() => {
    setRules(null); setOpenRules({});
    if(!bodyPart) return;
    let stale = false;
    fetch(`/api/exercise-rules?bodyPart=${encodeURIComponent(bodyPart)}`).then(r => r.ok?r.json():Promise.reject()).then(docs => {
      if(stale) return;
      const map = {}; docs.forEach(d => { map[d.exercise] = d.rule; }); setRules(map);
    }).catch(() => {});
    return () => { stale = true; };
  }, [bodyPart]);
  async function sendRule(method,name,rule) {
    try { const r = await fetch('/api/exercise-rules',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart,exercise:name,rule})}); return r.ok; } catch(e) { return false; }
  }
  function closeRule(name) { setOpenRules(o => ({...o,[name]:false})); }
  async function saveRule(name,rule) {
    const ok = await sendRule('POST',name,rule);
    if(ok) { setRules(m => ({...m,[name]:rule})); closeRule(name); }
    return ok;
  }
  async function deleteRule(name) {
    const ok = await sendRule('DELETE',name);
    if(ok) { setRules(m => { const n={...m}; delete n[name]; return n; }); closeRule(name); }
    return ok;
  }
  return { rules,setRules,openRules,setOpenRules,saveRule,deleteRule };
}

// ─── CALENDAR GRID — supports trophy overlay ─────────────────────────────────
function CalendarGrid({ year,month,getCellStyle,onDayClick }) {
  const [today,setToday] = useState('');
  useEffect(() => { setToday(todayStr()); }, []);
  const days = getDaysInMonth(year,month);
  const leadOffset = getMondayOffset(year,month);
  const prevMonth = month===0?11:month-1;
  const prevYear = month===0?year-1:year;
  const prevMonthDays = getDaysInMonth(prevYear,prevMonth);
  const nextMonth = month===11?0:month+1;
  const nextYear = month===11?year+1:year;
  const trailOffset = (7 - ((leadOffset + days) % 7)) % 7;

  function renderCell(key,day,dateStr,clickable) {
    const s = getCellStyle(day,dateStr) || {}; const isSplit = !!s.splitBg;
    const isToday = today && dateStr === today;
    return (<div key={key} onClick={() => onDayClick(dateStr)}
      style={{ aspectRatio:'1',borderRadius:8,border:s.border||`2px solid ${TH.border}`,boxSizing:'border-box',background:isSplit?'transparent':(s.background||TH.card),display:'flex',alignItems:'center',justifyContent:'center',fontSize:13,color:s.color||TH.textMuted,fontWeight:s.fontWeight||600,cursor:'pointer',position:'relative',overflow:'hidden',opacity:clickable?1:0.45,boxShadow:isToday?TH.shadowXs:'none',transform:isToday?'translate(-1px,-1px)':'none',outline:isToday&&s.border?`2px solid ${TH.border}`:'none',outlineOffset:-2 }}>
      {isSplit && (<svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position:'absolute',inset:0,width:'100%',height:'100%' }}>
        <polygon points="0,0 100,0 0,100" fill={s.splitBg[0]} /><polygon points="100,0 100,100 0,100" fill={s.splitBg[1]} /></svg>)}
      {s.unfinished && <span aria-label="Not filled in yet" style={{ position:'absolute',top:3,right:3,width:9,height:9,borderRadius:'50%',background:'#fff',border:`2px solid ${TH.border}`,boxSizing:'border-box',zIndex:3 }} />}
      {s.overlayEmoji ? (
        <svg viewBox="0 0 100 100" style={{ position:'absolute',inset:0,width:'100%',height:'100%',zIndex:2 }}>
          <text x="50" y="52" textAnchor="middle" dominantBaseline="central" fontSize="88">{s.overlayEmoji}</text>
        </svg>
      ) : (
        <>
          <span style={{ position:'relative',zIndex:1,textShadow:'none' }}>{day}</span>
          {s.letter && <span style={{ position:'absolute',bottom:2,left:3,fontSize:8,fontWeight:700,color:s.color,opacity:0.85,zIndex:1,textShadow:'none' }}>{s.letter}</span>}
          {s.bottomLabel && <span style={{ position:'absolute',bottom:2,fontSize:8,fontWeight:600,color:s.color,opacity:0.85,zIndex:1 }}>{s.bottomLabel}</span>}
        </>
      )}
    </div>);
  }

  return (<div style={{ display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:6,marginBottom:'1.5rem',background:TH.card,border:`3px solid ${TH.border}`,borderRadius:TH.radius,boxShadow:TH.shadow,padding:12 }}>
    {['M','T','W','T','F','S','S'].map((d,i) => (<div key={i} style={{ textAlign:'center',fontSize:12,color:TH.text,paddingBottom:6,fontWeight:700 }}>{d}</div>))}
    {Array.from({ length:leadOffset }).map((_,i) => {
      const day = prevMonthDays - leadOffset + i + 1;
      const dateStr = toDateStr(prevYear,prevMonth,day);
      return renderCell(`e${i}`,day,dateStr,false);
    })}
    {Array.from({ length:days },(_,i) => i+1).map(day => {
      const dateStr = toDateStr(year,month,day);
      return renderCell(day,day,dateStr,true);
    })}
    {Array.from({ length:trailOffset }).map((_,i) => {
      const day = i+1;
      const dateStr = toDateStr(nextYear,nextMonth,day);
      return renderCell(`t${i}`,day,dateStr,false);
    })}
    </div>);
}

// ─── GYM CALENDAR ───────────────────────────────────────────────────────────
function GymCalendar({ year,month,externalLogs,onLogsChanged,onStartWorkout,initialDay }) {
  const [data,setData] = useState([]);
  const [dataFor,setDataFor] = useState(null); // which month `data` was loaded for
  const [logs,setLogs] = useState(null); // null until loaded
  const [drafts,setDrafts] = useState([]);
  const [saving,setSaving] = useState(false);
  const [saveFailed,setSaveFailed] = useState(false);
  const refreshId = useRef(0);
  const [modal,setModal] = useState(null);
  const [modalSlot,setModalSlot] = useState(null); // null = free choice (fresh day); 'primary'|'secondary' = restricted picker
  const [summaryModal,setSummaryModal] = useState(initialDay||null); // dateStr — shown when the day already has ≥1 session
  const [detailModal,setDetailModal] = useState(null);
  const [detailSlot,setDetailSlot] = useState('primary');
  const [form,setForm] = useState({ type:'L' });
  const [editSession,setEditSession] = useState(null);
  const [editing,setEditing] = useState(false);
  const [openNotes,setOpenNotes] = useState({}); // exercise index -> note box open (edit mode)
  const { rules,openRules,setOpenRules,saveRule,deleteRule } = useExerciseRules(editing&&editSession&&!['R','XT'].includes(editSession.workoutType)?editSession.workoutType:null);
  const [moveMode,setMoveMode] = useState(false);
  const [moveDate,setMoveDate] = useState('');

  useEffect(() => { refreshData(); }, [year,month]);

  // byDate[date] = { primary: entry|undefined, secondary: entry|undefined }
  const byDate = {};
  data.forEach(d => { const slot = d.slot||slotForType(d.type); if(!byDate[d.date]) byDate[d.date]={}; byDate[d.date][slot]=d; });
  const logByDate = {};
  // Until both have loaded, a logged day could look empty or unfinished, so
  // days can't be opened (picking a type would replace what's already there).
  const logsReady = !!(externalLogs||logs);
  const ready = logsReady && dataFor===`${year}-${month}`;
  (externalLogs||logs||[]).forEach(l => { const slot = l.sessionSlot||'primary'; if(!logByDate[l.date]) logByDate[l.date]={}; logByDate[l.date][slot]=l; });

  function refreshData() {
    const prevMonth0 = month===0?11:month-1; const prevYear = month===0?year-1:year;
    const nextMonth0 = month===11?0:month+1; const nextYear = month===11?year+1:year;
    const id = ++refreshId.current; const key = `${year}-${month}`;
    Promise.all([
      fetch(`/api/workouts?year=${year}&month=${month+1}`).then(r=>r.json()),
      fetch(`/api/workouts?year=${prevYear}&month=${prevMonth0+1}`).then(r=>r.json()),
      fetch(`/api/workouts?year=${nextYear}&month=${nextMonth0+1}`).then(r=>r.json()),
    ]).then(([cur,prev,next]) => { if(id!==refreshId.current) return; setData([...prev,...cur,...next]); setDataFor(key); });
    fetch('/api/exercise-log').then(r=>r.json()).then(setLogs);
    fetch('/api/exercise-draft').then(r=>r.json()).then(setDrafts);
    if (onLogsChanged) onLogsChanged();
  }

  // Tapping a type saves it to the day and goes straight into logging it.
  // Future days and Injured have nothing to log yet, so they're only saved.
  async function chooseType(type) {
    if (saving) return;
    const date = modal;
    setSaving(true); setSaveFailed(false);
    try {
      const res = await fetch('/api/workouts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date,type})});
      if (!res.ok) throw new Error('save failed');
    } catch(e) { setSaving(false); setSaveFailed(true); return; }
    setSaving(false);
    if (type!=='INJ' && date<=todayStr()) { onStartWorkout({date,type,slot:slotForType(type)}); return; }
    setModal(null); setModalSlot(null); setSummaryModal(null); refreshData();
  }
  async function markNoData(date,entry,slot) {
    await fetch('/api/exercise-log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date,workoutType:entry.type,sessionSlot:slot,noData:true,exercises:[]})});
    setSummaryModal(null); refreshData();
  }
  function isInProgress(dateStr,slot,type) { return drafts.some(d => isDraftFor(d,dateStr,slot,type) && draftHasContent(d)); }
  async function remove() {
    const slot = modalSlot || slotForType(form.type);
    await fetch('/api/workouts',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:modal,slot})});
    setModal(null); setModalSlot(null); setSummaryModal(null); refreshData();
  }

  async function moveWorkout(oldDate, newDate, slot) {
    const entry = byDate[oldDate]?.[slot]; const log = logByDate[oldDate]?.[slot];
    if (!entry) return;
    await fetch('/api/workouts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:newDate,type:entry.type})});
    if (log && !log.noData) { const newLog = {...log, date:newDate, sessionSlot:slot}; delete newLog._id; await fetch('/api/exercise-log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(newLog)}); }
    if (log && log.noData) { await fetch('/api/exercise-log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:newDate,workoutType:entry.type,sessionSlot:slot,noData:true,exercises:[]})}); }
    await fetch('/api/workouts',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:oldDate,slot})});
    setModal(null); setModalSlot(null); setSummaryModal(null); setDetailModal(null); setEditSession(null); setEditing(false); setMoveMode(false); setMoveDate(''); refreshData();
  }

  async function saveEditedSession() {
    if (!editSession) return;
    await fetch('/api/exercise-log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...editSession,noData:false})});
    setDetailModal(null); setEditSession(null); setEditing(false);
    refreshData();
  }
  async function removeSession() {
    if (!detailModal) return;
    await fetch('/api/workouts',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:detailModal,slot:detailSlot})});
    setDetailModal(null); setEditSession(null); setEditing(false); refreshData();
  }
  function openDay(dateStr) {
    if (!ready) return;
    const entries = byDate[dateStr] || {}; setSaveFailed(false);
    if (!entries.primary && !entries.secondary) {
      setForm({type:orderedWorkoutTypes(data,dateStr)[0].key}); setModalSlot(null); setModal(dateStr); setMoveMode(false); setMoveDate('');
      return;
    }
    // A day whose only workout is part-finished goes straight back into it
    const slots = ['primary','secondary'].filter(k => entries[k]);
    if (slots.length===1 && !logByDate[dateStr]?.[slots[0]] && isInProgress(dateStr,slots[0],entries[slots[0]].type)) {
      onStartWorkout({date:dateStr,type:entries[slots[0]].type,slot:slots[0]});
      return;
    }
    setSummaryModal(dateStr);
  }
  function openTypePicker(dateStr, slot, defaultType) {
    setSaveFailed(false);
    setForm({type:defaultType}); setModalSlot(slot); setModal(dateStr); setSummaryModal(null); setMoveMode(false); setMoveDate('');
  }
  function openDetailForSlot(dateStr, slot, edit) {
    const log = logByDate[dateStr]?.[slot];
    if (!log) return;
    setEditSession(JSON.parse(JSON.stringify(log))); setDetailSlot(slot); setDetailModal(dateStr);
    setSummaryModal(null); setMoveMode(false); setMoveDate('');
    if (edit) startEditing(); else setEditing(false);
  }
  function updateEditSet(exIdx,setIdx,field,value) { setEditSession(prev => ({...prev,exercises:prev.exercises.map((ex,i) => i!==exIdx?ex:{...ex,sets:ex.sets.map((s,j) => j!==setIdx?s:{...s,[field]:value})})})); }
  function addEditSet(exIdx) { setEditSession(prev => ({...prev,exercises:prev.exercises.map((ex,i) => i!==exIdx?ex:{...ex,sets:[...ex.sets,{weight:'',reps:''}]})})); }
  function updateEditNote(exIdx,note) { setEditSession(prev => ({...prev,exercises:prev.exercises.map((ex,i) => i!==exIdx?ex:{...ex,note})})); }
  function startEditing() { setOpenNotes({}); setEditSession(prev => ({...prev,exercises:(prev.exercises||[]).map(ex => ({...ex,sets:(!ex.sets||ex.sets.length<3)?[...(ex.sets||[]),...Array.from({length:3-(ex.sets||[]).length},()=>({weight:'',reps:''}))]:ex.sets}))})); setEditing(true); }
  function closeModal() { setModal(null); setModalSlot(null); setMoveMode(false); setMoveDate(''); }
  function closeSummaryModal() { setSummaryModal(null); }
  function closeDetailModal() { setDetailModal(null); setEditSession(null); setEditing(false); setMoveMode(false); setMoveDate(''); }

  const GYM_LABEL_KEYS = ['L','B','C','D','INJ'];

  return (<div>
    <CalendarGrid year={year} month={month}
      getCellStyle={(day,dateStr) => {
        const entries = byDate[dateStr] || {};
        const primary = entries.primary; const secondary = entries.secondary;
        // Gym is closed every Christmas Day
        if (!primary && !secondary) return {border:`2px solid ${TH.borderSoft}`,color:TH.textMuted,borderRadius:TH.radiusSm,overlayEmoji:dateStr.endsWith('-12-25')?'🎅':null};
        const dayLogs = logByDate[dateStr] || {};
        const unfinished = logsReady && dateStr<=todayStr() && ['primary','secondary'].some(k => entries[k] && entries[k].type!=='INJ' && !dayLogs[k]);
        const isAM = !!(dayLogs.primary?.am || dayLogs.secondary?.am);
        if (primary && secondary) {
          const wtP = WORKOUT_TYPES.find(w => w.key===primary.type);
          const wtS = WORKOUT_TYPES.find(w => w.key===secondary.type);
          return {splitBg:[wtP?.color||'#888',wtS?.color||'#888'],color:'#111111',borderRadius:TH.radiusSm,fontWeight:600,letter:`${primary.type}/${secondary.type}`,overlayEmoji:isAM?'🏅':null,unfinished};
        }
        const entry = primary||secondary;
        const wt = WORKOUT_TYPES.find(w => w.key===entry.type);
        const overlayEmoji = wt?.emoji || (isAM ? '🏅' : null);
        return {background:wt?.color||'#888',color:wt?.textColor||'#fff',borderRadius:TH.radiusSm,fontWeight:600,letter:entry.type,overlayEmoji,unfinished};
      }}
      onDayClick={dateStr => openDay(dateStr)}
    />
    <div style={{ display:'flex',flexWrap:'wrap',gap:8,marginBottom:'1.5rem' }}>
      {WORKOUT_TYPES.map(w => (<div key={w.key} style={{ display:'flex',alignItems:'center',gap:6,fontSize:12,color:TH.textSec,background:TH.card,border:`2px solid ${TH.border}`,borderRadius:8,padding:'4px 8px',fontWeight:500 }}>
        {w.emoji ? <span style={{ fontSize:14,lineHeight:1 }}>{w.emoji}</span> : <div style={{ width:12,height:12,borderRadius:3,background:w.color,border:`2px solid ${TH.border}` }} />}
        <span style={{ fontWeight:700,color:TH.text }}>{w.key}</span> {w.label}</div>))}
      <div style={{ display:'flex',alignItems:'center',gap:6,fontSize:12,color:TH.textSec,background:TH.card,border:`2px solid ${TH.border}`,borderRadius:8,padding:'4px 8px',fontWeight:500 }}><span>🏅</span> AM session</div>
    </div>

    {/* Day summary — shown when a day already has one or both sessions */}
    {summaryModal && ready && (<Modal title={`${fmtDate(summaryModal)}`} onClose={closeSummaryModal}>
      <div style={{ display:'flex',flexDirection:'column',gap:14 }}>
        {['primary','secondary'].map(slot => {
          const entry = byDate[summaryModal]?.[slot];
          const log = logByDate[summaryModal]?.[slot];
          const otherEntry = byDate[summaryModal]?.[slot==='primary'?'secondary':'primary'];
          if (!entry) {
            const canAdd = slot==='secondary' ? (otherEntry && otherEntry.type!=='INJ') : (otherEntry && CARDIO_KEYS.includes(otherEntry.type));
            if (!canAdd) return null;
            return (<button key={slot} onClick={() => openTypePicker(summaryModal, slot, slot==='primary'?orderedWorkoutTypes(data,summaryModal)[0].key:'R')}
              style={{ fontSize:13,color:TH.cyan,background:'#fff',border:`2px dashed ${TH.borderMed}`,borderRadius:TH.radiusSm,padding:'12px',cursor:'pointer',fontFamily:'inherit',fontWeight:600 }}>
              + Add {slot==='primary'?'weights':'cardio'} session
            </button>);
          }
          const wt = WORKOUT_TYPES.find(w => w.key===entry.type);
          const isRowingType = entry.type==='R'; const isXTType = entry.type==='XT';
          return (<div key={slot} style={{ background:TH.card,border:`2px solid ${TH.border}`,borderRadius:TH.radiusSm,padding:'12px' }}>
            <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:8 }}>
              <span style={{ background:wt?.color,color:wt?.textColor,border:`2px solid ${TH.border}`,borderRadius:8,fontSize:12,fontWeight:700,padding:'5px 12px' }}>{wt?.emoji||entry.type}</span>
              <span style={{ fontWeight:700,fontSize:14,color:TH.text }}>{wt?.label}</span>
              {log?.am && <span style={{ fontSize:15 }}>🏅</span>}
            </div>
            {!log && (<>
              {entry.type!=='INJ' && (<>
                <div style={{ fontSize:13,color:TH.textMuted,marginBottom:10 }}>{isInProgress(summaryModal,slot,entry.type)?'Part-finished':summaryModal>todayStr()?'Planned':'Not filled in yet'}</div>
                <div style={{ display:'flex',gap:8,marginBottom:8 }}>
                  <Btn onClick={() => onStartWorkout({date:summaryModal,type:entry.type,slot})} style={{ flex:1,padding:'8px',fontSize:13 }}>{isInProgress(summaryModal,slot,entry.type)?'Carry on':'Start'}</Btn>
                  <Btn onClick={() => markNoData(summaryModal,entry,slot)} variant="secondary" style={{ flex:1,padding:'8px',fontSize:13 }}>No data</Btn>
                </div>
              </>)}
              <div style={{ display:'flex',gap:8 }}>
                <Btn onClick={() => openTypePicker(summaryModal, slot, entry.type)} variant="secondary" style={{ flex:1,padding:'8px',fontSize:13 }}>Change type</Btn>
                <Btn onClick={async () => { await fetch('/api/workouts',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:summaryModal,slot})}); setSummaryModal(null); refreshData(); }} variant="danger" style={{ flex:1,padding:'8px',fontSize:13 }}>Remove</Btn>
              </div>
            </>)}
            {log && log.noData && (<>
              <div style={{ fontSize:13,color:TH.textMuted,marginBottom:10 }}>Marked as no data</div>
              <Btn onClick={async () => { await fetch('/api/workouts',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:summaryModal,slot})}); setSummaryModal(null); refreshData(); }} variant="danger" style={{ padding:'8px',fontSize:13 }}>Remove entry</Btn>
            </>)}
            {log && !log.noData && (<>
              {isRowingType && <div style={{ fontSize:13,color:TH.textSec,marginBottom:8 }}>{log.am ? 'AM session' : 'Session logged'}</div>}
              {isXTType && <div style={{ fontSize:13,color:TH.textSec,marginBottom:8 }}>{log.xtDuration?`${log.xtDuration} min`:'Session logged'}{log.xtCalories?` • ${log.xtCalories} kcal`:''}</div>}
              {!isRowingType && !isXTType && (log.exercises||[]).filter(ex => (ex.sets||[]).some(s=>s.reps||s.weight)).length>0 && (
                <div style={{ fontSize:12,color:TH.textMuted,marginBottom:8 }}>{(log.exercises||[]).filter(ex => (ex.sets||[]).some(s=>s.reps||s.weight)).length} exercise(s) logged</div>
              )}
              <div style={{ display:'flex',gap:8 }}>
                <Btn onClick={() => openDetailForSlot(summaryModal, slot, false)} variant="secondary" style={{ flex:1,padding:'8px',fontSize:13 }}>View</Btn>
                <Btn onClick={() => openDetailForSlot(summaryModal, slot, true)} style={{ flex:1,padding:'8px',fontSize:13 }}>Edit</Btn>
              </div>
            </>)}
          </div>);
        })}
      </div>
    </Modal>)}

    {modal && (<Modal title={`${modalSlot==='secondary'?'Add cardio session':modalSlot==='primary'?'Add weights session':'Log workout'} — ${fmtDate(modal)}`} onClose={closeModal}>
      <div style={{ display:'flex',flexDirection:'column',gap:12 }}>
        {!moveMode ? (<>
          <div>
            <label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:8,fontWeight:500 }}>Workout type</label>
            <div style={{ display:'flex',flexDirection:'column',gap:8 }}>
              {orderedWorkoutTypes(data,modal).filter(w => !modalSlot || (modalSlot==='primary' ? GYM_LABEL_KEYS.includes(w.key) : CARDIO_KEYS.includes(w.key))).map(w => (<button key={w.key} onClick={() => chooseType(w.key)} disabled={saving}
                style={{ display:'flex',alignItems:'center',gap:10,padding:'10px 14px',borderRadius:TH.radiusSm,border:`2px solid ${TH.border}`,background:byDate[modal]?.[modalSlot]?.type===w.key?w.color:TH.card,opacity:saving?0.5:1,textAlign:'left',cursor:'pointer',fontFamily:'inherit',boxShadow:TH.shadowXs }}>
                <span style={{ width:30,height:30,borderRadius:8,background:w.color,border:`2px solid ${TH.border}`,boxSizing:'border-box',display:'flex',alignItems:'center',justifyContent:'center',color:w.textColor,fontSize:w.emoji?16:12,fontWeight:700,flexShrink:0 }}>{w.emoji||w.key}</span>
                <span style={{ fontSize:14,color:TH.text,fontWeight:600 }}>{w.label}</span>
              </button>))}
            </div>
          </div>
          {saveFailed && <div role="alert" style={{ fontSize:13,color:TH.text,background:TH.red,border:`2px solid ${TH.border}`,borderRadius:8,padding:'8px 12px' }}>That didn't save. Check your connection and tap it again.</div>}
          {modalSlot && byDate[modal]?.[modalSlot] && (<>
            <Btn onClick={() => {setMoveMode(true);setMoveDate(modal);}} variant="secondary">Move to different date</Btn>
            <Btn onClick={remove} variant="danger">Remove entry</Btn>
          </>)}
        </>) : (<>
          <div>
            <label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:8,fontWeight:500 }}>Move workout to new date</label>
            <input type="date" value={moveDate} onChange={e => setMoveDate(e.target.value)} style={{ width:'100%',padding:'11px 12px',borderRadius:TH.radiusSm,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:16,fontFamily:'inherit',boxShadow:TH.glow }} />
            {moveDate && moveDate!==modal && (<div style={{ fontSize:12,color:TH.textSec,marginTop:8 }}>
              Moving from {fmtDate(modal)} to {fmtDate(moveDate)}
              {logByDate[modal]?.[modalSlot||slotForType(form.type)] && !logByDate[modal][modalSlot||slotForType(form.type)].noData && <div style={{ color:TH.cyan,marginTop:4 }}>Session data will also be moved</div>}
            </div>)}
          </div>
          <Btn onClick={() => {if(moveDate&&moveDate!==modal)moveWorkout(modal,moveDate,modalSlot||slotForType(form.type));}} style={{ opacity:moveDate&&moveDate!==modal?1:0.4 }}>Confirm move</Btn>
          <Btn onClick={() => setMoveMode(false)} variant="secondary">Cancel</Btn>
        </>)}
      </div>
    </Modal>)}
    {detailModal && editSession && (<Modal title={`Session — ${fmtDate(detailModal)}`} onClose={closeDetailModal}>
      {(() => {
        const wt = WORKOUT_TYPES.find(w => w.key===editSession.workoutType);
        const isRowingType = editSession.workoutType==='R';
        const isXTType = editSession.workoutType==='XT';
        return (<div style={{ display:'flex',flexDirection:'column',gap:10 }}>
          <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:2 }}>
            <span style={{ background:wt?.color,color:wt?.textColor,border:`2px solid ${TH.border}`,borderRadius:8,fontSize:12,fontWeight:700,padding:'5px 12px' }}>{wt?.emoji||editSession.workoutType}</span>
            <span style={{ fontWeight:700,fontSize:15,fontFamily:TH.heading,color:TH.text }}>{wt?.label}</span>
            {editSession.am && <span style={{ fontSize:16 }}>🏅</span>}
          </div>
          {!editing && !moveMode ? (<>
            {isRowingType && <div style={{ fontSize:14,color:TH.textSec,padding:'6px 0' }}>{editSession.am ? '🏅 AM session' : 'No AM data'}</div>}
            {isXTType && <div style={{ fontSize:14,color:TH.textSec,padding:'6px 0' }}>{editSession.xtDuration?`${editSession.xtDuration} min`:'No duration logged'}{editSession.xtCalories?` • ${editSession.xtCalories} kcal`:''}</div>}
            {!isRowingType && !isXTType && (editSession.exercises||[]).map((ex,exIdx) => {
              const filledSets = (ex.sets||[]).filter(s=>s.reps||s.weight); if(filledSets.length===0 && !hasNote(ex)) return null;
              return (<div key={exIdx} style={{ padding:'8px 0',borderBottom:`2px solid ${TH.borderSoft}` }}>
                <div style={{ fontWeight:600,fontSize:13,color:TH.text,marginBottom:5 }}>{ex.name}</div>
                <div style={{ display:'flex',flexWrap:'wrap',gap:6 }}>{filledSets.map((s,i) => <span key={i} style={{ background:TH.cardAlt,borderRadius:6,padding:'4px 10px',fontSize:12,color:TH.textSec,border:`2px solid ${TH.border}` }}>{s.reps} x {s.weight}kg</span>)}</div>
                {hasNote(ex) && <NoteReveal name={ex.name} note={ex.note} />}
              </div>);
            })}
            {editSession.sessionNotes && (<div style={{ padding:'8px 0',borderTop:`2px solid ${TH.borderSoft}`,marginTop:2 }}>
              <div style={{ fontSize:11,color:TH.textMuted,marginBottom:3 }}>Notes</div>
              <div style={{ fontSize:13,color:TH.textSec }}>{editSession.sessionNotes}</div></div>)}
            <Btn onClick={startEditing} variant="secondary" style={{ marginTop:4 }}>Edit session</Btn>
            <Btn onClick={() => {setMoveMode(true);setMoveDate(detailModal);}} variant="secondary">Move to different date</Btn>
            <Btn onClick={removeSession} variant="danger">Remove session</Btn>
          </>) : moveMode ? (<>
            <div>
              <label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:8,fontWeight:500 }}>Move workout to new date</label>
              <input type="date" value={moveDate} onChange={e => setMoveDate(e.target.value)} style={{ width:'100%',padding:'11px 12px',borderRadius:TH.radiusSm,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:16,fontFamily:'inherit',boxShadow:TH.glow }} />
              {moveDate && moveDate!==detailModal && (<div style={{ fontSize:12,color:TH.textSec,marginTop:8 }}>
                Moving from {fmtDate(detailModal)} to {fmtDate(moveDate)}
                <div style={{ color:TH.cyan,marginTop:4 }}>Session data will also be moved</div>
              </div>)}
            </div>
            <Btn onClick={() => {if(moveDate&&moveDate!==detailModal)moveWorkout(detailModal,moveDate,detailSlot);}} style={{ opacity:moveDate&&moveDate!==detailModal?1:0.4 }}>Confirm move</Btn>
            <Btn onClick={() => setMoveMode(false)} variant="secondary">Cancel</Btn>
          </>) : (<>
            {isRowingType && (
              <div style={{ padding:'12px',background:TH.cardAlt,borderRadius:TH.radiusSm,border:`2px solid ${TH.border}` }}>
                <label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:8,fontWeight:500 }}>AM session?</label>
                <button onClick={() => setEditSession(prev => ({...prev,am:!prev.am}))}
                  style={{ display:'flex',alignItems:'center',gap:10,width:'100%',padding:'12px 14px',borderRadius:TH.radiusSm,border:`2px solid ${TH.border}`,background:editSession.am?TH.yellow:TH.input,cursor:'pointer',fontFamily:'inherit',transition:'all 150ms ease' }}>
                  <span style={{ fontSize:22 }}>{editSession.am?'🏅':'⬜'}</span>
                  <span style={{ fontSize:14,color:editSession.am?TH.text:TH.textMuted,fontWeight:editSession.am?600:400 }}>{editSession.am?'Yes — AM session':'No AM session'}</span>
                </button>
              </div>
            )}
            {isXTType && (
              <div style={{ padding:'12px',background:TH.cardAlt,borderRadius:TH.radiusSm,border:`2px solid ${TH.border}`,display:'flex',flexDirection:'column',gap:10 }}>
                <div><label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:6,fontWeight:500 }}>Duration (minutes)</label>
                  <input type="number" value={editSession.xtDuration||''} onChange={e => setEditSession(prev => ({...prev,xtDuration:e.target.value}))} style={{ ...inputStyle,width:'100%' }} /></div>
                <div><label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:6,fontWeight:500 }}>Calories burned</label>
                  <input type="number" value={editSession.xtCalories||''} onChange={e => setEditSession(prev => ({...prev,xtCalories:e.target.value}))} style={{ ...inputStyle,width:'100%' }} /></div>
              </div>
            )}
            {!isRowingType && !isXTType && (editSession.exercises||[]).map((ex,exIdx) => {
              const rule = rules&&rules[ex.name]; const ruleOpen = !!openRules[ex.name];
              const toggleRule = () => setOpenRules(o => ({...o,[ex.name]:!o[ex.name]}));
              return (<div key={exIdx} style={{ padding:'8px 0',borderBottom:`2px solid ${TH.borderSoft}` }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,marginBottom:8 }}>
                <span style={{ fontWeight:600,fontSize:13,color:TH.text,minWidth:0,flex:1 }}>{ex.name}</span>
                {rule && <RuleButton name={ex.name} open={ruleOpen} onClick={toggleRule} />}
                <NoteButton name={ex.name} filled={hasNote(ex)} open={!!openNotes[exIdx]} onClick={() => setOpenNotes(o => ({...o,[exIdx]:!o[exIdx]}))} /></div>
              {rule && ruleOpen && <RulePanel name={ex.name} rule={rule} onSave={t => saveRule(ex.name,t)} onDelete={() => deleteRule(ex.name)} />}
              {openNotes[exIdx] && <NoteEditor name={ex.name} value={ex.note} onChange={v => updateEditNote(exIdx,v)} />}
              {ex.sets.map((set,setIdx) => (<div key={setIdx} style={{ display:'flex',alignItems:'center',gap:6,marginBottom:5 }}>
                <span style={{ fontSize:11,color:TH.textMuted,width:22,flexShrink:0 }}>S{setIdx+1}</span>
                <input type="number" value={set.weight} onChange={e => updateEditSet(exIdx,setIdx,'weight',e.target.value)} style={{ width:52,padding:'5px 4px',borderRadius:8,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:13,textAlign:'center',fontFamily:'inherit',boxShadow:TH.glow }} />
                <span style={{ fontSize:11,color:TH.textMuted }}>kg x</span>
                <input type="number" value={set.reps} onChange={e => updateEditSet(exIdx,setIdx,'reps',e.target.value)} style={{ width:44,padding:'5px 4px',borderRadius:8,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:13,textAlign:'center',fontFamily:'inherit',boxShadow:TH.glow }} />
                <span style={{ fontSize:11,color:TH.textMuted }}>reps</span>
              </div>))}
              <button onClick={() => addEditSet(exIdx)} style={{ fontSize:11,color:TH.textMuted,background:'none',border:`2px dashed ${TH.borderMed}`,borderRadius:8,padding:'5px 10px',cursor:'pointer',width:'100%',marginTop:3,fontFamily:'inherit' }}>+ Add set</button>
              {rules && !rule && <div style={{ marginBottom:6 }}><AddRule name={ex.name} open={ruleOpen} onToggle={toggleRule} onSave={t => saveRule(ex.name,t)} /></div>}
            </div>);})}
            {!isRowingType && editSession.sessionNotes!==undefined && (<div><div style={{ fontSize:11,color:TH.textMuted,marginBottom:3 }}>Notes</div>
              <textarea value={editSession.sessionNotes||''} onChange={e => setEditSession(prev => ({...prev,sessionNotes:e.target.value}))} rows={2} style={{ width:'100%',padding:'8px',borderRadius:10,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:13,fontFamily:'inherit',resize:'vertical',boxShadow:TH.glow }} /></div>)}
            {!isRowingType && (
              <div style={{ display:'flex',alignItems:'center',gap:10,padding:'10px 12px',background:TH.cardAlt,borderRadius:TH.radiusSm,border:`2px solid ${TH.border}` }}>
                <button onClick={() => setEditSession(prev => ({...prev,am:!prev.am}))}
                  style={{ display:'flex',alignItems:'center',gap:8,background:'none',border:'none',cursor:'pointer',padding:0,fontFamily:'inherit' }}>
                  <span style={{ fontSize:20 }}>{editSession.am?'🏅':'⬜'}</span>
                  <span style={{ fontSize:13,color:editSession.am?TH.text:TH.textMuted,fontWeight:editSession.am?600:400 }}>AM session</span>
                </button>
              </div>
            )}
            <Btn onClick={saveEditedSession}>Save changes</Btn>
            <Btn onClick={() => setEditing(false)} variant="secondary">Cancel</Btn>
          </>)}
        </div>);
      })()}
    </Modal>)}
  </div>);
}

// ─── GYM LOG ────────────────────────────────────────────────────────────────
// True if at least one set of the exercise has a weight or reps entered.
function exerciseHasData(ex) { return (ex.sets||[]).some(s => (s.weight && s.weight!=='') || (s.reps && s.reps!=='')); }
// Sorts an inactive list so the most recently done exercise is at the top.
// "Last done" is worked out from the exercise log (latest session for this
// workout type where the exercise had data). Never-done exercises go last.
function sortInactiveByLastDone(list,logs,type) {
  const last = {};
  (logs||[]).forEach(l => {
    if(l.workoutType!==type || l.noData) return;
    (l.exercises||[]).forEach(ex => { if(!exerciseHasData(ex)) return; if(!last[ex.name] || l.date>last[ex.name]) last[ex.name]=l.date; });
  });
  return (list||[]).map(i => ({...i,lastDone:last[i.exercise]||null})).sort((a,b) => (b.lastDone||'').localeCompare(a.lastDone||''));
}
function isDraftFor(d,date,slot,type) { return d.date===date && (d.sessionSlot||'primary')===slot && (!d.workoutType || d.workoutType===type); }
// True only if something was actually entered in the draft
function draftHasContent(d) { return !!(d && ((d.exercises||[]).some(ex => exerciseHasData(ex) || hasNote(ex)) || d.sessionNotes || d.am || d.rowingValue || d.xtDuration || d.xtCalories)); }

// Logs one workout, opened from the calendar. onExit(dateStr?) returns to the
// calendar, reopening that day's pop-up if a date is passed.
function GymLog({ workout,onExit }) {
  const [logged,setLogged] = useState([]); const [drafts,setDrafts] = useState([]);
  const [session,setSession] = useState(null); const [inactive,setInactive] = useState({}); const [exerciseOrder,setExerciseOrder] = useState({});
  const [customExercises,setCustomExercises] = useState({});
  const [loaded,setLoaded] = useState(false); const [failed,setFailed] = useState(false); const opened = useRef(false);
  useEffect(() => { window.scrollTo(0,0); loadAll().then(() => setLoaded(true)).catch(() => setFailed(true)); }, []);
  useEffect(() => { if(!loaded||opened.current) return; opened.current=true; openSession(workout).catch(() => setFailed(true)); }, [loaded]);
  async function loadAll() {
    const [lRes,dRes,iRes,oRes,cRes] = await Promise.all([fetch('/api/exercise-log'),fetch('/api/exercise-draft'),fetch('/api/inactive-exercises'),fetch('/api/exercise-order'),fetch('/api/custom-exercises')]);
    const [l,d,i,o,c] = await Promise.all([lRes.json(),dRes.json(),iRes.json(),oRes.json(),cRes.json()]);
    setLogged(l); setDrafts(d);
    const iMap = {}; i.forEach(x => { if(!iMap[x.bodyPart]) iMap[x.bodyPart]=[]; iMap[x.bodyPart].push(x); }); setInactive(iMap);
    const oMap = {}; o.forEach(x => { oMap[x.bodyPart] = x.exercises; }); setExerciseOrder(oMap);
    const cMap = {}; c.forEach(x => { if(!cMap[x.bodyPart]) cMap[x.bodyPart]=[]; cMap[x.bodyPart].push(x); }); setCustomExercises(cMap);
  }
  // Opening a weights session builds the exercise list from your LAST logged
  // session of the same type: exercises you did then are active; everything
  // else (not done last time) goes into Inactive. Any done exercise sitting in
  // Inactive is taken out. This runs on open, so it also works for sessions
  // logged before this feature existed, and for sessions edited afterwards.
  // If there's no previous session with data, nothing is moved.
  async function syncInactiveFromLastSession(type,excludeDate,allExercises) {
    const current = inactive[type]||[];
    const lastLog = logged
      .filter(l => l.workoutType===type && !l.noData && l.date!==excludeDate && (l.exercises||[]).some(exerciseHasData))
      .sort((a,b) => b.date.localeCompare(a.date))[0];
    if (!lastLog) return { inactiveNames: current.map(i => i.exercise), doneNames: null };
    const doneNames = lastLog.exercises.filter(exerciseHasData).map(e => e.name);
    const toAdd = allExercises.filter(n => !doneNames.includes(n) && !current.some(i => i.exercise===n));
    const toRemove = current.filter(i => !i.deleted && doneNames.includes(i.exercise));
    await Promise.all([
      ...toAdd.map(exercise => fetch('/api/inactive-exercises',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart:type,exercise})})),
      ...toRemove.map(i => fetch('/api/inactive-exercises',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:i._id})})),
    ]);
    const removedIds = new Set(toRemove.map(i => String(i._id)));
    const inactiveNames = [...current.filter(i => !removedIds.has(String(i._id))).map(i => i.exercise), ...toAdd];
    return { inactiveNames, doneNames };
  }
  async function openSession(workout) {
    const slot = workout.slot||slotForType(workout.type);
    const draft = drafts.find(d => isDraftFor(d,workout.date,slot,workout.type));
    // Resume a draft only if something was actually entered in it; an empty
    // draft is rebuilt so it picks up the latest exercise rotation.
    if (draftHasContent(draft)) { setSession(draft); return; }
    const wt = WORKOUT_TYPES.find(w => w.key===workout.type);
    const savedOrder = exerciseOrder[workout.type]; const defaultList = DEFAULT_EXERCISES[workout.type]||[];
    const customList = (customExercises[workout.type]||[]).map(c => c.exercise);
    const allExercises = [...defaultList, ...customList.filter(e => !defaultList.includes(e))];
    let orderedList; if(savedOrder){const extras=allExercises.filter(ex=>!savedOrder.includes(ex));orderedList=[...savedOrder,...extras];}else{orderedList=allExercises;}
    const isCardio = workout.type==='R' || workout.type==='XT';
    let inactiveNames = (inactive[workout.type]||[]).map(i => i.exercise); let doneNames = null;
    if (!isCardio) ({ inactiveNames, doneNames } = await syncInactiveFromLastSession(workout.type,workout.date,allExercises));
    let activeExercises = orderedList.filter(ex => !inactiveNames.includes(ex));
    // Safety: include anything done last time that isn't in the known list.
    if (doneNames) doneNames.forEach(n => { if(!activeExercises.includes(n) && !inactiveNames.includes(n)) activeExercises.push(n); });
    await loadAll();
    setSession({date:workout.date,workoutType:workout.type,workoutLabel:wt?.label||workout.type,sessionSlot:slot,am:false,exercises:activeExercises.map(name=>({name,sets:[{weight:'',reps:''},{weight:'',reps:''},{weight:'',reps:''}]}))});
  }
  async function saveSession(sessionData,complete,reopenDay) {
    if(complete){
      await fetch('/api/exercise-log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...sessionData,noData:false})});
      await fetch('/api/exercise-draft',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:sessionData.date,sessionSlot:sessionData.sessionSlot||'primary'})});
    } else { await fetch('/api/exercise-draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sessionData)}); }
    onExit(reopenDay?sessionData.date:null);
  }
  async function moveToInactive(bodyPart,exercise) { await fetch('/api/inactive-exercises',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart,exercise})}); loadAll(); }
  async function deleteInactive(id) { await fetch('/api/inactive-exercises',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,permanent:true})}); loadAll(); }
  async function deleteCustomExercise(customId) { await fetch('/api/custom-exercises',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:customId})}); loadAll(); }

  // Rename an inactive exercise. If it's one of Chris's own custom exercises, the
  // custom_exercises doc is renamed alongside it so everything stays in sync.
  // If it's a hardcoded default (e.g. "Squats"), the ORIGINAL default name is
  // re-blocked under a fresh inactive record (so the old default doesn't silently
  // reappear) and the new name is registered as a custom exercise going forward.
  async function renameInactive(item,newName) {
    const trimmed = (newName||'').trim();
    if(!trimmed || trimmed===item.exercise) return;
    const bodyPart = item.bodyPart;
    const isCustom = (customExercises[bodyPart]||[]).some(c => c.exercise===item.exercise);
    if (isCustom) {
      const customDoc = (customExercises[bodyPart]||[]).find(c => c.exercise===item.exercise);
      await fetch('/api/custom-exercises',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:customDoc._id,exercise:trimmed})});
      await fetch('/api/inactive-exercises',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item._id,exercise:trimmed})});
    } else {
      await fetch('/api/inactive-exercises',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item._id,exercise:trimmed})});
      await fetch('/api/custom-exercises',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart,exercise:trimmed})});
      await fetch('/api/inactive-exercises',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart,exercise:item.exercise})});
    }
    await fetch('/api/exercise-rules',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart,exercise:item.exercise,newExercise:trimmed})});
    loadAll();
  }
  // Permanently delete an inactive exercise.
  // - Custom exercise (one Chris added himself): fully erased from both
  //   collections — nothing left behind.
  // - Hardcoded default (lives in DEFAULT_EXERCISES in code, not the database):
  //   there's no database row to erase, so instead its inactive record is
  //   flagged "deleted". It stays permanently blocked (so it can never silently
  //   reappear) but drops out of the Inactive exercises list — there's no
  //   "Add back" for it afterwards, matching the "No Data" no-undo rule.
  async function deleteInactiveExercise(item) {
    const bodyPart = item.bodyPart;
    const customDoc = (customExercises[bodyPart]||[]).find(c => c.exercise===item.exercise);
    await fetch('/api/exercise-rules',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart,exercise:item.exercise})});
    if (customDoc) {
      await deleteInactive(item._id);
      await deleteCustomExercise(customDoc._id);
    } else {
      await fetch('/api/inactive-exercises',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item._id,deleted:true})});
      loadAll();
    }
  }

  if(session){return <SessionLogger session={session} onSave={saveSession} onMoveInactive={moveToInactive} onRenameInactive={renameInactive} onDeleteInactive={deleteInactiveExercise} inactive={inactive} allLogs={logged} customExercises={customExercises} onCustomExerciseAdded={loadAll} />;}
  return (<div style={{ textAlign:'center',padding:'2.5rem 1rem',color:TH.textMuted,fontSize:14 }}>
    {failed ? <><div style={{ marginBottom:14 }}>Couldn't open this workout. Check your connection and try again.</div><Btn onClick={() => onExit()} variant="secondary">Back to calendar</Btn></> : 'Opening workout…'}
  </div>);
}

// ─── SESSION LOGGER ──────────────────────────────────────────────────────────
function SessionLogger({ session,onSave,onMoveInactive,onRenameInactive,onDeleteInactive,inactive,allLogs,customExercises,onCustomExerciseAdded }) {
  const [exercises,setExercises] = useState(session.exercises||[]);
  const [am,setAm] = useState(session.am||false);
  const [showInactive,setShowInactive] = useState(false);
  const [renamingId,setRenamingId] = useState(null);
  const [renameValue,setRenameValue] = useState('');
  const [previousData,setPreviousData] = useState({});
  const [pastNotes,setPastNotes] = useState({}); // exercise name -> [{date,note}] newest first
  const [openNotes,setOpenNotes] = useState({}); // exercise name -> note box open
  const [showAddExercise,setShowAddExercise] = useState(false);
  const [newExerciseName,setNewExerciseName] = useState('');
  const [addingExercise,setAddingExercise] = useState(false);
  const wt = WORKOUT_TYPES.find(w => w.key===session.workoutType);
  const isRowingType = session.workoutType==='R';
  const isXTType = session.workoutType==='XT';
  const isCardioType = isRowingType || isXTType;
  const { rules,setRules,openRules,setOpenRules,saveRule,deleteRule } = useExerciseRules(isCardioType?null:session.workoutType);
  const [rowingType,setRowingType] = useState(session.rowingType||'time');
  const [rowingValue,setRowingValue] = useState(session.rowingValue||'');
  const [xtDuration,setXtDuration] = useState(session.xtDuration||'');
  const [xtCalories,setXtCalories] = useState(session.xtCalories||'');
  const [sessionNotes,setSessionNotes] = useState(session.sessionNotes||'');

  useEffect(() => {
    if(!allLogs||isCardioType) return;
    const sameBPLogs = allLogs.filter(l => l.workoutType===session.workoutType&&!l.noData&&l.date!==session.date).sort((a,b) => b.date.localeCompare(a.date));
    const prevMap = {};
    sameBPLogs.forEach(log => {
      (log.exercises||[]).forEach(ex => {
        if(prevMap[ex.name]) return;
        const hasData = (ex.sets||[]).some(s => s.reps || s.weight);
        if(!hasData) return;
        prevMap[ex.name] = { sets: ex.sets, date: log.date };
      });
    });
    setPreviousData(prevMap);
    const notesMap = {};
    sameBPLogs.filter(l => l.date<session.date).forEach(log => {
      (log.exercises||[]).forEach(ex => { if(hasNote(ex)) (notesMap[ex.name] = notesMap[ex.name]||[]).push({ date:log.date,note:ex.note.trim() }); });
    });
    setPastNotes(notesMap);
  }, [allLogs,session.workoutType,session.date]);

  const isFirstRender = useRef(true);
  useEffect(() => {
    if(isFirstRender.current){isFirstRender.current=false;return;}
    const timer = setTimeout(() => {
      const draftData = {date:session.date,workoutType:session.workoutType,workoutLabel:session.workoutLabel,sessionSlot:session.sessionSlot||'primary',am,exercises:isCardioType?[]:exercises,rowingType:isRowingType?rowingType:null,rowingValue:isRowingType?rowingValue:null,xtDuration:isXTType?xtDuration:null,xtCalories:isXTType?xtCalories:null,sessionNotes};
      fetch('/api/exercise-draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draftData)});
    }, 1500);
    return () => clearTimeout(timer);
  }, [exercises,am,rowingType,rowingValue,xtDuration,xtCalories,sessionNotes]);

  function isExerciseCompleted(ex) {
    return ex.sets.some(s => (s.weight && s.weight !== '') || (s.reps && s.reps !== ''));
  }

  function updateSet(exIdx,setIdx,field,value) { setExercises(prev => prev.map((ex,i) => i!==exIdx?ex:{...ex,sets:ex.sets.map((s,j) => j!==setIdx?s:{...s,[field]:value})})); }
  function updateNote(exIdx,note) { setExercises(prev => prev.map((ex,i) => i!==exIdx?ex:{...ex,note})); }
  function addSet(exIdx) { setExercises(prev => prev.map((ex,i) => i!==exIdx?ex:{...ex,sets:[...ex.sets,{weight:'',reps:''}]})); }
  function removeSet(exIdx,setIdx) { setExercises(prev => prev.map((ex,i) => i!==exIdx?ex:{...ex,sets:ex.sets.filter((_,j) => j!==setIdx)})); }

  function copySetToNext(exIdx,setIdx) {
    setExercises(prev => prev.map((ex,i) => {
      if(i!==exIdx) return ex;
      const currentSet = ex.sets[setIdx]; const nextIdx = setIdx+1;
      if(nextIdx < ex.sets.length) { return {...ex,sets:ex.sets.map((s,j) => j===nextIdx?{...s,weight:currentSet.weight,reps:currentSet.reps}:s)}; }
      else { return {...ex,sets:[...ex.sets,{weight:currentSet.weight,reps:currentSet.reps}]}; }
    }));
  }

  // Replaces this exercise's sets with the ones shown in its "Last logged" box.
  // Only the sets change, so any note typed for today is kept.
  function fillFromLast(exIdx,prevSets) {
    const sets = prevSets.filter(s => s.reps||s.weight).map(s => ({weight:s.weight||'',reps:s.reps||''}));
    setExercises(prev => prev.map((ex,i) => i!==exIdx?ex:{...ex,sets}));
  }

  function moveToInactive(exIdx) { const ex=exercises[exIdx]; onMoveInactive(session.workoutType,ex.name); setExercises(prev => prev.filter((_,i) => i!==exIdx)); }
  function moveExercise(fromIdx,direction) {
    const toIdx=fromIdx+direction; if(toIdx<0||toIdx>=exercises.length) return;
    setExercises(prev => { const updated=[...prev]; [updated[fromIdx],updated[toIdx]]=[updated[toIdx],updated[fromIdx]];
      fetch('/api/exercise-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart:session.workoutType,exercises:updated.map(ex=>ex.name)})});
      return updated; });
  }

  function startRename(item) { setRenamingId(item._id); setRenameValue(item.exercise); }
  function cancelRename() { setRenamingId(null); setRenameValue(''); }
  async function confirmRename(item) {
    const trimmed = renameValue.trim();
    if(!trimmed || trimmed===item.exercise) { cancelRename(); return; }
    await onRenameInactive(item,trimmed);
    setRules(m => { if(!m||!m[item.exercise]) return m; const n={...m,[trimmed]:m[item.exercise]}; delete n[item.exercise]; return n; });
    cancelRename();
  }
  function addBackFromInactive(item) {
    fetch('/api/inactive-exercises',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item._id})})
      .then(() => { setExercises(prev => [...prev,{name:item.exercise,sets:[{weight:'',reps:''},{weight:'',reps:''},{weight:'',reps:''}]}]); setShowInactive(false); if(onCustomExerciseAdded) onCustomExerciseAdded(); });
  }
  async function deleteInactiveItem(item) {
    await onDeleteInactive(item);
    setRules(m => { if(!m) return m; const n={...m}; delete n[item.exercise]; return n; });
  }

  async function addCustomExercise() {
    const name = newExerciseName.trim();
    if(!name) return;
    setAddingExercise(true);
    await fetch('/api/custom-exercises',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart:session.workoutType,exercise:name})});
    const newEx = {name,sets:[{weight:'',reps:''},{weight:'',reps:''},{weight:'',reps:''}]};
    setExercises(prev => {
      const completed = prev.filter(ex => isExerciseCompleted(ex));
      const incomplete = prev.filter(ex => !isExerciseCompleted(ex));
      const reordered = [...completed, newEx, ...incomplete];
      const updatedNames = reordered.map(ex => ex.name);
      fetch('/api/exercise-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bodyPart:session.workoutType,exercises:updatedNames})});
      return reordered;
    });
    setNewExerciseName(''); setShowAddExercise(false); setAddingExercise(false);
    if(onCustomExerciseAdded) onCustomExerciseAdded();
  }

  function getSessionData() { return {date:session.date,workoutType:session.workoutType,workoutLabel:session.workoutLabel,sessionSlot:session.sessionSlot||'primary',am,exercises:isCardioType?[]:exercises,rowingType:isRowingType?rowingType:null,rowingValue:isRowingType?rowingValue:null,xtDuration:isXTType?xtDuration:null,xtCalories:isXTType?xtCalories:null,sessionNotes}; }
  // Permanently-deleted default exercises stay in the database (so the block
  // holds) but are filtered out of what Chris actually sees here.
  // Sorted so the most recently done exercise is at the top.
  const inactiveList = sortInactiveByLastDone((inactive[session.workoutType]||[]).filter(item => !item.deleted),allLogs,session.workoutType);

  return (<div>
    <div style={{ display:'flex',justifyContent:'space-between',gap:8,marginBottom:'1.25rem' }}>
      <Btn onClick={() => onSave(getSessionData(),false)} variant="secondary" style={{ padding:'8px 14px',fontSize:13 }}>‹ Calendar</Btn>
      <Btn onClick={() => onSave(getSessionData(),false,true)} variant="secondary" style={{ padding:'8px 14px',fontSize:13 }}>Day options</Btn></div>
    <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:'1.25rem' }}>
      {wt?.isSplit ? <SplitIcon size={34} radius={8} /> : <span style={{ background:wt?.color,color:wt?.textColor,border:`2px solid ${TH.border}`,borderRadius:8,fontSize:12,fontWeight:700,padding:'5px 12px' }}>{wt?.emoji||session.workoutType}</span>}
      <div><div style={{ fontWeight:700,fontSize:18,fontFamily:TH.heading,color:TH.text }}>{session.workoutLabel}</div>
        <div style={{ fontSize:12,color:TH.textMuted }}>{fmtDate(session.date)}</div></div></div>

    {/* AM checkbox — shown for ALL workout types */}
    <div style={{ marginBottom:'1.5rem',padding:'14px 16px',background:TH.card,borderRadius:TH.radiusSm,border:`3px solid ${TH.border}`,background:am?TH.yellow:TH.card,boxShadow:TH.shadowSm }}>
      <button onClick={() => setAm(a => !a)}
        style={{ display:'flex',alignItems:'center',gap:12,background:'none',border:'none',cursor:'pointer',padding:0,fontFamily:'inherit',width:'100%' }}>
        <span style={{ fontSize:28,lineHeight:1,transition:'transform 200ms ease',transform:am?'scale(1.15)':'scale(1)' }}>{am?'🏅':'⬜'}</span>
        <div style={{ textAlign:'left' }}>
          <div style={{ fontSize:14,fontWeight:700,color:TH.text }}>{am?'AM session — nice work!':'Mark as AM session'}</div>
          <div style={{ fontSize:11,color:TH.textMuted,marginTop:2 }}>Tap to toggle</div>
        </div>
      </button>
    </div>

    {/* Rowing: only AM checkbox, no time/distance */}
    {isRowingType && (
      <div style={{ padding:'16px',background:TH.cardAlt,borderRadius:TH.radiusSm,border:`2px solid ${TH.border}`,marginBottom:'1.5rem',textAlign:'center' }}>
        <div style={{ fontSize:13,color:TH.textMuted }}>Distance and time are tracked in your rowing app.</div>
        <div style={{ fontSize:12,color:TH.textMuted,marginTop:4 }}>Just mark AM above if it was a morning session.</div>
      </div>
    )}

    {/* X Trainer: duration + calories, no exercises */}
    {isXTType && (
      <div style={{ padding:'16px',background:TH.cardAlt,borderRadius:TH.radiusSm,border:`2px solid ${TH.border}`,marginBottom:'1.5rem' }}>
        <label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:6,fontWeight:500 }}>Duration (minutes)</label>
        <input type="number" value={xtDuration} onChange={e => setXtDuration(e.target.value)} placeholder="e.g. 30" style={{ ...inputStyle,width:'100%',marginBottom:14,boxSizing:'border-box' }} />
        <label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:6,fontWeight:500 }}>Calories burned</label>
        <input type="number" value={xtCalories} onChange={e => setXtCalories(e.target.value)} placeholder="e.g. 250" style={{ ...inputStyle,width:'100%',boxSizing:'border-box' }} />
      </div>
    )}

    {!isCardioType && (<>
      {inactiveList.length>0 && (<button onClick={() => setShowInactive(!showInactive)} style={{ fontSize:12,color:TH.textMuted,background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:8,padding:'7px 14px',cursor:'pointer',marginBottom:'1rem',fontFamily:'inherit',fontWeight:500 }}>
        {showInactive?'Hide':'View'} INACTIVE exercises ({inactiveList.length})</button>)}
      {showInactive && (<div style={{ background:TH.card,border:`2px solid ${TH.border}`,borderRadius:TH.radiusSm,padding:'12px',marginBottom:'1rem' }}>
        <div style={{ fontSize:12,color:TH.textMuted,marginBottom:8,fontWeight:500 }}>Inactive exercises</div>
        {inactiveList.map(item => {
          const isCustom = (customExercises[session.workoutType]||[]).some(c => c.exercise===item.exercise);
          const isRenaming = renamingId===item._id;
          return (<div key={item._id} style={{ padding:'7px 0',borderBottom:`2px solid ${TH.borderSoft}` }}>
            {isRenaming ? (
              <div style={{ display:'flex',gap:6,alignItems:'center' }}>
                <input type="text" value={renameValue} onChange={e => setRenameValue(e.target.value)}
                  onKeyDown={e => { if(e.key==='Enter') confirmRename(item); if(e.key==='Escape') cancelRename(); }}
                  autoFocus
                  style={{ flex:1,padding:'7px 9px',borderRadius:8,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' }} />
                <button onClick={() => confirmRename(item)} style={{ fontSize:12,color:TH.cyan,background:'none',border:`2px solid ${TH.border}`,borderRadius:6,padding:'6px 10px',cursor:'pointer',fontFamily:'inherit' }}>Save</button>
                <button onClick={cancelRename} style={{ fontSize:12,color:TH.textMuted,background:'none',border:`2px solid ${TH.border}`,borderRadius:6,padding:'6px 10px',cursor:'pointer',fontFamily:'inherit' }}>Cancel</button>
              </div>
            ) : (
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',gap:8 }}>
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:13,color:TH.text,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{item.exercise}</div>
                  <div style={{ fontSize:10,color:TH.textMuted,marginTop:2 }}>{item.lastDone?`Last done ${shortDate(item.lastDone)}`:'Not done yet'}</div>
                </div>
                <div style={{ display:'flex',gap:6,flexShrink:0 }}>
                  <button onClick={() => startRename(item)} style={{ fontSize:11,color:TH.textMuted,background:'none',border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 8px',cursor:'pointer',fontFamily:'inherit' }}>Rename</button>
                  <button onClick={() => addBackFromInactive(item)} style={{ fontSize:12,color:TH.cyan,background:'none',border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',cursor:'pointer',fontFamily:'inherit' }}>Add back</button>
                  <button onClick={() => deleteInactiveItem(item)} title={isCustom?'':'Default exercise — this permanently hides it, with no way to add it back'} style={{ fontSize:11,color:TH.text,fontWeight:600,background:TH.red,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 8px',cursor:'pointer',fontFamily:'inherit' }}>Delete</button>
                </div>
              </div>
            )}
          </div>);
        })}</div>)}
      {exercises.length===0 && (<div style={{ textAlign:'center',padding:'2rem',color:TH.textMuted,fontSize:14 }}>No exercises added yet</div>)}
      {exercises.map((ex,exIdx) => {
        const prev = previousData[ex.name]; const rule = rules&&rules[ex.name]; const ruleOpen = !!openRules[ex.name];
        const toggleRule = () => setOpenRules(o => ({...o,[ex.name]:!o[ex.name]}));
        return (<div key={exIdx} style={{ marginBottom:'1.25rem',background:TH.card,borderRadius:TH.radiusSm,padding:'12px',boxShadow:TH.shadowSm,border:`3px solid ${TH.border}`,position:'relative',overflow:'hidden' }}>
          <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'0.75rem',gap:8 }}>
            <div style={{ display:'flex',alignItems:'center',gap:6,minWidth:0,flex:1 }}>
              <div style={{ display:'flex',flexDirection:'column',gap:2,flexShrink:0 }}>
                <button onClick={() => moveExercise(exIdx,-1)} disabled={exIdx===0} style={{ background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:4,padding:'4px 8px',fontSize:14,color:exIdx===0?TH.textMuted:TH.textSec,cursor:exIdx===0?'default':'pointer',lineHeight:'1' }}>▲</button>
                <button onClick={() => moveExercise(exIdx,1)} disabled={exIdx===exercises.length-1} style={{ background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:4,padding:'4px 8px',fontSize:14,color:exIdx===exercises.length-1?TH.textMuted:TH.textSec,cursor:exIdx===exercises.length-1?'default':'pointer',lineHeight:'1' }}>▼</button></div>
              <span style={{ fontWeight:600,fontSize:14,lineHeight:1.25,color:TH.text,overflowWrap:'anywhere',minWidth:0 }}>{ex.name}</span></div>
            {rule && <RuleButton name={ex.name} open={ruleOpen} onClick={toggleRule} />}
            <NoteButton name={ex.name} filled={hasNote(ex)} open={!!openNotes[ex.name]} onClick={() => setOpenNotes(o => ({...o,[ex.name]:!o[ex.name]}))} />
            <button onClick={() => moveToInactive(exIdx)} style={{ fontSize:10,color:TH.textMuted,background:'none',border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 6px',cursor:'pointer',fontFamily:'inherit',flexShrink:0,whiteSpace:'nowrap' }}>Inactive</button></div>
          {rule && ruleOpen && <RulePanel key={`rule-${ex.name}`} name={ex.name} rule={rule} onSave={t => saveRule(ex.name,t)} onDelete={() => deleteRule(ex.name)} />}
          {openNotes[ex.name] && <NoteEditor name={ex.name} value={ex.note} onChange={v => updateNote(exIdx,v)} />}
          <PastNotes key={ex.name} notes={pastNotes[ex.name]} sessionDate={session.date} />
          <div style={{ display:'grid',gridTemplateColumns:'26px 1fr 1fr 52px',gap:4,marginBottom:4 }}>
            <div /><div style={{ fontSize:10,color:TH.textMuted,textAlign:'center',fontWeight:500 }}>Weight (kg)</div><div style={{ fontSize:10,color:TH.textMuted,textAlign:'center',fontWeight:500 }}>Reps</div><div /></div>
          {ex.sets.map((set,setIdx) => (<div key={setIdx} style={{ display:'grid',gridTemplateColumns:'26px 1fr 1fr 52px',gap:4,marginBottom:5,alignItems:'center' }}>
            <div style={{ fontSize:11,color:TH.textMuted,textAlign:'center',fontWeight:500 }}>S{setIdx+1}</div>
            <input type="number" value={set.weight} onChange={e => updateSet(exIdx,setIdx,'weight',e.target.value)} placeholder="kg" style={{ ...inputStyle }} />
            <input type="number" value={set.reps} onChange={e => updateSet(exIdx,setIdx,'reps',e.target.value)} placeholder="reps" style={{ ...inputStyle }} />
            <div style={{ display:'flex',alignItems:'center',justifyContent:'center',gap:8 }}>
              <button onClick={() => copySetToNext(exIdx,setIdx)} title="Copy to next set" style={{ background:'#fff',border:`2px solid ${TH.borderMed}`,color:TH.cyan,fontSize:13,fontWeight:700,cursor:'pointer',padding:'4px 6px',borderRadius:6,lineHeight:'1',fontFamily:'inherit' }}>+</button>
              {ex.sets.length>1 && <button onClick={() => removeSet(exIdx,setIdx)} style={{ background:'none',border:'none',color:TH.textMuted,fontSize:15,cursor:'pointer',padding:'2px',lineHeight:'1' }}>x</button>}
            </div>
          </div>))}
          <button onClick={() => addSet(exIdx)} style={{ fontSize:12,color:TH.textMuted,background:'none',border:`2px dashed ${TH.borderMed}`,borderRadius:8,padding:'7px 12px',cursor:'pointer',width:'100%',marginTop:4,fontFamily:'inherit',fontWeight:500 }}>+ Add set</button>
          {prev && (<div style={{ display:'flex',alignItems:'stretch',gap:6,marginTop:10 }}>
            <div style={{ flex:1,minWidth:0,padding:'8px 10px',background:TH.cardAlt,borderRadius:8,border:`2px solid ${TH.border}` }}>
              <div style={{ fontSize:11,color:TH.textMuted,marginBottom:4 }}>Last logged — {fmtDate(prev.date)}</div>
              <div style={{ display:'flex',flexWrap:'wrap',gap:6 }}>{prev.sets.filter(s=>s.reps||s.weight).map((s,i) => <span key={i} style={{ background:TH.input,border:`2px solid ${TH.border}`,borderRadius:5,padding:'3px 8px',fontSize:12,color:TH.textSec }}>{s.reps} x {s.weight}kg</span>)}</div>
            </div>
            <button onClick={() => fillFromLast(exIdx,prev.sets)} title="Fill in last logged sets" aria-label={`Fill in last logged sets for ${ex.name}`} style={{ width:42,flexShrink:0,display:'flex',alignItems:'center',justifyContent:'center',padding:0,background:TH.yellow,color:TH.text,border:`2px solid ${TH.border}`,borderRadius:8,cursor:'pointer',fontFamily:'inherit' }}>
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20V5" /><path d="M5 12l7-7 7 7" /></svg>
            </button>
          </div>)}
          {rules && !rule && <AddRule key={`add-rule-${ex.name}`} name={ex.name} open={ruleOpen} onToggle={toggleRule} onSave={t => saveRule(ex.name,t)} />}
        </div>);
      })}
      {!showAddExercise ? (
        <button onClick={() => setShowAddExercise(true)} style={{ fontSize:13,color:TH.cyan,background:'#fff',border:`2px dashed ${TH.borderMed}`,borderRadius:TH.radiusSm,padding:'12px',cursor:'pointer',width:'100%',marginBottom:'1rem',fontFamily:'inherit',fontWeight:600,transition:'all 150ms ease' }}>
          + Add exercise
        </button>
      ) : (
        <div style={{ background:TH.card,border:`2px solid ${TH.borderMed}`,borderRadius:TH.radiusSm,padding:'14px',marginBottom:'1rem' }}>
          <div style={{ fontSize:12,color:TH.textSec,marginBottom:8,fontWeight:500 }}>New exercise name</div>
          <input type="text" value={newExerciseName} onChange={e => setNewExerciseName(e.target.value)}
            onKeyDown={e => { if(e.key==='Enter'&&newExerciseName.trim()) addCustomExercise(); if(e.key==='Escape'){setShowAddExercise(false);setNewExerciseName('');} }}
            placeholder="e.g. Cable Flyes" autoFocus
            style={{ width:'100%',padding:'11px 12px',borderRadius:TH.radiusSm,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:14,fontFamily:'inherit',boxShadow:TH.glow,marginBottom:10,boxSizing:'border-box' }} />
          <div style={{ display:'flex',gap:8 }}>
            <Btn onClick={addCustomExercise} style={{ flex:1,opacity:newExerciseName.trim()?1:0.4,padding:'10px' }}>{addingExercise?'Adding...':'Add'}</Btn>
            <Btn onClick={() => {setShowAddExercise(false);setNewExerciseName('');}} variant="secondary" style={{ flex:1,padding:'10px' }}>Cancel</Btn>
          </div>
        </div>
      )}
    </>)}
    {!isRowingType && (<div style={{ marginTop:'1rem',marginBottom:'1rem' }}>
      <label style={{ fontSize:12,color:TH.textSec,display:'block',marginBottom:6,fontWeight:500 }}>Session notes</label>
      <textarea value={sessionNotes} onChange={e => setSessionNotes(e.target.value)} placeholder="How did the session go?" rows={3} style={{ width:'100%',padding:'10px 12px',borderRadius:TH.radiusSm,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:14,fontFamily:'inherit',resize:'vertical',boxShadow:TH.glow }} /></div>)}
    <div style={{ display:'flex',flexDirection:'column',gap:10 }}>
      <Btn onClick={() => onSave(getSessionData(),true)}>Complete & save session</Btn>
      <Btn onClick={() => onSave(getSessionData(),false)} variant="secondary">Save progress & exit</Btn></div>
  </div>);
}

// ─── EXERCISE HISTORY ───────────────────────────────────────────────────────
function shortDate(str) { if(!str) return ''; const [y,m,d]=str.split('-'); return new Date(y,m-1,d).toLocaleDateString('en-GB',{day:'numeric',month:'short'}); }
function ExerciseHistory() {
  const [logs,setLogs] = useState([]); const [filterType,setFilterType] = useState('exercise');
  const [selectedBP,setSelectedBP] = useState('L'); const [selectedEx,setSelectedEx] = useState('');
  useEffect(() => { fetch('/api/exercise-log').then(r=>r.json()).then(data => { setLogs(data.filter(d => !d.noData).sort((a,b) => b.date.localeCompare(a.date))); }); }, []);
  const allExercises = [...new Set(logs.flatMap(l => (l.exercises||[]).map(e => e.name)))].sort();
  const filtered = filterType==='bodypart' ? logs.filter(l => l.workoutType===selectedBP) : logs.filter(l => (l.exercises||[]).some(e => e.name===selectedEx));
  const volumeSeries = (filterType==='exercise' && selectedEx) ? [...logs]
    .filter(l => (l.exercises||[]).some(e => e.name===selectedEx))
    .sort((a,b) => a.date.localeCompare(b.date))
    .map(l => {
      const ex = (l.exercises||[]).find(e => e.name===selectedEx);
      const doneSets = (ex.sets||[]).filter(s => s.reps || s.weight);
      const volume = doneSets.reduce((sum,s) => sum + ((parseFloat(s.reps)||0) * (parseFloat(s.weight)||0)), 0);
      return { date: l.date, volume, setCount: doneSets.length };
    })
    .filter(v => v.setCount > 0 && v.setCount < 4) : [];
  const latestVolume = volumeSeries.length ? volumeSeries[volumeSeries.length-1].volume : null;
  const bestVolume = volumeSeries.length ? Math.max(...volumeSeries.map(v=>v.volume)) : null;
  const allSessionsForEx = (filterType==='exercise' && selectedEx) ? logs.filter(l => (l.exercises||[]).some(e => e.name===selectedEx)).map(l => {
    const ex = (l.exercises||[]).find(e => e.name===selectedEx);
    return (ex.sets||[]).filter(s => s.reps || s.weight).length;
  }) : [];
  const excludedHighSetCount = allSessionsForEx.filter(c => c>=4).length;
  function renderRow(log) {
    const rowCardStyle = {padding:'14px 16px',background:TH.card,borderRadius:TH.radiusSm,marginBottom:8,boxShadow:TH.shadowSm,border:`3px solid ${TH.border}`,position:'relative',overflow:'hidden'};
    const isRowingType = log.workoutType==='R';
    const isXTType = log.workoutType==='XT';
    if(filterType==='exercise'){const ex=(log.exercises||[]).find(e=>e.name===selectedEx);if(!ex)return null;return(<div key={log.date} style={rowCardStyle}><div style={{fontSize:12,color:TH.textMuted,marginBottom:6}}>{fmtDate(log.date)}{log.am&&<span style={{marginLeft:8}}>🏅</span>}</div><div style={{fontSize:13,fontWeight:600,marginBottom:6,color:TH.text}}>{ex.name}</div><div style={{display:'flex',flexWrap:'wrap',gap:6}}>{ex.sets.filter(s=>s.reps||s.weight).map((s,i)=><span key={i} style={{background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:13,color:TH.textSec}}>{s.reps} reps x {s.weight}kg</span>)}</div></div>);}
    if(isRowingType) return(<div key={log.date} style={rowCardStyle}><div style={{fontSize:12,color:TH.textMuted,marginBottom:4}}>{fmtDate(log.date)}{log.am&&<span style={{marginLeft:8}}>🏅</span>}</div><div style={{fontSize:13,color:TH.text}}>{log.am?'AM session':'Session logged'}</div></div>);
    if(isXTType) return(<div key={log.date} style={rowCardStyle}><div style={{fontSize:12,color:TH.textMuted,marginBottom:4}}>{fmtDate(log.date)}{log.am&&<span style={{marginLeft:8}}>🏅</span>}</div><div style={{fontSize:13,color:TH.text}}>{log.xtDuration?`${log.xtDuration} min`:'Session logged'}{log.xtCalories?` • ${log.xtCalories} kcal`:''}</div>{log.sessionNotes && <div style={{fontSize:12,color:TH.textMuted,marginTop:4}}>{log.sessionNotes}</div>}</div>);
    return(<div key={log.date} style={rowCardStyle}><div style={{fontSize:12,color:TH.textMuted,marginBottom:8}}>{fmtDate(log.date)}{log.am&&<span style={{marginLeft:8}}>🏅</span>}</div>{(log.exercises||[]).map((ex,i)=>(<div key={i} style={{marginBottom:10}}><div style={{fontSize:13,fontWeight:600,marginBottom:4,color:TH.text}}>{ex.name}</div><div style={{display:'flex',flexWrap:'wrap',gap:6}}>{ex.sets.filter(s=>s.reps||s.weight).map((s,si)=><span key={si} style={{background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:12,color:TH.textSec}}>{s.reps} reps x {s.weight}kg</span>)}</div></div>))}</div>);
  }
  return (<div>
    <div style={{display:'flex',gap:8,marginBottom:'1rem'}}>
      {[['exercise','By exercise'],['bodypart','By body part']].map(([k,l])=>(<button key={k} onClick={()=>setFilterType(k)} style={{flex:1,padding:'11px',borderRadius:TH.radiusSm,border:`2px solid ${filterType===k?TH.cyan:TH.border}`,background:filterType===k?TH.yellow:TH.card,color:filterType===k?TH.text:TH.textSec,fontWeight:600,cursor:'pointer',fontFamily:'inherit',fontSize:13,transition:'all 150ms ease'}}>{l}</button>))}
    </div>
    {filterType==='bodypart' && (<div style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:'1rem'}}>
      {WORKOUT_TYPES.map(w=>(<button key={w.key} onClick={()=>setSelectedBP(w.key)} style={{padding:'8px 12px',borderRadius:8,border:`2px solid ${TH.border}`,background:selectedBP===w.key?w.color:TH.card,color:TH.text,fontSize:13,fontWeight:selectedBP===w.key?700:500,cursor:'pointer',fontFamily:'inherit',boxShadow:selectedBP===w.key?TH.shadowXs:'none'}}>{w.key} - {w.label}</button>))}</div>)}
    {filterType==='exercise' && (<div style={{marginBottom:'1rem'}}><select value={selectedEx} onChange={e=>setSelectedEx(e.target.value)} style={{width:'100%',padding:'11px 12px',borderRadius:TH.radiusSm,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:14,fontFamily:'inherit',boxShadow:TH.glow}}><option value="">Select an exercise...</option>{allExercises.map(ex=><option key={ex} value={ex}>{ex}</option>)}</select></div>)}
    {volumeSeries.length>=2 && (<div style={{marginBottom:'1.5rem'}}>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:10,marginBottom:12}}>
        <StatCard bg={TH.yellow} label="Latest volume" value={`${Math.round(latestVolume)}`} sub="kg total" />
        <StatCard bg={TH.success} label="Personal best" value={`${Math.round(bestVolume)}`} sub="kg total" />
      </div>
      <div style={{fontSize:12,color:TH.textMuted,marginBottom:8,fontWeight:500}}>Volume trend — {selectedEx}</div>
      <div style={{height:180}}><Line data={{labels:volumeSeries.map(v=>shortDate(v.date)),datasets:[{data:volumeSeries.map(v=>Math.round(v.volume)),borderColor:TH.border,backgroundColor:'rgba(133,210,255,0.35)',borderWidth:3,pointRadius:4,pointBackgroundColor:TH.blue,pointBorderColor:TH.border,pointBorderWidth:2,pointStyle:'rect',tension:0,fill:true,spanGaps:true}]}} options={darkChartOpts({yTicks:{callback:v=>`${v}kg`}})} /></div>
      {excludedHighSetCount>0 && (<div style={{fontSize:11,color:TH.textMuted,marginTop:6,textAlign:'center'}}>{excludedHighSetCount} session{excludedHighSetCount>1?'s':''} with 4+ sets excluded for a fair comparison</div>)}
    </div>)}
    {filterType==='exercise' && selectedEx && volumeSeries.length===1 && (<div style={{textAlign:'center',padding:'0.5rem 0 1rem',color:TH.textMuted,fontSize:12}}>Log one more session to see the volume trend</div>)}
    {filtered.length===0 && <div style={{textAlign:'center',padding:'2.5rem',color:TH.textMuted,fontSize:14}}>{filterType==='exercise'&&!selectedEx?'Pick an exercise to see your history':'No data yet'}</div>}
    {filtered.map(log=>renderRow(log))}
  </div>);
}

// ─── WEIGHT HISTORY GRAPH ───────────────────────────────────────────────────
// Shows a set period or a custom date range. Points sit at their real dates, so gaps
// between weigh-ins show at true length; 180+ days with no weigh-ins are drawn dotted.
const DAY_MS = 24*60*60*1000;
const WEIGHT_GAP_MS = 180*DAY_MS;
const WEIGHT_PERIODS = [
  { key:'1m',label:'1 month',title:'last month',months:1 },
  { key:'6m',label:'6 months',title:'last 6 months',months:6 },
  { key:'1y',label:'1 year',title:'last year',months:12 },
  { key:'year',label:'This year',title:'this year' },
  { key:'all',label:'All',title:'all time' },
];
// "This year" runs from 1 January unless a year has its own start date here.
const YEAR_STARTS = { 2027:'2026-12-27' };
function monthsBefore(dateStr,n) { const [y,m,d]=dateStr.split('-').map(Number); const last=new Date(y,m-n,0); return toDateStr(last.getFullYear(),last.getMonth(),Math.min(d,last.getDate())); }
// Year, month or day labels, depending on how long the period is.
function weightTicks(min,max) {
  const days=(max-min)/DAY_MS; const fmt=(v,o)=>new Date(v).toLocaleDateString('en-GB',{...o,timeZone:'UTC'}); const start=new Date(min); const out=[];
  if(days>800){for(let y=start.getUTCFullYear();Date.UTC(y,0,1)<max;y++){const v=Date.UTC(y,0,1);if(v>=min)out.push({value:v,label:String(y)});}return out;}
  if(days>75){const step=Math.ceil(days/30/6);for(let i=0;Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+i,1)<=max;i+=1){const v=Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+i,1);if(v>=min&&new Date(v).getUTCMonth()%step===0)out.push({value:v,label:fmt(v,{month:'short'})+(days>330?` ${String(new Date(v).getUTCFullYear()).slice(2)}`:'')});}return out;}
  const step=Math.max(1,Math.ceil(days/5))*DAY_MS; for(let v=min;v<=max;v+=step)out.push({value:v,label:fmt(v,{day:'numeric',month:'short'})}); return out;
}
function WeightHistoryChart({ refreshKey }) {
  const [entries,setEntries]=useState([]); const [failed,setFailed]=useState(false);
  const [period,setPeriod]=useState('all'); const [from,setFrom]=useState(''); const [to,setTo]=useState('');
  useEffect(()=>{
    let stale=false;
    fetch('/api/weight?all=1').then(r=>{if(!r.ok)throw new Error('load failed');return r.json();})
      .then(d=>{if(!stale){setEntries(d);setFailed(false);}}).catch(()=>{if(!stale)setFailed(true);});
    return()=>{stale=true;};
  },[refreshKey]);
  if(failed)return(<div role="alert" style={{fontSize:12,color:TH.textMuted,marginTop:'1.5rem'}}>The weight graph didn't load. Check your signal and reopen this tab.</div>);
  const everything=entries.filter(e=>e.date&&!isNaN(parseFloat(e.weight))).map(e=>({date:e.date,x:Date.parse(e.date),y:parseFloat(e.weight)})).sort((a,b)=>a.x-b.x);
  if(everything.length===0)return null;
  const now=new Date(); const today=toDateStr(now.getFullYear(),now.getMonth(),now.getDate());
  const first=everything[0].date; const newest=everything[everything.length-1]; const end=newest.date>today?newest.date:today;
  function rangeFor(key){
    if(key==='custom')return[from||first,to||end];
    if(key==='year')return[YEAR_STARTS[now.getFullYear()]||`${now.getFullYear()}-01-01`,today];
    const p=WEIGHT_PERIODS.find(w=>w.key===key); return p.months?[monthsBefore(today,p.months),today]:[first,end];
  }
  const [start,stop]=rangeFor(period); const backwards=start>stop;
  const shown=everything.filter(p=>p.date>=start&&p.date<=stop);
  // Custom opens on whatever period was already showing, ready to adjust.
  function openCustom(){if(period==='custom')return;setFrom(start);setTo(stop);setPeriod('custom');}
  const title=period==='custom'?'custom dates':WEIGHT_PERIODS.find(w=>w.key===period).title;
  const chip=active=>({padding:'9px 11px',borderRadius:8,border:`2px solid ${TH.border}`,background:active?TH.text:TH.card,color:active?'#fff':TH.text,fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'});
  const dateStyle={width:'100%',minWidth:0,boxSizing:'border-box',WebkitAppearance:'none',appearance:'none',minHeight:44,padding:'8px 10px',borderRadius:8,border:`2px solid ${TH.border}`,background:TH.input,color:TH.text,fontSize:16,fontFamily:'inherit'};
  const dateLabel={flex:'1 1 0',minWidth:0,fontSize:12,color:TH.textSec,fontWeight:500};
  let body;
  if(backwards)body=(<div role="alert" style={{padding:'1.5rem 0',textAlign:'center',fontSize:13,color:TH.text,fontWeight:600}}>The start date is after the end date.</div>);
  else if(shown.length===0)body=(<div style={{padding:'1.5rem 0',textAlign:'center',fontSize:13,color:TH.textMuted,lineHeight:1.6}}>No weigh-ins in this period.<br/>Your latest was {newest.y} kg on {fmtDate(newest.date)}.</div>);
  else{
    const low=shown.reduce((m,p)=>p.y<m.y?p:m); const high=shown.reduce((m,p)=>p.y>m.y?p:m);
    const change=Math.round((shown[shown.length-1].y-shown[0].y)*100)/100;
    let min=Date.parse(start<first?(period==='custom'?first:start):start); let max=Date.parse(stop>end?end:stop);
    if((max-min)/DAY_MS>800&&period==='all'){min=Date.UTC(new Date(min).getUTCFullYear(),0,1);max=Date.UTC(new Date(max).getUTCFullYear()+1,0,1);}
    if(max-min<2*DAY_MS){min-=DAY_MS;max+=DAY_MS;}
    const ticks=weightTicks(min,max); const spread=high.y-low.y; const step=spread>12?5:spread>5?2:1;
    const base=darkChartOpts({yMin:Math.floor((low.y-step*0.4)/step)*step,yMax:Math.ceil((high.y+step*0.2)/step)*step,yTicks:{stepSize:step,callback:v=>`${v}kg`}});
    const options={...base,interaction:{mode:'nearest',axis:'x',intersect:false},
      plugins:{...base.plugins,tooltip:{displayColors:false,callbacks:{title:items=>items.length&&shown[items[0].dataIndex]?fmtDate(shown[items[0].dataIndex].date):'',label:ctx=>`${ctx.parsed.y} kg`}}},
      scales:{...base.scales,x:{...base.scales.x,type:'linear',min,max,afterBuildTicks:axis=>{axis.ticks=ticks.map(t=>({value:t.value}));},
        ticks:{...base.scales.x.ticks,align:period==='all'?'start':'center',maxRotation:0,callback:v=>{const t=ticks.find(k=>k.value===v);return t?t.label:'';}}}}};
    const chartData={datasets:[{data:shown,clip:8,borderColor:TH.border,backgroundColor:'rgba(133,210,255,0.35)',borderWidth:2,pointRadius:shown.length>30?3:4,pointHoverRadius:6,pointBackgroundColor:TH.blue,pointBorderColor:TH.border,pointBorderWidth:1,pointStyle:'rect',tension:0,fill:true,
      segment:{borderDash:c=>c.p1.parsed.x-c.p0.parsed.x>=WEIGHT_GAP_MS?[2,4]:undefined}}]};
    const hasGap=shown.some((p,i)=>i>0&&p.x-shown[i-1].x>=WEIGHT_GAP_MS);
    body=(<>
      <div style={{fontSize:12,color:TH.textSec,marginBottom:10,lineHeight:1.5}}>
        <div>Lowest <b>{low.y} kg</b> on {fmtDate(low.date)}</div>
        <div>Highest <b>{high.y} kg</b> on {fmtDate(high.date)}</div>
        {shown.length>1&&<div>Change <b>{change>0?'+':''}{change} kg</b> over {shown.length} weigh-ins</div>}</div>
      <div style={{height:260}} role="img" aria-label={`Weight graph, ${title}, ${shown.length} weigh-ins. Lowest ${low.y} kg on ${fmtDate(low.date)}, highest ${high.y} kg on ${fmtDate(high.date)}, latest ${shown[shown.length-1].y} kg.`}><Line data={chartData} options={options} /></div>
      {hasGap&&<div style={{display:'flex',alignItems:'center',gap:6,fontSize:11,color:TH.textSec,marginTop:8}}><span style={{width:18,height:0,borderTop:`2px dotted ${TH.border}`}} />6+ months with no weigh-ins</div>}
    </>);
  }
  return(<div style={{marginTop:'1.5rem',background:TH.card,border:`3px solid ${TH.border}`,borderRadius:TH.radius,boxShadow:TH.shadow,padding:14}}>
    <div style={{fontWeight:700,fontSize:16,fontFamily:TH.heading,color:TH.text,marginBottom:10}}>Weight — {title}</div>
    <div role="group" aria-label="Graph period" style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:12}}>
      {WEIGHT_PERIODS.map(p=>(<button key={p.key} aria-pressed={period===p.key} onClick={()=>setPeriod(p.key)} style={chip(period===p.key)}>{p.label}</button>))}
      <button aria-pressed={period==='custom'} onClick={openCustom} style={{...chip(period==='custom'),...(period==='custom'?{}:{background:TH.pink})}}>Custom</button>
    </div>
    {period==='custom'&&(<div style={{display:'flex',gap:10,marginBottom:12}}>
      <label style={dateLabel}><span style={{display:'block',marginBottom:4}}>From</span><input type="date" value={from} max={end} onChange={e=>setFrom(e.target.value)} style={dateStyle} /></label>
      <label style={dateLabel}><span style={{display:'block',marginBottom:4}}>To</span><input type="date" value={to} max={end} onChange={e=>setTo(e.target.value)} style={dateStyle} /></label>
    </div>)}
    {body}
  </div>);
}

// ─── WEIGHT TAB ─────────────────────────────────────────────────────────────
function WeightTab({ year,month }) {
  const [data,setData]=useState([]); const [allData,setAllData]=useState([]); const [modal,setModal]=useState(null); const [input,setInput]=useState(''); const [refreshKey,setRefreshKey]=useState(0);
  useEffect(()=>{fetchData();},[year,month]);
  async function fetchData() {
    const res=await fetch(`/api/weight?year=${year}&month=${month+1}`); const monthData=await res.json(); setData(monthData);
    const prevMonth=month===0?12:month; const prevYear=month===0?year-1:year;
    const nextMonth=month===11?1:month+2; const nextYear=month===11?year+1:year;
    const [prevRes,nextRes]=await Promise.all([fetch(`/api/weight?year=${prevYear}&month=${prevMonth}`),fetch(`/api/weight?year=${nextYear}&month=${nextMonth}`)]);
    const [prevData,nextData]=await Promise.all([prevRes.json(),nextRes.json()]);
    const combined=[...prevData,...monthData,...nextData].sort((a,b)=>a.date.localeCompare(b.date)); setAllData(combined);
  }
  const sorted=[...allData].sort((a,b)=>a.date.localeCompare(b.date));
  const weightByDate={}; sorted.forEach(e=>{weightByDate[e.date]=e.weight;});
  const directionByDate={}; sorted.forEach((entry,i)=>{if(i===0){directionByDate[entry.date]='neutral';}else{const prev=sorted[i-1].weight;if(entry.weight<prev)directionByDate[entry.date]='down';else if(entry.weight>prev)directionByDate[entry.date]='up';else directionByDate[entry.date]='same';}});
  const monthSorted=[...data].sort((a,b)=>a.date.localeCompare(b.date));
  const latest=monthSorted.length>0?monthSorted[monthSorted.length-1].weight:null;
  const lowest=monthSorted.length>0?Math.min(...monthSorted.map(e=>e.weight)):null;
  const highest=monthSorted.length>0?Math.max(...monthSorted.map(e=>e.weight)):null;
  const change=monthSorted.length>=2?(monthSorted[monthSorted.length-1].weight-monthSorted[0].weight).toFixed(1):null;
  const days=getDaysInMonth(year,month); const labels=Array.from({length:days},(_,i)=>i+1);
  const chartData=labels.map(d=>{const dateStr=toDateStr(year,month,d);return weightByDate[dateStr]!==undefined?weightByDate[dateStr]:null;});
  function openModal(dateStr){const existing=weightByDate[dateStr];setInput(existing!==undefined?String(existing):'');setModal(dateStr);}
  async function save(){if(!input||isNaN(parseFloat(input)))return;await fetch('/api/weight',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:modal,weight:parseFloat(input)})});setModal(null);setInput('');fetchData();setRefreshKey(k=>k+1);}
  async function remove(){await fetch('/api/weight',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:modal})});setModal(null);setInput('');fetchData();setRefreshKey(k=>k+1);}
  return (<div>
    {monthSorted.length>0&&(<div style={{display:'grid',gridTemplateColumns:change!==null?'repeat(4,1fr)':'repeat(3,1fr)',gap:10,marginBottom:'1.5rem'}}>
      <StatCard bg={TH.yellow} label="Latest" value={`${latest}`} sub="kg" />
      {change!==null&&(<StatCard bg={TH.blue} label="Change" value={`${parseFloat(change)>0?'+':''}${change}`} sub="kg this month" />)}
      <StatCard bg={TH.success} label="Lowest" value={`${lowest}`} sub="kg" />
      <StatCard bg="#FFB069" label="Highest" value={`${highest}`} sub="kg" /></div>)}
    <CalendarGrid year={year} month={month}
      getCellStyle={(day,dateStr)=>{const hasEntry=weightByDate[dateStr]!==undefined;if(!hasEntry)return{border:`2px solid ${TH.borderSoft}`,color:TH.textMuted,borderRadius:TH.radiusSm};const direction=directionByDate[dateStr];let bg=TH.card;let color=TH.text;if(direction==='down'){bg=HEAT.green1;color=HEAT.green1Text;}else if(direction==='up'){bg=HEAT.red;color=HEAT.redText;}else{bg=TH.card;color=TH.text;}return{background:bg,color,borderRadius:TH.radiusSm,fontWeight:600,bottomLabel:`${weightByDate[dateStr]}`};}}
      onDayClick={dateStr=>openModal(dateStr)} />
    <div style={{display:'flex',flexWrap:'wrap',gap:12,marginBottom:'1.5rem'}}>
      <div style={{display:'flex',alignItems:'center',gap:6,fontSize:12,color:TH.textSec}}><div style={{width:12,height:12,borderRadius:3,background:TH.card,border:`2px solid ${TH.border}`}}/>First / same</div>
      <div style={{display:'flex',alignItems:'center',gap:6,fontSize:12,color:TH.textSec}}><div style={{width:12,height:12,borderRadius:3,background:HEAT.green1,border:`2px solid ${TH.border}`}}/>Down</div>
      <div style={{display:'flex',alignItems:'center',gap:6,fontSize:12,color:TH.textSec}}><div style={{width:12,height:12,borderRadius:3,background:HEAT.red,border:`2px solid ${TH.border}`}}/>Up</div></div>
    {monthSorted.length>=2&&(<div><div style={{fontSize:12,color:TH.textMuted,marginBottom:8,fontWeight:500}}>Weight trend</div>
      <div style={{height:180}}><Line data={{labels,datasets:[{data:chartData,borderColor:TH.border,backgroundColor:'rgba(133,210,255,0.35)',borderWidth:3,pointRadius:4,pointBackgroundColor:TH.blue,pointBorderColor:TH.border,pointBorderWidth:2,pointStyle:'rect',tension:0,fill:true,spanGaps:true}]}} options={darkChartOpts({yTicks:{callback:v=>`${v}kg`}})} /></div></div>)}
    <WeightHistoryChart refreshKey={refreshKey} />
    {modal&&(<Modal title={`Log weight — ${fmtDate(modal)}`} onClose={()=>setModal(null)}>
      <div style={{display:'flex',flexDirection:'column',gap:12}}>
        <div><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Weight (kg)</label>
          <input type="number" step="0.1" value={input} onChange={e=>setInput(e.target.value)} placeholder="e.g. 82.5" autoFocus style={{width:'100%',padding:'12px',borderRadius:TH.radiusSm,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:18,fontWeight:600,textAlign:'center',fontFamily:'inherit',boxShadow:TH.glow}} /></div>
        <Btn onClick={save}>{weightByDate[modal]!==undefined?'Update':'Save'}</Btn>
        {weightByDate[modal]!==undefined&&<Btn onClick={remove} variant="danger">Remove entry</Btn>}
      </div></Modal>)}
  </div>);
}

// ─── ROWING TAB (retired from UI Nov 2026 — kept so it can be re-enabled) ────
function RowingTab() {
  const [sessions,setSessions] = useState([]);
  const [selectedCat,setSelectedCat] = useState('30 min row');
  const [showAdd,setShowAdd] = useState(false);
  const [importMsg,setImportMsg] = useState('');
  const [importing,setImporting] = useState(false);
  const [form,setForm] = useState({ date:todayStr(), category:'30 min row', customDesc:'', time:'', distance:'', strokeRate:'', avgHeartRate:'', dragFactor:'', comments:'' });
  const [chartExpanded,setChartExpanded] = useState(false);

  useEffect(() => { fetchSessions(); }, []);
  async function fetchSessions() { const res = await fetch('/api/rowing'); setSessions(await res.json()); }

  async function removeSession(id) {
    if(!id) return;
    await fetch('/api/rowing', { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ id }) });
    fetchSessions();
  }

  async function runImport() {
    setImporting(true); setImportMsg('');
    try {
      const res = await fetch('/api/rowing-import', { method:'POST' });
      const data = await res.json();
      setImportMsg(`${data.inserted} new session${data.inserted===1?'':'s'} imported (${data.alreadyPresent} already there)`);
      fetchSessions();
    } catch(e) { setImportMsg('Import failed — try again'); }
    setImporting(false);
  }

  const catMeta = ROWING_CATEGORIES.find(c=>c.key===selectedCat) || ROWING_CATEGORIES[0];
  const inCat = sessions.filter(s=>s.category===selectedCat).sort((a,b)=>a.date.localeCompare(b.date));
  const scored = inCat.filter(s => catMeta.type==='time' ? s.workDistance!=null : s.workTimeSeconds!=null)
    .map(s => ({ ...s, score: catMeta.type==='time' ? s.workDistance : s.workTimeSeconds }));
  const yMin = (() => {
    if (catMeta.type==='time') return 6000;
    if (scored.length < 2) return 0;
    const lo = Math.min(...scored.map(s=>s.score));
    const step = lo>=2000 ? 500 : lo>=200 ? 50 : 10;
    return Math.max(0, Math.floor((lo*0.9)/step)*step);
  })();
  const bestScore = scored.length ? (catMeta.type==='time' ? Math.max(...scored.map(s=>s.score)) : Math.min(...scored.map(s=>s.score))) : null;
  const latestScore = scored.length ? scored[scored.length-1].score : null;
  const listDesc = [...inCat].sort((a,b)=>b.date.localeCompare(a.date));

  async function submitAdd() {
    const seconds = parseTimeToSeconds(form.time);
    const category = form.category;
    const description = category==='other' ? (form.customDesc || 'Row') : category;
    await fetch('/api/rowing', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({
      date: form.date, category, description,
      workTimeSeconds: seconds, workDistance: form.distance,
      strokeRate: form.strokeRate, avgHeartRate: form.avgHeartRate, dragFactor: form.dragFactor,
      comments: form.comments,
    })});
    setShowAdd(false);
    setForm({ date:todayStr(), category:'30 min row', customDesc:'', time:'', distance:'', strokeRate:'', avgHeartRate:'', dragFactor:'', comments:'' });
    fetchSessions();
  }

  return (<div>
    <div style={{display:'flex',gap:8,marginBottom:'1rem'}}>
      <Btn onClick={()=>setShowAdd(true)} style={{flex:1}}>+ Add row</Btn>
      <Btn variant="secondary" onClick={runImport} style={{flex:1}}>{importing?'Importing…':'Import history'}</Btn>
    </div>
    {importMsg && <div style={{fontSize:12,color:TH.cyan,textAlign:'center',marginBottom:'1rem'}}>{importMsg}</div>}

    <div style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:'1.25rem'}}>
      {ROWING_CATEGORIES.map(c=>(<button key={c.key} onClick={()=>setSelectedCat(c.key)} style={{padding:'8px 12px',borderRadius:8,border:`2px solid ${selectedCat===c.key?TH.cyan:TH.border}`,background:selectedCat===c.key?TH.yellow:TH.card,color:selectedCat===c.key?TH.text:TH.textSec,fontSize:13,fontWeight:selectedCat===c.key?600:400,cursor:'pointer',fontFamily:'inherit',transition:'all 150ms ease'}}>{c.label}</button>))}
    </div>

    {catMeta.type!=='other' && scored.length>=2 && (<div style={{marginBottom:'1.5rem'}}>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:10,marginBottom:12}}>
        <StatCard label="Latest" value={catMeta.type==='time'?`${Math.round(latestScore)}m`:fmtMMSS(latestScore)} sub={catMeta.type==='time'?'metres rowed':'finish time'} />
        <StatCard label="Personal best" value={catMeta.type==='time'?`${Math.round(bestScore)}m`:fmtMMSS(bestScore)} sub={catMeta.type==='time'?'metres rowed':'finish time'} />
      </div>
      <div style={{fontSize:12,color:TH.textMuted,marginBottom:8,fontWeight:500,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <span>{catMeta.label} trend {catMeta.type==='distance' && <span style={{opacity:0.7}}>(lower = faster)</span>}</span>
        <span style={{color:TH.cyan,fontSize:11,cursor:'pointer'}} onClick={()=>setChartExpanded(true)}>⤢ Expand</span>
      </div>
      <div style={{height:180,cursor:'pointer'}} onClick={()=>setChartExpanded(true)}><Line data={{labels:scored.map(s=>fmtRowDate(s.date)),datasets:[{data:scored.map(s=>Math.round(s.score)),borderColor:TH.border,backgroundColor:'rgba(133,210,255,0.35)',borderWidth:3,pointRadius:3,pointBackgroundColor:TH.blue,pointBorderColor:TH.border,pointBorderWidth:2,pointStyle:'rect',tension:0,fill:true,spanGaps:true},{data:scored.map(()=>Math.round(latestScore)),borderColor:'rgba(17,17,17,0.5)',borderWidth:1,borderDash:[6,4],pointRadius:0,fill:false,tension:0}]}} options={darkChartOpts({yMin,yReverse:catMeta.type==='distance',yTicks:{callback:v=>catMeta.type==='time'?`${v}m`:fmtMMSS(v)},tooltipLabel:v=>catMeta.type==='time'?`${v}m`:fmtMMSS(v)})} /></div>
    </div>)}
    {catMeta.type!=='other' && scored.length===1 && (<div style={{textAlign:'center',padding:'0.5rem 0 1rem',color:TH.textMuted,fontSize:12}}>Log one more {catMeta.label} row to see the trend</div>)}
    {catMeta.type!=='other' && scored.length===0 && (<div style={{textAlign:'center',padding:'1.5rem 0',color:TH.textMuted,fontSize:13}}>No {catMeta.label} rows logged yet</div>)}

    {listDesc.map(s=>(<div key={s._id||s.logId} style={{padding:'14px 16px',background:TH.card,borderRadius:TH.radiusSm,marginBottom:8,boxShadow:TH.shadowSm,border:`3px solid ${TH.border}`}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
        <div style={{fontSize:12,color:TH.textMuted}}>{fmtRowDate(s.date)}</div>
        <button onClick={()=>removeSession(s._id)} style={{background:'none',border:'none',color:TH.textMuted,fontSize:12,cursor:'pointer',fontFamily:'inherit',padding:0}}>Delete</button>
      </div>
      <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:s.comments?6:0}}>
        {s.workDistance!=null && <span style={{background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:13,color:TH.textSec}}>{Math.round(s.workDistance)}m</span>}
        {s.workTimeSeconds!=null && <span style={{background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:13,color:TH.textSec}}>{fmtMMSS(s.workTimeSeconds)}</span>}
        {fmtPace(s.workTimeSeconds,s.workDistance) && <span style={{background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:13,color:TH.textSec}}>{fmtPace(s.workTimeSeconds,s.workDistance)}/500m</span>}
        {s.strokeRate!=null && <span style={{background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:13,color:TH.textSec}}>{s.strokeRate} s/m</span>}
        {s.avgHeartRate!=null && <span style={{background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:13,color:TH.textSec}}>{s.avgHeartRate} bpm</span>}
      </div>
      {s.comments && <div style={{fontSize:12,color:TH.textMuted,fontStyle:'italic'}}>{s.comments}</div>}
    </div>))}
    {listDesc.length===0 && catMeta.type==='other' && <div style={{textAlign:'center',padding:'2.5rem',color:TH.textMuted,fontSize:14}}>No data yet</div>}

    {showAdd && (<Modal title="Add rowing session" onClose={()=>setShowAdd(false)}>
      <div style={{display:'flex',flexDirection:'column',gap:12}}>
        <div><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Date</label>
          <input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} style={{...inputStyle,textAlign:'left'}} /></div>
        <div><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Session type</label>
          <select value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))} style={{width:'100%',padding:'11px 12px',borderRadius:TH.radiusSm,border:`2px solid ${TH.borderMed}`,background:TH.input,color:TH.text,fontSize:14,fontFamily:'inherit',boxShadow:TH.glow}}>
            {ROWING_CATEGORIES.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}
          </select></div>
        {form.category==='other' && (<div><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Description</label>
          <input type="text" value={form.customDesc} onChange={e=>setForm(f=>({...f,customDesc:e.target.value}))} placeholder="e.g. interval session" style={{...inputStyle,textAlign:'left'}} /></div>)}
        <div style={{display:'flex',gap:10}}>
          <div style={{flex:1}}><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Time (mm:ss)</label>
            <input type="text" value={form.time} onChange={e=>setForm(f=>({...f,time:e.target.value}))} placeholder="30:00" style={inputStyle} /></div>
          <div style={{flex:1}}><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Distance (m)</label>
            <input type="number" value={form.distance} onChange={e=>setForm(f=>({...f,distance:e.target.value}))} placeholder="7000" style={inputStyle} /></div>
        </div>
        <div style={{display:'flex',gap:10}}>
          <div style={{flex:1}}><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Stroke rate</label>
            <input type="number" value={form.strokeRate} onChange={e=>setForm(f=>({...f,strokeRate:e.target.value}))} placeholder="optional" style={inputStyle} /></div>
          <div style={{flex:1}}><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Avg heart rate</label>
            <input type="number" value={form.avgHeartRate} onChange={e=>setForm(f=>({...f,avgHeartRate:e.target.value}))} placeholder="optional" style={inputStyle} /></div>
        </div>
        <div><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Drag factor</label>
          <input type="number" value={form.dragFactor} onChange={e=>setForm(f=>({...f,dragFactor:e.target.value}))} placeholder="optional" style={inputStyle} /></div>
        <div><label style={{fontSize:12,color:TH.textSec,display:'block',marginBottom:4,fontWeight:500}}>Comments</label>
          <input type="text" value={form.comments} onChange={e=>setForm(f=>({...f,comments:e.target.value}))} placeholder="optional" style={{...inputStyle,textAlign:'left'}} /></div>
        <Btn onClick={submitAdd}>Save session</Btn>
      </div>
    </Modal>)}

    {chartExpanded && (<div style={{position:'fixed',inset:0,background:TH.bg,zIndex:1100,display:'flex',flexDirection:'column',padding:'1.25rem'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
        <span style={{fontWeight:700,fontSize:16,fontFamily:TH.heading,color:TH.text}}>{catMeta.label} trend {catMeta.type==='distance' && <span style={{opacity:0.7,fontWeight:400,fontSize:13}}>(lower = faster)</span>}</span>
        <button onClick={()=>setChartExpanded(false)} style={{background:'#fff',border:`2px solid ${TH.border}`,fontSize:18,color:TH.textSec,padding:'4px 12px',cursor:'pointer',borderRadius:8}}>×</button>
      </div>
      <div style={{flex:1,minHeight:0}}><Line data={{labels:scored.map(s=>fmtRowDate(s.date)),datasets:[{data:scored.map(s=>Math.round(s.score)),borderColor:TH.border,backgroundColor:'rgba(133,210,255,0.35)',borderWidth:3,pointRadius:4,pointHoverRadius:6,pointBackgroundColor:TH.blue,pointBorderColor:TH.border,pointBorderWidth:2,pointStyle:'rect',tension:0,fill:true,spanGaps:true},{data:scored.map(()=>Math.round(latestScore)),borderColor:'rgba(17,17,17,0.5)',borderWidth:1,borderDash:[6,4],pointRadius:0,fill:false,tension:0}]}} options={darkChartOpts({yMin,yReverse:catMeta.type==='distance',yTicks:{callback:v=>catMeta.type==='time'?`${v}m`:fmtMMSS(v)},tooltipLabel:v=>catMeta.type==='time'?`${v}m`:fmtMMSS(v)})} /></div>
    </div>)}
  </div>);
}

// ─── CROSS TRAINER TAB ──────────────────────────────────────────────────────
const XT_COLOR = '#4ADE80';
const XT_DURATIONS = [{key:20,label:'20 min'},{key:30,label:'30 min'}];
const XT_SPLITS = [1,2,5];
const XT_START_FROM = [0,5,10,15]; // seconds on the machine clock when you tap Start
// Checkpoint box sizes, smallest → largest. 3 per row while the numbers fit, then 2 per row.
const XT_CP_SIZES = [
  { cols:3, num:15, lbl:11, pad:'8px 6px',   gap:6 },
  { cols:3, num:21, lbl:12, pad:'10px 6px',  gap:7 },
  { cols:3, num:28, lbl:13, pad:'12px 6px',  gap:8 },
  { cols:3, num:36, lbl:15, pad:'14px 4px',  gap:8 },
  { cols:2, num:48, lbl:17, pad:'16px 6px',  gap:10 },
  { cols:2, num:62, lbl:20, pad:'18px 6px',  gap:10 },
];

// Pace calculator: how many calories per minute (or per N minutes) to match/beat a target.
function XTPaceCalculator({ bestByDur, initialDuration, onClose }) {
  const [dur,setDur] = useState(initialDuration);
  const [target,setTarget] = useState(bestByDur[initialDuration]!=null ? String(Math.round(bestByDur[initialDuration])) : '');
  const [mode,setMode] = useState('beat');
  const [split,setSplit] = useState(1);
  const [customSplit,setCustomSplit] = useState('');
  // View: 'timer' or 'checkpoints' — remembered on this device.
  const [view,setView] = useState('timer');
  // Checkpoint box size level — remembered on this device so it stays big on the machine.
  const [cpSize,setCpSize] = useState(0);
  // Timer state. Elapsed time is worked out from timestamps, so it stays accurate even if the phone lags.
  const [startFrom,setStartFrom] = useState(10);
  const [started,setStarted] = useState(false);
  const [baseElapsed,setBaseElapsed] = useState(0);
  const [startedAt,setStartedAt] = useState(null);
  const [nowMs,setNowMs] = useState(0);
  const running = startedAt!=null;

  useEffect(() => { try {
    const v=parseInt(localStorage.getItem('xtCpSize'),10); if(!isNaN(v)) setCpSize(Math.max(0,Math.min(XT_CP_SIZES.length-1,v)));
    const vw=localStorage.getItem('xtCalcView'); if(vw==='timer'||vw==='checkpoints') setView(vw);
    const sf=parseInt(localStorage.getItem('xtStartFrom'),10); if(XT_START_FROM.includes(sf)) setStartFrom(sf);
  } catch(e) {} }, []);
  function changeCpSize(delta) { setCpSize(prev => { const n=Math.max(0,Math.min(XT_CP_SIZES.length-1,prev+delta)); try { localStorage.setItem('xtCpSize',String(n)); } catch(e) {} return n; }); }
  function changeView(v) { setView(v); try { localStorage.setItem('xtCalcView',v); } catch(e) {} }
  function changeStartFrom(s) { setStartFrom(s); try { localStorage.setItem('xtStartFrom',String(s)); } catch(e) {} }
  const cp = XT_CP_SIZES[cpSize];
  const pb = bestByDur[dur]!=null ? Math.round(bestByDur[dur]) : null;

  function changeDur(d) { setDur(d); setTarget(bestByDur[d]!=null ? String(Math.round(bestByDur[d])) : ''); }
  function applyPreset(mult) { if(pb!=null) setTarget(String(Math.round(pb*mult))); }

  const targetNum = parseFloat(target);
  const hasTarget = !isNaN(targetNum) && targetNum>0;
  const goal = hasTarget ? (mode==='beat' ? Math.floor(targetNum)+1 : targetNum) : null;
  const customNum = parseFloat(customSplit);
  const isCustom = split==='custom';
  const splitMins = isCustom ? ((!isNaN(customNum) && customNum>0 && customNum<=dur) ? customNum : null) : split;
  const perMin = goal!=null ? goal/dur : null;
  const perSplit = (perMin!=null && splitMins!=null) ? perMin*splitMins : null;
  const fmt1 = v => (Math.round(v*10)/10).toFixed(1);
  const fmtMins = m => Number.isInteger(m) ? `${m}` : fmt1(m);
  const fmtClock = s => { const t=Math.max(0,Math.floor(s+1e-6)); return `${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`; };

  // Checkpoints: cumulative calories needed at each split, rounded UP so you never fall just short.
  const checkpoints = [];
  if(goal!=null && splitMins!=null) {
    for(let t=splitMins; t<dur-1e-9; t+=splitMins) checkpoints.push({ t:Math.round(t*100)/100, cals:Math.ceil(goal*t/dur) });
    checkpoints.push({ t:dur, cals:Math.ceil(goal) });
  }
  const diffFromPb = (pb!=null && goal!=null) ? Math.round(goal-pb) : null;

  // ── Timer ──
  const totalSecs = dur*60;
  const rawElapsed = started ? baseElapsed + (running ? (nowMs-startedAt)/1000 : 0) : startFrom;
  const elapsed = Math.max(0,Math.min(totalSecs,rawElapsed));
  const finished = started && elapsed>=totalSecs;
  const targetNowExact = goal!=null ? goal*elapsed/totalSecs : null;
  const targetNow = targetNowExact!=null ? Math.max(0,Math.ceil(targetNowExact-1e-9)) : null;
  // The shown number goes up by 1 the moment the exact target passes it.
  const nextCal = targetNow!=null ? targetNow+1 : null;
  const secsToNext = (goal!=null && !finished && targetNow<Math.ceil(goal)) ? Math.max(1,Math.ceil(targetNow*totalSecs/goal - elapsed - 1e-9)) : null;

  useEffect(() => {
    if(!running) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, [running]);
  // Stop automatically at the end of the workout.
  useEffect(() => { if(running && rawElapsed>=totalSecs) { setBaseElapsed(totalSecs); setStartedAt(null); } }, [running,rawElapsed,totalSecs]);
  // Keep the phone screen awake while the timer runs.
  useEffect(() => {
    if(!running) return;
    let lock = null; let cancelled = false;
    async function req() { try { if(typeof navigator!=='undefined' && navigator.wakeLock) { const l = await navigator.wakeLock.request('screen'); if(cancelled) { l.release().catch(()=>{}); } else { lock = l; } } } catch(e) {} }
    function onVis() { if(document.visibilityState==='visible') req(); }
    req();
    document.addEventListener('visibilitychange',onVis);
    return () => { cancelled = true; document.removeEventListener('visibilitychange',onVis); if(lock) { try { lock.release().catch(()=>{}); } catch(e) {} } };
  }, [running]);

  function timerStart() { const now=Date.now(); setBaseElapsed(startFrom); setStartedAt(now); setNowMs(now); setStarted(true); }
  function timerPause() { setBaseElapsed(elapsed); setStartedAt(null); }
  function timerResume() { const now=Date.now(); setStartedAt(now); setNowMs(now); }
  function timerReset() { setStarted(false); setStartedAt(null); setBaseElapsed(0); }
  function nudge(d) { setBaseElapsed(b => { const cur = b + (running ? (Date.now()-startedAt)/1000 : 0); const next = Math.max(0,Math.min(totalSecs,cur+d)); return b + (next-cur); }); }

  const timerLocked = view==='timer' && started; // hide settings while a timer is on the go
  function handleClose() {
    if(timerLocked && !finished) { if(!window.confirm('Stop the timer and close the calculator?')) return; }
    onClose();
  }

  const chip = (active) => ({ padding:'8px 12px',borderRadius:8,border:`2px solid ${TH.border}`,background:active?TH.text:TH.card,color:active?'#fff':TH.text,fontSize:13,fontWeight:active?600:400,cursor:'pointer',fontFamily:'inherit',transition:'all 150ms ease',flex:'1 1 0',minWidth:0 });
  const label = { fontSize:12,color:TH.textMuted,fontWeight:500,marginBottom:8 };
  const bigBtn = (primary) => ({ flex:'1 1 0',padding:'16px 10px',borderRadius:12,border:`3px solid ${TH.border}`,background:primary?TH.pink:'#fff',color:TH.text,fontSize:17,fontWeight:700,cursor:'pointer',fontFamily:'inherit',boxShadow:TH.shadowSm });
  const nudgeBtn = { flex:'1 1 0',padding:'12px 4px',borderRadius:10,border:`2px solid ${TH.borderMed}`,background:TH.card,color:TH.text,fontSize:15,fontWeight:600,cursor:'pointer',fontFamily:'inherit',minWidth:0 };

  // ── Full-screen timer ──
  const [full,setFull] = useState(false);
  function openFull() {
    setFull(true);
    // Also hide the browser bars where the phone allows it (Android/Chrome). iPhone ignores this and just uses the full page.
    try { const el=document.documentElement; if(el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(()=>{}); } catch(e) {}
  }
  function closeFull() {
    setFull(false);
    try { if(document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(()=>{}); } catch(e) {}
  }
  useEffect(() => {
    // If the browser leaves full screen (e.g. back gesture), drop back to the normal panel too.
    function onFs() { if(!document.fullscreenElement) setFull(false); }
    try { document.addEventListener('fullscreenchange',onFs); } catch(e) {}
    return () => { try { document.removeEventListener('fullscreenchange',onFs); } catch(e) {} };
  }, []);
  useEffect(() => () => { try { if(document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(()=>{}); } catch(e) {} }, []);

  // Timer display + controls. big=true is the full-screen layout.
  function renderTimerCore(big) {
    const btn = big ? { ...bigBtn(true), padding:'20px 10px', fontSize:20 } : bigBtn(true);
    const btn2 = big ? { ...bigBtn(false), padding:'20px 10px', fontSize:20 } : bigBtn(false);
    const nb = big ? { ...nudgeBtn, padding:'16px 4px', fontSize:17 } : nudgeBtn;
    const display = (<div style={big
        ? {flex:1,minHeight:0,display:'flex',flexDirection:'column',justifyContent:'center',alignItems:'center',textAlign:'center'}
        : {textAlign:'center',padding:'1rem 0.5rem 1.1rem',borderRadius:TH.radiusSm,background:XT_COLOR,border:`3px solid ${TH.border}`,boxShadow:TH.shadow,marginBottom:12}}>
      <div style={{fontSize:big?'min(12vw, 7vh)':30,fontWeight:700,fontFamily:TH.heading,color:TH.text,fontVariantNumeric:'tabular-nums'}}>{fmtClock(elapsed)}<span style={{fontSize:big?'0.5em':16,color:TH.textSec,fontWeight:500}}> / {fmtClock(totalSecs)}</span></div>
      <div style={{fontSize:big?18:13,color:TH.textSec,marginTop:big?10:6}}>{finished ? 'Finished — you needed' : 'Be at or above'}</div>
      <div style={{fontSize:big?'min(48vw, 34vh)':'min(30vw, 140px)',fontWeight:800,fontFamily:TH.heading,color:TH.text,lineHeight:1,margin:'4px 0',fontVariantNumeric:'tabular-nums'}}>{targetNow}</div>
      <div style={{fontSize:big?18:13,color:TH.textSec}}>kcal</div>
      {!finished && secsToNext!=null && <div style={{fontSize:big?18:13,color:TH.textSec,marginTop:8}}>{nextCal} in {secsToNext}s</div>}
      <div style={{height:big?10:6,borderRadius:5,background:'#fff',border:`2px solid ${TH.border}`,boxSizing:'content-box',margin:'14px 8px 0',overflow:'hidden',width:big?'85%':'auto',alignSelf:big?'center':'auto'}}><div style={{height:'100%',width:`${(elapsed/totalSecs)*100}%`,background:TH.text,borderRadius:5}} /></div>
    </div>);
    return (<>
      {display}
      <div style={{display:'flex',gap:8,marginBottom:12}}>
        {!started && <button onClick={timerStart} style={btn}>▶ Start at {fmtClock(startFrom)}</button>}
        {started && running && <button onClick={timerPause} style={btn}>❚❚ Pause</button>}
        {started && !running && !finished && <button onClick={timerResume} style={btn}>▶ Resume</button>}
        {started && <button onClick={timerReset} style={btn2}>↺ Reset</button>}
      </div>
      {started && !finished && (<>
        <div style={{...label,textAlign:'center'}}>Nudge timer to match the machine</div>
        <div style={{display:'flex',gap:6}}>
          {[-5,-1,1,5].map(d=>(<button key={d} onClick={()=>nudge(d)} style={nb}>{d>0?'+':'−'}{Math.abs(d)}s</button>))}
        </div>
      </>)}
    </>);
  }

  return (<div onClick={() => { if(!timerLocked) onClose(); }} style={{position:'fixed',inset:0,background:'rgba(17,17,17,0.55)',zIndex:1100,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
    <div onClick={e=>e.stopPropagation()} style={{width:'100%',maxWidth:520,maxHeight:'92vh',overflowY:'auto',background:TH.bg,borderTop:`3px solid ${TH.border}`,borderLeft:`3px solid ${TH.border}`,borderRight:`3px solid ${TH.border}`,borderRadius:`${TH.radius}px ${TH.radius}px 0 0`,boxShadow:TH.shadow,padding:'1.1rem 1.1rem 1.5rem',boxSizing:'border-box'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14}}>
        <span style={{fontWeight:700,fontSize:16,fontFamily:TH.heading,color:TH.text}}>Pace calculator</span>
        <button onClick={handleClose} style={{background:'#fff',border:`2px solid ${TH.border}`,fontSize:18,color:TH.textSec,padding:'4px 12px',cursor:'pointer',borderRadius:8}}>×</button>
      </div>

      {/* Switch between the live timer and the checkpoint boxes */}
      <div style={{display:'flex',gap:4,padding:4,borderRadius:12,background:TH.card,border:`3px solid ${TH.border}`,marginBottom:16}}>
        {[{k:'timer',l:'⏱ Timer'},{k:'checkpoints',l:'▦ Checkpoints'}].map(v=>(<button key={v.k} onClick={()=>changeView(v.k)} style={{flex:'1 1 0',padding:'9px 8px',borderRadius:8,border:'none',background:view===v.k?TH.text:'transparent',color:view===v.k?'#fff':TH.text,fontSize:14,fontWeight:view===v.k?700:500,cursor:'pointer',fontFamily:'inherit'}}>{v.l}</button>))}
      </div>

      {timerLocked ? (
        <div style={{fontSize:12,color:TH.textSec,textAlign:'center',marginBottom:14}}>
          {dur} min • {mode==='beat'?`beat ${Math.floor(targetNum)} (aim ${Math.ceil(goal)})`:`match ${Math.ceil(goal)}`} kcal • {fmt1(perMin)} kcal/min
        </div>
      ) : (<>
        <div style={label}>Workout length</div>
        <div style={{display:'flex',gap:8,marginBottom:16}}>
          {XT_DURATIONS.map(d=>(<button key={d.key} onClick={()=>changeDur(d.key)} style={chip(dur===d.key)}>{d.label}</button>))}
        </div>

        <div style={{...label,display:'flex',justifyContent:'space-between'}}>
          <span>Target calories</span>
          <span style={{color:TH.textSec}}>{pb!=null ? `PB: ${pb} kcal` : `No ${dur} min PB yet`}</span>
        </div>
        <input type="number" inputMode="numeric" value={target} onChange={e=>setTarget(e.target.value)} placeholder="e.g. 300" style={{...inputStyle,fontSize:20,fontWeight:600,padding:'12px',marginBottom:8}} />
        {pb!=null && (<div style={{display:'flex',gap:6,marginBottom:16}}>
          {[{l:'90%',m:0.9},{l:'95%',m:0.95},{l:'PB',m:1},{l:'PB+5%',m:1.05}].map(p=>{ const active=hasTarget && Math.round(targetNum)===Math.round(pb*p.m); return (<button key={p.l} onClick={()=>applyPreset(p.m)} style={{...chip(active),padding:'6px 4px',fontSize:12}}>{p.l}</button>); })}
        </div>)}
        {pb==null && <div style={{marginBottom:16}} />}

        <div style={label}>Goal</div>
        <div style={{display:'flex',gap:8,marginBottom:16}}>
          <button onClick={()=>setMode('beat')} style={chip(mode==='beat')}>To beat</button>
          <button onClick={()=>setMode('match')} style={chip(mode==='match')}>To match</button>
        </div>
      </>)}

      {view==='timer' && (!hasTarget ? (<div style={{textAlign:'center',padding:'1rem',color:TH.textMuted,fontSize:13}}>Enter a target to use the timer</div>) : (<>
        {!started && (<>
          <div style={label}>Start the timer when the machine shows</div>
          <div style={{display:'flex',gap:8,marginBottom:16}}>
            {XT_START_FROM.map(s=>(<button key={s} onClick={()=>changeStartFrom(s)} style={chip(startFrom===s)}>{fmtClock(s)}</button>))}
          </div>
        </>)}

        {renderTimerCore(false)}
        <button onClick={openFull} style={{width:'100%',marginTop:12,padding:'12px',borderRadius:10,border:`3px solid ${TH.border}`,background:TH.blue,color:TH.text,fontSize:15,fontWeight:700,cursor:'pointer',fontFamily:'inherit',boxShadow:TH.shadowSm}}>⤢ Full screen</button>
      </>))}

      {view==='checkpoints' && (<>
        <div style={label}>Show calories every</div>
        <div style={{display:'flex',gap:8,marginBottom:isCustom?8:18}}>
          {XT_SPLITS.map(s=>(<button key={s} onClick={()=>setSplit(s)} style={chip(split===s)}>{s} min</button>))}
          <button onClick={()=>setSplit('custom')} style={chip(isCustom)}>Custom</button>
        </div>
        {isCustom && (<input type="number" inputMode="decimal" value={customSplit} onChange={e=>setCustomSplit(e.target.value)} placeholder={`Minutes (1–${dur})`} style={{...inputStyle,marginBottom:18}} />)}

        {perSplit!=null ? (<>
          <div style={{textAlign:'center',padding:'1rem',borderRadius:TH.radiusSm,background:XT_COLOR,border:`3px solid ${TH.border}`,boxShadow:TH.shadow,marginBottom:14}}>
            <div style={{fontSize:40,fontWeight:700,fontFamily:TH.heading,color:TH.text,lineHeight:1.1}}>{fmt1(perSplit)}</div>
            <div style={{fontSize:13,color:TH.textSec,marginTop:4}}>kcal {splitMins===1?'per minute':`every ${fmtMins(splitMins)} min`}</div>
            <div style={{fontSize:12,color:TH.textMuted,marginTop:8}}>
              {mode==='beat'?'Aim for':'Hit'} {Math.ceil(goal)} kcal in {dur} min
              {diffFromPb!=null && diffFromPb!==0 && <span> • {diffFromPb>0?'+':''}{diffFromPb} vs PB</span>}
              {diffFromPb===0 && <span> • equals PB</span>}
            </div>
          </div>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
            <span style={{fontSize:12,color:TH.textMuted,fontWeight:500}}>Checkpoints — be at or above</span>
            <div style={{display:'flex',gap:6}}>
              {[{d:-1,s:'−',dis:cpSize===0},{d:1,s:'+',dis:cpSize===XT_CP_SIZES.length-1}].map(b=>(<button key={b.s} onClick={()=>changeCpSize(b.d)} disabled={b.dis} aria-label={b.d>0?'Bigger boxes':'Smaller boxes'} style={{width:40,height:36,borderRadius:8,border:`2px solid ${TH.border}`,background:b.dis?TH.cardAlt:TH.yellow,color:TH.text,fontSize:20,fontWeight:700,lineHeight:1,cursor:b.dis?'default':'pointer',fontFamily:'inherit',opacity:b.dis?0.5:1}}>{b.s}</button>))}
            </div>
          </div>
          <div style={{display:'grid',gridTemplateColumns:`repeat(${cp.cols},1fr)`,gap:cp.gap}}>
            {checkpoints.map(c=>(<div key={c.t} style={{background:c.t===dur?XT_COLOR:TH.card,border:`2px solid ${TH.border}`,borderRadius:cp.cols===2?12:8,padding:cp.pad,textAlign:'center',minWidth:0}}>
              <div style={{fontSize:cp.lbl,color:TH.textMuted}}>{fmtMins(c.t)} min</div>
              <div style={{fontSize:cp.num,fontWeight:700,lineHeight:1.15,color:TH.text}}>{c.cals}</div>
            </div>))}
          </div>
        </>) : (<div style={{textAlign:'center',padding:'1rem',color:TH.textMuted,fontSize:13}}>{!hasTarget ? 'Enter a target to see your pace' : `Enter a custom split between 1 and ${dur} minutes`}</div>)}
      </>)}
    </div>

    {full && view==='timer' && hasTarget && (<div onClick={e=>e.stopPropagation()} style={{position:'fixed',inset:0,zIndex:1200,background:TH.yellow,display:'flex',flexDirection:'column',padding:'max(14px, env(safe-area-inset-top)) 16px max(18px, env(safe-area-inset-bottom))',boxSizing:'border-box'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10}}>
        <span style={{fontSize:13,color:TH.textSec}}>{dur} min • {mode==='beat'?`aim ${Math.ceil(goal)}`:`match ${Math.ceil(goal)}`} kcal • {fmt1(perMin)}/min</span>
        <button onClick={closeFull} style={{background:'#fff',border:`3px solid ${TH.border}`,fontSize:15,fontWeight:700,color:TH.text,padding:'10px 14px',boxShadow:TH.shadowXs,cursor:'pointer',borderRadius:10,fontFamily:'inherit',flexShrink:0}}>⤡ Exit</button>
      </div>
      {!started && (<div style={{display:'flex',gap:8,marginTop:14}}>
        {XT_START_FROM.map(s=>(<button key={s} onClick={()=>changeStartFrom(s)} style={chip(startFrom===s)}>{fmtClock(s)}</button>))}
      </div>)}
      {renderTimerCore(true)}
    </div>)}
  </div>);
}

function CrossTrainerTab({ logs }) {
  const [sortByBest,setSortByBest] = useState(false);
  const [duration,setDuration] = useState(30);
  const [chartExpanded,setChartExpanded] = useState(false);
  const [calcOpen,setCalcOpen] = useState(false);
  const xtSessions = (logs||[])
    .filter(l => l.workoutType==='XT' && !l.noData && l.xtCalories!=null && l.xtCalories!=='' && !isNaN(parseFloat(l.xtCalories)))
    .map(l => ({ ...l, cals: parseFloat(l.xtCalories), mins: parseFloat(l.xtDuration) }));
  const inDur = xtSessions.filter(s => s.mins===duration).sort((a,b)=>a.date.localeCompare(b.date));
  const latest = inDur.length ? inDur[inDur.length-1].cals : null;
  const best = inDur.length ? Math.max(...inDur.map(s=>s.cals)) : null;
  const avg = inDur.length ? Math.round(inDur.reduce((t,s)=>t+s.cals,0)/inDur.length) : null;
  const yMin = inDur.length>=2 ? Math.max(0, Math.floor((Math.min(...inDur.map(s=>s.cals))*0.85)/10)*10) : 0;
  // Newest first, or best calories first when Sort is on (equal scores: earliest first, so the medal holder leads).
  const listDesc = [...inDur].sort((a,b)=> sortByBest ? (Math.round(b.cals)-Math.round(a.cals) || a.date.localeCompare(b.date)) : b.date.localeCompare(a.date));
  // Medals for the top three calorie scores at this duration, then number emojis for 4th to 10th. Only the first session to reach a score earns it (inDur is oldest first).
  const topScores = [...new Set(inDur.map(s=>Math.round(s.cals)))].sort((a,b)=>b-a).slice(0,10);
  const medalWinners = topScores.map(c => inDur.find(s=>Math.round(s.cals)===c));
  const medalFor = s => ['🥇','🥈','🥉','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟'][medalWinners.indexOf(s)] || null;
  const durLabel = `${duration} min`;
  const bestByDur = {};
  XT_DURATIONS.forEach(d => { const s = xtSessions.filter(x => x.mins===d.key); bestByDur[d.key] = s.length ? Math.max(...s.map(x=>x.cals)) : null; });
  // Running average: each point is the mean of every session of this length up to and including that date.
  const runningAvg = inDur.map((_,i) => Math.round(inDur.slice(0,i+1).reduce((t,s)=>t+s.cals,0)/(i+1)));
  const chartData = { labels: inDur.map(s=>fmtRowDate(s.date)), datasets: [
    { data: inDur.map(s=>Math.round(s.cals)), borderColor: TH.border, backgroundColor: 'rgba(74,222,128,0.35)', borderWidth: 3, pointRadius: 5, pointHoverRadius: 7, pointBackgroundColor: XT_COLOR, pointBorderColor: TH.border, pointBorderWidth: 2, pointStyle: 'rect', tension: 0, fill: true, spanGaps: true },
    { data: runningAvg, borderColor: TH.pink, backgroundColor: 'transparent', borderWidth: 3, borderDash: [6,4], pointRadius: 0, pointHoverRadius: 4, pointBackgroundColor: TH.pink, fill: false, tension: 0.35 },
  ]};
  const chartOpts = darkChartOpts({ yMin, yTicks: { callback: v => `${v}` }, tooltipLabel: v => `${v} kcal` });

  return (<div>
    <div style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:'1.25rem',alignItems:'center'}}>
      {XT_DURATIONS.map(d=>(<button key={d.key} onClick={()=>setDuration(d.key)} style={{padding:'8px 14px',borderRadius:8,border:`2px solid ${TH.border}`,background:duration===d.key?TH.text:TH.card,color:duration===d.key?'#fff':TH.text,fontSize:13,fontWeight:duration===d.key?600:400,cursor:'pointer',fontFamily:'inherit',transition:'all 150ms ease'}}>{d.label}</button>))}
      <button onClick={()=>setCalcOpen(true)} style={{marginLeft:'auto',padding:'8px 14px',borderRadius:8,border:`2px solid ${TH.border}`,background:TH.pink,color:TH.text,fontSize:13,fontWeight:700,cursor:'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',gap:6,boxShadow:TH.shadowXs}}>🧮 Pace calculator</button>
    </div>

    {inDur.length>=1 && (<div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:10,marginBottom:12}}>
      <StatCard bg={TH.yellow} label="Latest" value={Math.round(latest)} sub="kcal" />
      <StatCard bg={XT_COLOR} label="Best" value={Math.round(best)} sub="kcal" />
      <StatCard bg={TH.blue} label="Average" value={avg} sub={`kcal • ${inDur.length} session${inDur.length===1?'':'s'}`} />
    </div>)}

    {inDur.length>=2 && (<div style={{marginBottom:'1.5rem',background:TH.card,border:`3px solid ${TH.border}`,borderRadius:TH.radius,boxShadow:TH.shadow,padding:14}}>
      <div style={{fontSize:12,color:TH.textMuted,marginBottom:8,fontWeight:500,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <span>Calories burned — {durLabel} sessions</span>
        <span style={{color:TH.text,fontSize:11,cursor:'pointer'}} onClick={()=>setChartExpanded(true)}>⤢ Expand</span>
      </div>
      <div style={{display:'flex',gap:14,fontSize:11,color:TH.textSec,marginBottom:8}}>
        <span style={{display:'flex',alignItems:'center',gap:6}}><span style={{width:14,height:3,borderRadius:2,background:TH.text}} />Calories</span>
        <span style={{display:'flex',alignItems:'center',gap:6}}><span style={{width:14,height:0,borderTop:`2px dashed ${TH.pink}`}} />Running average</span>
      </div>
      <div style={{height:200,cursor:'pointer'}} onClick={()=>setChartExpanded(true)}><Line data={chartData} options={chartOpts} /></div>
    </div>)}
    {inDur.length===1 && (<div style={{textAlign:'center',padding:'0.5rem 0 1rem',color:TH.textMuted,fontSize:12}}>Log one more {durLabel} session to see the trend</div>)}
    {inDur.length===0 && (<div style={{textAlign:'center',padding:'1.5rem 0',color:TH.textMuted,fontSize:13}}>No {durLabel} cross trainer sessions logged yet</div>)}

    {listDesc.length>0 && (<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,margin:'0.5rem 0 8px'}}>
      <span style={{fontSize:12,color:TH.textMuted,fontWeight:500}}>All {durLabel} cross trainer sessions</span>
      <button onClick={()=>setSortByBest(v=>!v)} aria-pressed={sortByBest} style={{padding:'6px 12px',borderRadius:8,border:`2px solid ${TH.border}`,background:sortByBest?TH.text:TH.card,color:sortByBest?'#fff':TH.text,fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit',flexShrink:0}}>Sort</button>
    </div>)}
    {listDesc.map(s=>(<div key={s._id||`${s.date}-${s.sessionSlot}`} style={{padding:'10px 14px',background:TH.card,borderRadius:TH.radiusSm,marginBottom:8,border:`3px solid ${TH.border}`,display:'flex',justifyContent:'space-between',alignItems:'center',gap:10}}>
      <div style={{fontSize:13,color:TH.textSec}}>{fmtRowDate(s.date)}</div>
      <div style={{display:'flex',gap:6,alignItems:'center'}}>
        {medalFor(s) && <span style={{fontSize:20,lineHeight:1}}>{medalFor(s)}</span>}
        {!isNaN(s.mins) && <span style={{background:TH.cardAlt,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:13,color:TH.textSec}}>{s.mins} min</span>}
        <span style={{background:XT_COLOR,border:`2px solid ${TH.border}`,borderRadius:6,padding:'4px 10px',fontSize:13,color:TH.text,fontWeight:600}}>{Math.round(s.cals)} kcal</span>
      </div>
    </div>))}
    {xtSessions.length===0 && <div style={{textAlign:'center',padding:'1rem',color:TH.textMuted,fontSize:12}}>Log an X Trainer session from the Calendar to start tracking calories</div>}

    {chartExpanded && (<div style={{position:'fixed',inset:0,background:TH.bg,zIndex:1100,display:'flex',flexDirection:'column',padding:'1.25rem'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
        <span style={{fontWeight:700,fontSize:16,fontFamily:TH.heading,color:TH.text}}>Calories burned — {durLabel} sessions</span>
        <button onClick={()=>setChartExpanded(false)} style={{background:'#fff',border:`2px solid ${TH.border}`,fontSize:18,color:TH.textSec,padding:'4px 12px',cursor:'pointer',borderRadius:8}}>×</button>
      </div>
      <div style={{display:'flex',gap:14,fontSize:11,color:TH.textSec,marginBottom:8}}>
        <span style={{display:'flex',alignItems:'center',gap:6}}><span style={{width:14,height:3,borderRadius:2,background:TH.text}} />Calories</span>
        <span style={{display:'flex',alignItems:'center',gap:6}}><span style={{width:14,height:0,borderTop:`2px dashed ${TH.pink}`}} />Running average</span>
      </div>
      <div style={{flex:1,minHeight:0}}><Line data={chartData} options={chartOpts} /></div>
    </div>)}

    {calcOpen && <XTPaceCalculator bestByDur={bestByDur} initialDuration={duration} onClose={()=>setCalcOpen(false)} />}
  </div>);
}

// ─── GYM SECTION ────────────────────────────────────────────────────────────
// Rowing tab retired (Nov 2026) — RowingTab component, /api/rowing and /api/rowing-import are kept
// and all rowing data stays in MongoDB. To bring it back, add {key:'rowing',label:'Rowing'} to GYM_TABS
// and the matching render line in GymSection.
// ─── STATS: WORKOUT COUNT ───────────────────────────────────────────────────
// All-time calendar totals per type, highest first. Injured days and future dates aren't workouts done.
function WorkoutCount() {
  const [workouts,setWorkouts] = useState(null); const [error,setError] = useState(false);
  useEffect(() => { apiCall('/api/workouts').then(setWorkouts).catch(() => setError(true)); }, []);
  if (error) return <StatsMessage>Couldn't load your workouts. Check your connection and try again.</StatsMessage>;
  if (!workouts) return <StatsMessage>Loading…</StatsMessage>;
  const totals = WORKOUT_TYPES.filter(w => w.key!=='INJ')
    .map(w => ({...w,count:workouts.filter(e => e.type===w.key && e.date<=todayStr()).length}))
    .filter(w => w.count>0).sort((a,b) => b.count-a.count);
  if (totals.length===0) return <StatsMessage>No data yet</StatsMessage>;
  return (<div>
    {totals.map(w => (<div key={w.key} style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',marginBottom:8,background:TH.card,border:`2px solid ${TH.border}`,borderRadius:TH.radiusSm}}>
      <span style={{width:30,height:30,borderRadius:8,background:w.color,border:`2px solid ${TH.border}`,boxSizing:'border-box',display:'flex',alignItems:'center',justifyContent:'center',color:w.textColor,fontSize:12,fontWeight:700,flexShrink:0}}>{w.key}</span>
      <span style={{flex:1,fontSize:14,fontWeight:500,color:TH.text}}>{w.label}</span>
      <span style={{fontSize:14,fontWeight:700,color:TH.text}}>{w.count} workout{w.count===1?'':'s'}</span>
    </div>))}
  </div>);
}

// ─── STATS: MONTHLY WORKOUTS ────────────────────────────────────────────────
// Workouts per month, best month first (equal months: earliest first). Both halves of a double day count.
// Injured days and future dates aren't workouts done.
const FIRST_WORKOUT_MONTH = '2026-05';
const MONTH_FILTERS = [{key:'all',label:'All'},{key:'weights',label:'Weights'},{key:'cv',label:'CV'}]; // CV = CARDIO_KEYS, weights = everything else
function rankMonths(workouts,today,filter='all') {
  const counts = {};
  workouts.forEach(e => {
    const m = (e.date||'').slice(0,7);
    if (e.type==='INJ' || e.date>today || m<FIRST_WORKOUT_MONTH) return;
    if (filter!=='all' && CARDIO_KEYS.includes(e.type)!==(filter==='cv')) return;
    counts[m] = (counts[m]||0)+1;
  });
  return Object.entries(counts).map(([month,count]) => ({month,count})).sort((a,b) => b.count-a.count || a.month.localeCompare(b.month));
}
function MonthlyWorkouts() {
  const [filter,setFilter] = useState('all');
  const [workouts,setWorkouts] = useState(null); const [error,setError] = useState(false);
  useEffect(() => { apiCall('/api/workouts').then(setWorkouts).catch(() => setError(true)); }, []);
  if (error) return <StatsMessage>Couldn't load your workouts. Check your connection and try again.</StatsMessage>;
  if (!workouts) return <StatsMessage>Loading…</StatsMessage>;
  const today = todayStr(); const months = rankMonths(workouts,today,filter);
  const noun = filter==='weights' ? 'weights session' : filter==='cv' ? 'CV session' : 'workout';
  return (<div>
    <div style={{display:'flex',gap:8,marginBottom:'1.25rem'}}>
      {MONTH_FILTERS.map(f=>(<button key={f.key} onClick={()=>setFilter(f.key)} aria-pressed={filter===f.key} style={{flex:1,padding:'10px 0',borderRadius:8,border:`2px solid ${TH.border}`,background:filter===f.key?TH.text:TH.card,color:filter===f.key?'#fff':TH.text,fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{f.label}</button>))}
    </div>
    {months.length===0 && <StatsMessage>No data yet</StatsMessage>}
    {months.map((m,i) => { const [y,mo] = m.month.split('-').map(Number); const isNow = m.month===today.slice(0,7);
      return (<div key={m.month} style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',marginBottom:8,background:isNow?TH.yellow:TH.card,border:`2px solid ${TH.border}`,borderRadius:TH.radiusSm}}>
        <span style={{width:24,fontSize:14,fontWeight:700,color:TH.text,flexShrink:0}}>{i+1}</span>
        <span style={{flex:1,fontSize:14,fontWeight:500,color:TH.text}}>{new Date(y,mo-1).toLocaleString('en-GB',{month:'long',year:'numeric'})}{isNow && <span style={{display:'block',fontSize:11,color:TH.textSec}}>This month</span>}</span>
        <span style={{fontSize:14,fontWeight:700,color:TH.text}}>{m.count} {noun}{m.count===1?'':'s'}</span>
      </div>); })}
  </div>);
}

// ─── STATS: SHARED HELPERS ──────────────────────────────────────────────────
async function apiCall(url,method='GET',body) {
  const res = await fetch(url, body ? { method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body) } : { method });
  if (!res.ok) throw new Error(`${method} ${url} failed: ${res.status}`);
  return res.json();
}
function StatsMessage({ children }) { return <div role="status" style={{textAlign:'center',padding:'2.5rem 1rem',color:TH.textMuted,fontSize:14}}>{children}</div>; }
function StatsError({ children }) { return <div role="alert" style={{background:TH.red,border:`2px solid ${TH.border}`,borderRadius:TH.radiusSm,padding:'10px 14px',marginBottom:'1rem',fontSize:13,fontWeight:600}}>{children}</div>; }
function LegendSwatch({ color,label }) {
  return (<div style={{display:'flex',alignItems:'center',gap:6,fontSize:12,color:TH.textSec}}>
    <div style={{width:14,height:14,borderRadius:3,background:color,border:`2px solid ${TH.border}`,boxSizing:'border-box'}} />{label}</div>);
}
const EMPTY_CELL = { border:`2px solid ${TH.borderSoft}`,color:TH.textMuted };

// ─── STATS: FOOTWORK ────────────────────────────────────────────────────────
// Foot massage log. Tap a day to mark it done, tap again to undo.
function FootworkTab({ year,month }) {
  const [done,setDone] = useState(null); const [error,setError] = useState('');
  const saving = useRef(new Set());
  useEffect(() => {
    apiCall('/api/footwork').then(d => setDone(new Set(d.map(e => e.date))))
      .catch(() => setError("Couldn't load your footwork. Check your connection and try again."));
  }, []);
  function mark(date,on) { setDone(prev => { const next = new Set(prev); if (on) next.add(date); else next.delete(date); return next; }); }
  async function toggle(date) {
    if (!done || date>todayStr() || saving.current.has(date)) return;
    const on = !done.has(date);
    saving.current.add(date); setError(''); mark(date,on);
    try { await apiCall('/api/footwork',on?'POST':'DELETE',{ date }); }
    catch (e) { mark(date,!on); setError("That didn't save. Check your connection and try again."); }
    saving.current.delete(date);
  }
  if (!done) return error ? <StatsError>{error}</StatsError> : <StatsMessage>Loading…</StatsMessage>;
  const count = [...done].filter(d => d.startsWith(`${year}-${pad(month+1)}-`)).length;
  return (<div>
    {error && <StatsError>{error}</StatsError>}
    <div style={{marginBottom:'1.5rem'}}><StatCard bg={TH.success} label="Footwork done" value={`${count}`} sub={`day${count===1?'':'s'} this month`} /></div>
    <CalendarGrid year={year} month={month} onDayClick={toggle}
      getCellStyle={(day,date) => done.has(date) ? { background:TH.success,color:TH.text,fontWeight:700 } : EMPTY_CELL} />
    <div style={{fontSize:12,color:TH.textSec}}>Tap a day to mark it done. Tap it again to undo.</div>
  </div>);
}

// ─── STATS: STRETCHING ──────────────────────────────────────────────────────
// The running timer is kept in localStorage as { date,part,startedAt }, so it carries on
// when the phone locks or the page is closed. Only one half can be timed at once.
const STRETCH_PARTS = [{ key:'upper',label:'Upper body',color:TH.blue },{ key:'lower',label:'Lower body',color:'#FFB069' }];
const STRETCH_TIMER_KEY = 'stretchTimer';
function readStretchTimer() {
  try {
    const t = JSON.parse(localStorage.getItem(STRETCH_TIMER_KEY));
    return t && t.date && t.startedAt && STRETCH_PARTS.some(p => p.key===t.part) ? t : null;
  } catch (e) { return null; }
}
function writeStretchTimer(t) {
  try { if (t) localStorage.setItem(STRETCH_TIMER_KEY,JSON.stringify(t)); else localStorage.removeItem(STRETCH_TIMER_KEY); } catch (e) {}
}
function timerSecs(t) { return Math.max(0,Math.round((Date.now()-t.startedAt)/1000)); }
function fmtSecs(total) {
  const h = Math.floor(total/3600), m = Math.floor((total%3600)/60), s = total%60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function StretchPartCard({ part,secs,runningSecs,busy,onStart,onStop,onSaveTime }) {
  const [mins,setMins] = useState(''); const [rest,setRest] = useState('');
  useEffect(() => { setMins(secs?String(Math.floor(secs/60)):''); setRest(secs?pad(secs%60):''); }, [secs]);
  const typed = (parseInt(mins,10)||0)*60 + (parseInt(rest,10)||0);
  const running = runningSecs!==null;
  const field = { ...inputStyle,width:58,fontSize:18,fontWeight:700 };
  return (<div style={{background:TH.card,border:`2px solid ${TH.border}`,borderRadius:TH.radiusSm,padding:12}}>
    <div style={{display:'flex',alignItems:'center',gap:8,fontSize:14,fontWeight:700,marginBottom:10}}>
      <span style={{width:14,height:14,borderRadius:3,background:part.color,border:`2px solid ${TH.border}`,boxSizing:'border-box'}} />{part.label}</div>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10}}>
      {running ? <span style={{fontSize:28,fontWeight:700,fontFamily:TH.heading,fontVariantNumeric:'tabular-nums'}}>{fmtSecs(secs+runningSecs)}</span>
        : (<div style={{display:'flex',alignItems:'center',gap:5}}>
          <input type="text" inputMode="numeric" aria-label={`${part.label} minutes`} placeholder="0" value={mins} onChange={e => setMins(e.target.value.replace(/\D/g,'').slice(0,3))} style={field} />
          <span style={{fontWeight:700}}>:</span>
          <input type="text" inputMode="numeric" aria-label={`${part.label} seconds`} placeholder="00" value={rest} onChange={e => setRest(e.target.value.replace(/\D/g,'').slice(0,2))} style={field} /></div>)}
      {running ? <Btn variant="danger" onClick={onStop}>{busy?'Saving…':'Stop'}</Btn>
        : typed!==secs ? <Btn onClick={() => onSaveTime(typed)}>Save time</Btn>
        : <Btn onClick={onStart} style={{background:TH.success}}>{secs?'Add more':'Start'}</Btn>}
    </div></div>);
}

function StretchingTab({ year,month }) {
  const [entries,setEntries] = useState(null); const [error,setError] = useState('');
  const [day,setDay] = useState(null); const [timer,setTimer] = useState(readStretchTimer);
  const [busy,setBusy] = useState(false); const [,tick] = useState(0);
  useEffect(() => {
    apiCall('/api/stretching').then(d => setEntries(Object.fromEntries(d.map(e => [e.date,e]))))
      .catch(() => setError("Couldn't load your stretching. Check your connection and try again."));
  }, []);
  useEffect(() => { if (!timer) return; const id = setInterval(() => tick(n => n+1),1000); return () => clearInterval(id); }, [timer]);

  function changeTimer(t) { setTimer(t); writeStretchTimer(t); }
  const entryFor = date => entries[date] || { date,upper:false,lower:false,upperSecs:0,lowerSecs:0 };
  // Saves first and only then updates the screen, so what's shown is always what's stored.
  async function save(next) {
    if (busy) return false;
    setBusy(true); setError('');
    try {
      const logged = next.upper || next.lower;
      await apiCall('/api/stretching',logged?'POST':'DELETE',next);
      setEntries(prev => { const all = { ...prev }; if (logged) all[next.date] = next; else delete all[next.date]; return all; });
      return true;
    } catch (e) { setError("That didn't save. Check your connection and try again."); return false; }
    finally { setBusy(false); }
  }
  async function stopTimer() {
    const cur = entryFor(timer.date);
    const ok = await save({ ...cur,[timer.part]:true,[`${timer.part}Secs`]:cur[`${timer.part}Secs`]+timerSecs(timer) });
    if (ok) changeTimer(null); // a failed save leaves it running, so the time isn't lost
    return ok;
  }
  async function startTimer(part) {
    if (busy || (timer && !(await stopTimer()))) return;
    changeTimer({ date:day,part,startedAt:Date.now() });
  }
  async function choose(upper,lower) {
    const cur = entryFor(day); const keep = { upper,lower };
    const dropped = STRETCH_PARTS.filter(p => !keep[p.key]);
    const running = !!timer && timer.date===day && !keep[timer.part];
    const lost = dropped.filter(p => cur[`${p.key}Secs`]>0 || (running && timer.part===p.key));
    if (lost.length && !window.confirm(`This removes the ${lost.map(p => p.label.toLowerCase()).join(' and ')} time for this day. Carry on?`)) return;
    const ok = await save({ date:day,upper,lower,upperSecs:upper?cur.upperSecs:0,lowerSecs:lower?cur.lowerSecs:0 });
    if (ok && running) changeTimer(null);
  }

  if (!entries) return error ? <StatsError>{error}</StatsError> : <StatsMessage>Loading…</StatsMessage>;
  const monthEntries = Object.values(entries).filter(e => e.date.startsWith(`${year}-${pad(month+1)}-`));
  const both = monthEntries.filter(e => e.upper && e.lower).length;
  const upperOnly = monthEntries.filter(e => e.upper && !e.lower).length;
  const lowerOnly = monthEntries.filter(e => e.lower && !e.upper).length;
  const sumSecs = key => monthEntries.reduce((sum,e) => sum+e[key],0);
  const cur = day && entryFor(day);
  return (<div>
    {error && !day && <StatsError>{error}</StatsError>}
    {timer && (<div style={{display:'flex',alignItems:'center',gap:12,background:STRETCH_PARTS.find(p => p.key===timer.part).color,border:`3px solid ${TH.border}`,borderRadius:TH.radiusSm,boxShadow:TH.shadowSm,padding:'10px 14px',marginBottom:'1.25rem'}}>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:12,fontWeight:700}}>{STRETCH_PARTS.find(p => p.key===timer.part).label} · {shortDate(timer.date)}</div>
        <div style={{fontSize:24,fontWeight:700,fontFamily:TH.heading,fontVariantNumeric:'tabular-nums'}}>{fmtSecs(timerSecs(timer))}</div></div>
      <Btn variant="secondary" onClick={stopTimer}>{busy?'Saving…':'Stop'}</Btn></div>)}
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:8,marginBottom:12}}>
      <StatCard bg={TH.yellow} label="Days" value={`${monthEntries.length}`} />
      <StatCard bg={TH.blue} label="Upper" value={`${upperOnly}`} />
      <StatCard bg="#FFB069" label="Lower" value={`${lowerOnly}`} />
      <StatCard label="Both" value={`${both}`} /></div>
    <div style={{fontSize:13,color:TH.textSec,marginBottom:'1.25rem'}}>Time this month: upper {fmtSecs(sumSecs('upperSecs'))}, lower {fmtSecs(sumSecs('lowerSecs'))}</div>
    <CalendarGrid year={year} month={month} onDayClick={date => { if (date<=todayStr()) { setError(''); setDay(date); } }}
      getCellStyle={(d,date) => {
        const e = entries[date]; if (!e) return EMPTY_CELL;
        const secs = e.upperSecs+e.lowerSecs;
        const base = { color:TH.text,fontWeight:700,bottomLabel:secs?`${Math.max(1,Math.round(secs/60))}m`:undefined };
        if (e.upper && e.lower) return { ...base,splitBg:STRETCH_PARTS.map(p => p.color) };
        return { ...base,background:STRETCH_PARTS[e.upper?0:1].color };
      }} />
    <div style={{display:'flex',flexWrap:'wrap',gap:12}}>
      {STRETCH_PARTS.map(p => <LegendSwatch key={p.key} color={p.color} label={p.label} />)}
      <LegendSwatch color={`linear-gradient(135deg,${TH.blue} 50%,#FFB069 50%)`} label="Both" /></div>
    {day && (<Modal title={`Stretching — ${fmtDate(day)}`} onClose={() => setDay(null)}>
      {error && <StatsError>{error}</StatsError>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:8,marginBottom:14}}>
        {[['Upper',true,false,TH.blue],['Lower',false,true,'#FFB069'],['Both',true,true,TH.yellow]].map(([label,u,l,color]) => {
          const on = cur.upper===u && cur.lower===l;
          return <Btn key={label} variant="secondary" onClick={() => { if (!on) choose(u,l); }} style={{padding:'12px 6px',background:on?color:'#fff',boxShadow:on?TH.shadowXs:'none'}}>{on?'✓ ':''}{label}</Btn>;
        })}</div>
      <div style={{display:'flex',flexDirection:'column',gap:10}}>
        {STRETCH_PARTS.map(p => (<StretchPartCard key={p.key} part={p} secs={cur[`${p.key}Secs`]} busy={busy}
          runningSecs={timer && timer.date===day && timer.part===p.key ? timerSecs(timer) : null}
          onStart={() => startTimer(p.key)} onStop={stopTimer}
          onSaveTime={secs => save({ ...cur,[p.key]:true,[`${p.key}Secs`]:secs })} />))}
        {(cur.upper || cur.lower) && <Btn variant="danger" onClick={() => choose(false,false)}>Remove entry</Btn>}
      </div></Modal>)}
  </div>);
}

// ─── STATS TAB ──────────────────────────────────────────────────────────────
// A list of bars, each opening its own page. `monthly` pages use the month arrows.
const STATS_PAGES = [
  { key:'weight',label:'Weight',color:TH.yellow,monthly:true },
  { key:'stretching',label:'Stretching',color:TH.blue,monthly:true },
  { key:'footwork',label:'Footwork',color:TH.success,monthly:true },
  { key:'count',label:'Workout count',color:'#FFB069',monthly:false },
  { key:'months',label:'Monthly workouts',color:'#9884E8',monthly:false },
];
function StatsMenu({ onOpen }) {
  const timing = !!readStretchTimer();
  return (<div style={{display:'flex',flexDirection:'column',gap:14}}>
    {STATS_PAGES.map(p => (<button key={p.key} onClick={() => onOpen(p.key)} style={{display:'flex',alignItems:'center',justifyContent:'space-between',width:'100%',padding:'18px 18px',background:p.color,border:`3px solid ${TH.border}`,borderRadius:TH.radiusSm,boxShadow:TH.shadowSm,fontSize:17,fontWeight:700,fontFamily:TH.heading,color:TH.text,cursor:'pointer',textAlign:'left'}}>
      <span>{p.label}{p.key==='stretching' && timing && <span style={{fontSize:12,marginLeft:10}}>Timer running</span>}</span>
      <span aria-hidden="true" style={{fontSize:22,lineHeight:1}}>&#8250;</span></button>))}
  </div>);
}

const GYM_TABS=[{key:'calendar',label:'Calendar'},{key:'history',label:'History'},{key:'stats',label:'Stats'},{key:'xtrainer',label:'X Trainer'}];
function GymSection() {
  const now=new Date(); const [tab,setTab]=useState('calendar'); const [year,setYear]=useState(now.getFullYear()); const [month,setMonth]=useState(now.getMonth());
  const [logs,setLogs]=useState(null);
  const [logging,setLogging]=useState(null); // workout being logged: {date,type,slot}
  const [reopenDay,setReopenDay]=useState(null);
  const [statsKey,setStatsKey]=useState(null); // open page within Stats, null = the list of bars
  const statsPage=tab==='stats'?STATS_PAGES.find(p=>p.key===statsKey):null;

  useEffect(()=>{ fetchLogs(); },[]);
  async function exitLogging(day){ try { await fetchLogs(); } catch(e) {} setReopenDay(day||null); setLogging(null); }
  async function fetchLogs(){ return fetch('/api/exercise-log').then(r=>r.json()).then(setLogs); }

  function prevMonth(){if(month===0){setMonth(11);setYear(y=>y-1);}else setMonth(m=>m-1);}
  function nextMonth(){if(month===11){setMonth(0);setYear(y=>y+1);}else setMonth(m=>m+1);}
  const monthLabel=new Date(year,month).toLocaleString('default',{month:'long',year:'numeric'});
  return (<div>
    <nav aria-label="Gym sections" style={{display:'flex',gap:4,marginBottom:'1.5rem',background:TH.card,borderRadius:TH.radiusSm,padding:5,border:`3px solid ${TH.border}`,boxShadow:TH.shadowSm}}>
      {GYM_TABS.map(t=>(<button key={t.key} onClick={()=>{setTab(t.key);setStatsKey(null);setLogging(null);setReopenDay(null);fetchLogs();}} style={{flex:1,minWidth:0,padding:'10px 0',background:tab===t.key?TH.pink:'transparent',border:tab===t.key?`2px solid ${TH.border}`:'2px solid transparent',borderRadius:9,color:TH.text,fontWeight:tab===t.key?700:600,fontSize:13,cursor:'pointer',fontFamily:'inherit',whiteSpace:'nowrap'}}>{t.label}</button>))}</nav>
    {statsPage&&(<div style={{display:'flex',alignItems:'center',gap:14,marginBottom:'1.25rem'}}>
      <Btn variant="secondary" onClick={()=>setStatsKey(null)} style={{padding:'8px 14px'}}>&#8249; Back</Btn>
      <h2 style={{margin:0,fontWeight:700,fontSize:22,fontFamily:TH.heading,color:TH.text}}>{statsPage.label}</h2></div>)}
    {((tab==='calendar'&&!logging)||(statsPage&&statsPage.monthly))&&(<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'1.25rem'}}>
      <button onClick={prevMonth} style={{background:TH.card,border:`2px solid ${TH.border}`,borderRadius:10,padding:'8px 16px',fontSize:18,fontWeight:700,color:TH.text,cursor:'pointer',boxShadow:TH.shadowXs}}>&#8249;</button>
      <span style={{fontWeight:700,fontSize:20,fontFamily:TH.heading,color:TH.text}}>{monthLabel}</span>
      <button onClick={nextMonth} style={{background:TH.card,border:`2px solid ${TH.border}`,borderRadius:10,padding:'8px 16px',fontSize:18,fontWeight:700,color:TH.text,cursor:'pointer',boxShadow:TH.shadowXs}}>&#8250;</button></div>)}
    {tab==='calendar'&&!logging&&<GymCalendar year={year} month={month} externalLogs={logs} onLogsChanged={fetchLogs} onStartWorkout={setLogging} initialDay={reopenDay} />}
    {tab==='calendar'&&logging&&<GymLog workout={logging} onExit={exitLogging} />}
    {tab==='history'&&<ExerciseHistory />}
    {tab==='stats'&&!statsPage&&<StatsMenu onOpen={setStatsKey} />}
    {statsPage&&statsKey==='weight'&&<WeightTab year={year} month={month} />}
    {statsPage&&statsKey==='stretching'&&<StretchingTab year={year} month={month} />}
    {statsPage&&statsKey==='footwork'&&<FootworkTab year={year} month={month} />}
    {statsPage&&statsKey==='count'&&<WorkoutCount />}
    {statsPage&&statsKey==='months'&&<MonthlyWorkouts />}
    {tab==='xtrainer'&&<CrossTrainerTab logs={logs||[]} />}
  </div>);
}

// ─── CHART OPTIONS ──────────────────────────────────────────────────────────
function darkChartOpts(extra={}) {
  const tooltipPlugin = extra.tooltipLabel ? { callbacks: { label: (ctx) => extra.tooltipLabel(ctx.parsed.y) } } : undefined;
  return {responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},...(tooltipPlugin?{tooltip:tooltipPlugin}:{}),...extra.plugins},
    scales:{x:{ticks:{color:TH.text,font:{size:11,family:'Inter',weight:'600'}},grid:{color:'rgba(17,17,17,0.08)'}},y:{reverse:!!extra.yReverse,min:extra.yMin||0,max:extra.yMax||undefined,ticks:{color:TH.text,font:{size:10,family:'Inter',weight:'600'},...(extra.yTicks||{})},grid:{color:'rgba(17,17,17,0.08)'}}}};
}

// ─── APP SHELL ──────────────────────────────────────────────────────────────
export default function App() {
  return (<>
    <Head><title>Chris's Dashboard</title><meta name="viewport" content="width=device-width, initial-scale=1" />
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600;700&display=swap" />
      <meta name="theme-color" content="#F3EEFF" /></Head>
    <style>{`
      html,body{background:${TH.bg} !important;color:${TH.text};font-family:${TH.body};color-scheme:light;}
      button{color:${TH.text};-webkit-tap-highlight-color:transparent;}
      button:active:not(:disabled){transform:translate(2px,2px);}
      input,select,textarea{color:${TH.text};font-family:${TH.body};}
      input:focus,select:focus,textarea:focus{outline:3px solid ${TH.blue};outline-offset:1px;}
      ::placeholder{color:#8A85A0;}
    `}</style>
    <div style={{maxWidth:600,margin:'0 auto',padding:'0 0 4rem',minHeight:'100vh'}}>
      <div style={{padding:'1.5rem 1.25rem 0'}}>
        <GymSection />
      </div></div>
  </>);
}
