'use client';
import { useEffect, useState } from 'react';
import { Mascot } from './Mascot';
// Guided tour: Tuni walks through the REAL pages — it switches the tab, scrolls to a part of the screen and highlights it.
// step = [tab, selector, title, text]. selector 'nav' = the menu (hamburger on phones, tab bar on desktop); null = nothing highlighted.
const STUDENT = [
  ['home', null, 'আসসালামু আলাইকুম!', 'আমি টুনি। চলো, আমার সঙ্গে পুরো সাইটটা ঘুরে দেখি।'],
  ['home', 'nav', 'মেনু', 'এখান থেকে সব পেজে যাওয়া যায় — হোম, রেজাল্ট, অ্যাটেনডেন্স, লেকচার শিট, টুলস আর প্রোফাইল।'],
  ['home', '[data-tour=routine]', 'ক্লাস রুটিন', 'আজকের ক্লাস সবুজ রঙে দেখাবে। ক্লাস বন্ধ থাকলে লাল।'],
  ['home', '[data-tour=graph]', 'মাসিক পারফরম্যান্স', 'প্রতিটা পরীক্ষার নম্বর (শতাংশে) তারিখ ধরে দেখো। আগের মাসের জন্য মাস বদলাও।'],
  ['home', '[data-tour=bell]', 'নোটিফিকেশন', 'নতুন নোটিস, রেজাল্ট আর পেমেন্টের খবর এখানে আসবে। লাল সংখ্যা মানে না-পড়া খবর।'],
  ['results', '[data-tour=rmonth]', 'রেজাল্ট', 'প্রতিটা পরীক্ষার নম্বর, ব্যাচ ও ক্লাসের র‍্যাংক দেখো। মাস বদলে আগের রেজাল্ট দেখা যায়।'],
  ['attendance', '[data-tour=cal]', 'অ্যাটেনডেন্স', 'সবুজ ডট = উপস্থিত, লাল ডট = অনুপস্থিত, নীল ডট = ক্লাস বন্ধ।'],
  ['resources', '[data-tour=rsearch]', 'লেকচার শিট', 'নাম লিখে খুঁজে নাও। শিটে ক্লিক করলেই ডাউনলোড হবে।'],
  ['profile', '[data-tour=pay]', 'প্রোফাইল', 'এখানে তোমার তথ্য, পেমেন্টের হিসাব আর পাসওয়ার্ড বদলানোর জায়গা।'],
  ['home', null, 'ব্যস, শেষ!', 'কিছু আটকে গেলে প্রোফাইলে "টিউটোরিয়াল আবার দেখুন" চাপো। আমি আবার ঘুরিয়ে দেখাব।'],
];
const ADMIN = [
  ['overview', null, 'স্বাগতম!', 'আমি টুনি। চলুন, কাজের ধারাটা একসঙ্গে ঘুরে দেখি।'],
  ['overview', 'nav', 'মেনু', 'সব ট্যাব এখান থেকে — ওভারভিউ, স্টুডেন্ট, পাবলিশ, অ্যাটেনডেন্স, রুটিন, ক্যাশ ফ্লো, ব্যাচ ও লগ।'],
  ['overview', '[data-tour=active]', 'ওভারভিউ', 'মোট সক্রিয় স্টুডেন্ট আর ব্যাচ ধরে সংখ্যা এখানে। ব্যাচের কার্ডে ক্লিক করলে সেই ব্যাচের তালিকা আসে।'],
  ['overview', '[data-tour=osearch]', 'সার্চ', 'আইডি, নাম বা মোবাইল দিয়ে যেকোনো স্টুডেন্ট খুঁজুন। কিবোর্ডে "/" চাপলেও এখানে চলে আসবেন।'],
  ['batches', '[data-tour=newbatch]', 'প্রথম কাজ: ব্যাচ', 'ক্লাস, সময়, ক্লাসের দিন, আসন ও ফি দিয়ে ব্যাচ বানান। রুটিন নিজে তৈরি হবে।'],
  ['students', '[data-tour=newstu]', 'স্টুডেন্ট ভর্তি', 'নতুন স্টুডেন্ট যোগ করলে আইডি-পাসওয়ার্ডসহ ভর্তি স্লিপ প্রিন্ট হবে। নামে ক্লিক করে বেতন নিন।'],
  ['publish', '[data-tour=pubsel]', 'পাবলিশ', 'রেজাল্ট, লেকচার শিট ও নোটিস এখান থেকে। নম্বর দিতে Enter চাপলেই পরের ঘরে যাবে।'],
  ['attendance', '[data-tour=att]', 'অ্যাটেনডেন্স', 'প্রতিদিন হাজিরা নিন, তারপর সেভ করুন।'],
  ['cash flow', '[data-tour=cash]', 'ক্যাশ ফ্লো', 'মাসের আদায়, বাকি, খরচ ও লাভ এখানে।'],
  ['overview', null, 'শেষ!', 'ওপরের ? বাটনে চাপলে আমি আবার ঘুরিয়ে দেখাব।'],
];
export default function Tour({ role, setTab, onClose }) {
  const steps = role === 'admin' ? ADMIN : STUDENT, [i, setI] = useState(0), [rect, setRect] = useState(null), last = i === steps.length - 1, [tab, sel, title, text] = steps[i];
  const find = () => !sel ? null : sel === 'nav' ? [...document.querySelectorAll('.menu-btn,.tabs')].find(x => x.offsetParent !== null) : document.querySelector(sel);
  const measure = () => { const el = find(); if (!el) return setRect(null); const r = el.getBoundingClientRect(); setRect({ l: r.left, t: r.top, w: r.width, h: r.height }); };
  const go = k => setI(x => Math.min(steps.length - 1, Math.max(0, x + k)));
  const finish = () => { setTab(role === 'admin' ? 'overview' : 'home'); onClose(); };
  useEffect(() => { // new step: switch the tab, scroll the target into view, then draw the spotlight
    setRect(null); setTab(tab);
    const t = setTimeout(() => { const el = find(); if (el && sel !== 'nav') el.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(measure, 380); }, 280);
    window.addEventListener('resize', measure); window.addEventListener('scroll', measure, true);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [i]);
  useEffect(() => { // keyboard: → / Enter next, ← back, Esc skip
    const k = e => { if (e.key === 'Escape') finish(); else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); last ? finish() : go(1); } else if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const atTop = rect && rect.t + rect.h / 2 > window.innerHeight / 2; // keep the bubble away from the highlighted part
  return <>
    <div className="tour-block" />{rect ? <div className="tour-hole" style={{ left: rect.l - 8, top: rect.t - 8, width: rect.w + 16, height: rect.h + 16 }} /> : <div className="tour-dim" />}
    <div className="tour-bub" role="dialog" aria-modal="true" aria-label="টুনির গাইড" style={atTop ? { top: 'calc(12px + env(safe-area-inset-top))' } : { bottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
      <span key={i} className="hop"><Mascot size={64} /></span>
      <div className="card tour-card"><b>{title}</b><p>{text}</p>
        <div className="dots" aria-hidden="true">{steps.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}><button className="ghost" onClick={finish}>বাদ দিন</button>
          <div className="row" style={{ flexWrap: 'nowrap' }}>{i > 0 && <button className="ghost" onClick={() => go(-1)}>আগের</button>}<button autoFocus onClick={() => last ? finish() : go(1)}>{last ? 'শেষ' : 'পরের ধাপ'}</button></div></div></div></div></>;
}
