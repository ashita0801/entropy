// Acts menu (kept in a file: the app's Content-Security-Policy blocks inline scripts)
import { SCENES, BG } from './story.js';
const keys = { Prologue: 'prologue', 'Act I': '1', 'Act II': '2', 'Act III': '3', 'Act IV': '4', 'Act V': '5', 'Act VI': '6' };
const acts = [];
SCENES.forEach((s) => { const [name, title = ''] = s.act.split(' · '); let a = acts.find((x) => x.name === name); if (!a) acts.push(a = { name, title, key: keys[name], scenes: [] }); a.scenes.push(s); });
const look = { prologue: 'cosmic', 1: 'archive', 2: 'spire', 3: 'observatory', 4: 'treasury', 5: 'orrery', 6: 'spire' };
document.getElementById('acts').innerHTML = acts.map((a) => `
  <a class="act" href="index.html?act=${a.key}&present">
    <div class="bg" style="background-image:url(${(BG[look[a.key]] || BG.cosmic).src})"></div>
    <div class="txt"><b>${a.name}</b><h2>${a.title}</h2><span>${a.scenes.map((s) => s.title).join(' · ')}</span></div>
  </a>`).join('');
