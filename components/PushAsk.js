'use client';
import { Mascot } from './Mascot';
import { Ic } from './Icon';
// Tuni asks the student to switch push notifications on (right after login, and again whenever they stopped working).
export default function PushAsk({ mode, msg, onEnable, onLater }) {
  const denied = mode === 'denied';
  return <div className="modal center" role="dialog" aria-modal="true" aria-label="নোটিফিকেশন" style={{ zIndex: 75 }}><div className="card fade intro">
    <div className="intro-top"><Mascot size={84} /><div className="bubble"><b>{denied ? 'নোটিফিকেশন বন্ধ করা আছে' : 'নোটিফিকেশন চালু করে নাও!'}</b>
      <p>{denied ? 'নতুন নোটিস, রেজাল্ট বা পেমেন্টের খবর মিস না করতে সেটিংসে নোটিফিকেশন চালু করো। ব্রাউজারে: ঠিকানার পাশের 🔒 → সাইট সেটিংস → নোটিফিকেশন → অনুমতি দাও। অ্যাপে: ফোনের Settings → Apps → এই অ্যাপ → Notifications।' : 'নতুন নোটিস, রেজাল্ট আর পেমেন্টের খবর অ্যাপ বন্ধ থাকলেও সঙ্গে সঙ্গে ফোনে পাবে।'}</p></div></div>
    {msg && !denied && <p className="risk" role="alert">{msg}</p>}
    <div className="row" style={{ justifyContent: 'flex-end' }}><button className="ghost" onClick={onLater}>{denied ? 'ঠিক আছে' : 'পরে'}</button>{!denied && <button autoFocus onClick={onEnable}><Ic n="notifications" /> চালু করুন</button>}</div></div></div>;
}
