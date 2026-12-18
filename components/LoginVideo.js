// "How to use" video for the login page. Lightweight: nothing heavy loads until the person taps play.
'use client';
import { useState } from 'react';
import { Ic } from './Icon';
import { LOGIN_VIDEO } from '@/lib/info';
import { safeUrl } from '@/lib/safe';
function parse(u) {
  u = (u || '').trim(); if (!u) return null; let m;
  if ((m = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/))) return { kind: 'yt', id: m[1] };
  if ((m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/))) return { kind: 'drive', id: m[1] };
  if (/\.(mp4|webm)(\?|$)/i.test(u)) return safeUrl(u) ? { kind: 'file', url: u } : null;
  return safeUrl(u) ? { kind: 'link', url: u } : null;
}
export default function LoginVideo({ url = LOGIN_VIDEO }) {
  const v = parse(url), [play, setPlay] = useState(false); if (!v) return null;
  return <section className="card vid"><h3>কীভাবে ব্যবহার করবেন</h3>
    {v.kind === 'link' ? <a href={v.url} target="_blank" rel="noreferrer"><button><Ic n="play_arrow" /> ভিডিও দেখুন</button></a>
      : play ? <div className="vframe">{v.kind === 'file' ? <video src={v.url} controls autoPlay playsInline /> : <iframe title="ভিডিও" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen src={v.kind === 'yt' ? `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0` : `https://drive.google.com/file/d/${v.id}/preview`} />}</div>
      : <button className="vframe vplay" onClick={() => setPlay(true)} aria-label="ভিডিও চালু করুন">{v.kind === 'yt' && <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" />}<span className="vbtn"><Ic n="play_arrow" s={34} /></span></button>}</section>;
}
