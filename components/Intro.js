'use client';
// First-login tour with the mascot. Shown once per person (remembered in localStorage); can be opened again from the help button / Profile.
import { useState } from 'react';
import { Mascot } from './Mascot';
const STEPS = {
  student: [
    ['আসসালামু আলাইকুম!', 'আমি টুনি। চলো, এক মিনিটে দেখে নিই এখানে কী কী আছে।'],
    ['হোম', 'আজকের ক্লাস, সাপ্তাহিক রুটিন আর তোমার ডিউ এখানে দেখা যাবে। আজকের দিন হলুদ রঙে থাকে, ক্লাস বন্ধ থাকলে লাল।'],
    ['রেজাল্ট', 'প্রতিটি পরীক্ষার নম্বর, ব্যাচ ও ক্লাসের র‍্যাংক দেখো। আগের মাসের রেজাল্ট দেখতে মাস বদলাও।'],
    ['অ্যাটেনডেন্স', 'ক্যালেন্ডারে সবুজ ডট = উপস্থিত, লাল ডট = অনুপস্থিত, নীল ডট = ক্লাস বন্ধ।'],
    ['লেকচার শিট', 'শিটে ক্লিক করলেই ডাউনলোড হবে। সার্চ করে সহজে খুঁজে নাও।'],
    ['নোটিফিকেশন', 'ওপরের ঘণ্টায় নতুন নোটিস আর পেমেন্টের খবর আসবে। প্রোফাইল থেকে পুশ নোটিফিকেশন চালু করে নাও, আর পাসওয়ার্ডও বদলে ফেলো।'],
  ],
  admin: [
    ['স্বাগতম!', 'আমি টুনি। এক মিনিটে দেখিয়ে দিই কাজটা কীভাবে চলে।'],
    ['১. ব্যাচ বানান', '"ব্যাচ" ট্যাবে ক্লাস, সময়, ক্লাসের দিন, আসন ও ফি দিয়ে ব্যাচ বানান। রুটিন নিজে তৈরি হবে।'],
    ['২. স্টুডেন্ট যোগ করুন', '"স্টুডেন্ট" ট্যাবে নতুন স্টুডেন্ট যোগ করলে আইডি-পাসওয়ার্ডসহ ভর্তি স্লিপ প্রিন্ট হবে।'],
    ['৩. পাবলিশ করুন', 'রেজাল্ট, লেকচার শিট ও নোটিস ক্লাস বা ব্যাচ ধরে পাঠান। ক্লাস বন্ধের নোটিসও এখান থেকে দেওয়া যায়।'],
    ['৪. প্রতিদিনের কাজ', '"অ্যাটেনডেন্স" ট্যাবে হাজিরা নিন। বেতন নিতে স্টুডেন্টের নামে ক্লিক করে মাস টিক দিয়ে সই করুন।'],
    ['৫. হিসাব', '"ক্যাশ ফ্লো" ট্যাবে মাসের আদায়, বাকি, খরচ ও লাভ দেখুন। সব ট্যাবে যেতে ওপরের মেনু ব্যবহার করুন।'],
  ],
};
export default function Intro({ role, onClose }) {
  const steps = STEPS[role], [i, setI] = useState(0), last = i === steps.length - 1;
  return <div className="modal" role="dialog" aria-modal="true" aria-label="পরিচিতি" style={{ zIndex: 70 }}><div className="card fade intro">
    <div className="intro-top"><Mascot size={84} /><div className="bubble"><b>{steps[i][0]}</b><p>{steps[i][1]}</p></div></div>
    <div className="dots" aria-hidden="true">{steps.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
    <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}><button className="ghost" onClick={onClose}>বাদ দিন</button>
      <div className="row" style={{ flexWrap: 'nowrap' }}>{i > 0 && <button className="ghost" onClick={() => setI(i - 1)}>আগের</button>}<button onClick={() => last ? onClose() : setI(i + 1)}>{last ? 'শুরু করি' : 'পরের ধাপ'}</button></div></div></div></div>;
}
