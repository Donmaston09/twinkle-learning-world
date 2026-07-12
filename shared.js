/* ============================================================
   Twinkle's Learning World — shared utilities
   Included by every page. Provides:
   - Twinkle.stars   (global + per-game star bank, localStorage)
   - Twinkle.age     (difficulty band: 'small' | 'medium' | 'big')
   - Twinkle.speak() (kid-friendly text-to-speech)
   - Twinkle sound effects + confetti burst
   - Twinkle.say()   (mascot speech bubble helper — call bindMascot first)
   - Twinkle.ensureOnboarded() (first-run age check-in gate)
   - Twinkle journal helpers (local-only audio journal transcripts)
   - Install-as-app support (service worker + install prompt)
   ============================================================ */

// Register the offline service worker (only works when served over http/https, not file://)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// Capture the browser's "install this app" prompt (Android/Chrome/Edge) so a page can trigger it later.
window.__twinkleInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__twinkleInstallPrompt = e;
  document.dispatchEvent(new CustomEvent('twinkle-install-available'));
});

window.Twinkle = (function(){
  const STAR_KEY = 'twinkle_stars_total';
  const GAMESTARS_KEY = 'twinkle_stars_by_game';
  const AGE_KEY = 'twinkle_age_band';
  const AGE_NUM_KEY = 'twinkle_age_number';
  const BADGE_KEY = 'twinkle_badges';
  const JOURNAL_KEY = 'twinkle_journal_entries';

  let currentGame = 'general';
  function setGame(key){ currentGame = key; }

  function getStars(){ return parseInt(localStorage.getItem(STAR_KEY) || '0', 10); }
  function getStarsByGame(){
    try{ return JSON.parse(localStorage.getItem(GAMESTARS_KEY) || '{}'); }catch(e){ return {}; }
  }
  function addStars(n){
    const total = getStars() + n;
    localStorage.setItem(STAR_KEY, String(total));
    document.querySelectorAll('[data-star-total]').forEach(el => el.textContent = total);
    const byGame = getStarsByGame();
    byGame[currentGame] = (byGame[currentGame] || 0) + n;
    localStorage.setItem(GAMESTARS_KEY, JSON.stringify(byGame));
    return total;
  }

  function ageNumToBand(n){ if(n <= 6) return 'small'; if(n <= 9) return 'medium'; return 'big'; }
  function getAge(){ return localStorage.getItem(AGE_KEY) || 'medium'; }
  function setAge(band){
    localStorage.setItem(AGE_KEY, band);
    document.querySelectorAll('[data-age-select]').forEach(el => { el.value = band; });
  }
  function getAgeNumber(){ return parseInt(localStorage.getItem(AGE_NUM_KEY) || '8', 10); }
  function setAgeNumber(n){
    localStorage.setItem(AGE_NUM_KEY, String(n));
    setAge(ageNumToBand(n));
  }
  function isOnboarded(){ return localStorage.getItem(AGE_NUM_KEY) !== null; }

  function getBadges(){
    try{ return JSON.parse(localStorage.getItem(BADGE_KEY) || '[]'); }catch(e){ return []; }
  }
  function awardBadge(id, label){
    const badges = getBadges();
    if(badges.find(b=>b.id===id)) return false;
    badges.push({id, label, when: Date.now()});
    localStorage.setItem(BADGE_KEY, JSON.stringify(badges));
    return true;
  }

  // ---------- Journal (text transcripts only, stored locally on this device) ----------
  function getJournalEntries(){
    try{ return JSON.parse(localStorage.getItem(JOURNAL_KEY) || '[]'); }catch(e){ return []; }
  }
  function addJournalEntry(entry){
    const list = getJournalEntries();
    list.push(entry);
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(list));
    return list;
  }

  // ---------- Sound (Web Audio, no external files) ----------
  let audioCtx = null;
  let soundOn = true;
  function ensureAudio(){
    if(!audioCtx){
      try{ audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){ soundOn=false; }
    }
    if(audioCtx && audioCtx.state === 'suspended'){ audioCtx.resume(); }
  }
  function tone(freq, dur, type, delay, gainVal){
    if(!audioCtx || !soundOn) return;
    const t0 = audioCtx.currentTime + (delay||0);
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainVal!==undefined?gainVal:0.18, t0+0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0+dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t0); osc.stop(t0+dur+0.02);
  }
  function playCorrect(){ tone(660,0.15,'sine',0); tone(880,0.2,'sine',0.12); }
  function playWrong(){ tone(220,0.22,'sine',0); tone(180,0.22,'sine',0.08,0.12); }
  function playWin(){ [523,659,784,1046].forEach((f,i)=> tone(f,0.28,'triangle', i*0.13)); }
  function playFlip(){ tone(440,0.08,'square',0,0.06); }
  function setSoundOn(v){ soundOn = v; }

  // ---------- Voice ----------
  const hasSpeech = 'speechSynthesis' in window;
  let kidVoice = null;
  let voiceOn = true;
  function pickVoice(){
    if(!hasSpeech) return;
    const voices = window.speechSynthesis.getVoices();
    if(!voices.length) return;
    kidVoice =
      voices.find(v => /en/i.test(v.lang) && /female|zira|samantha|victoria|karen|fiona|tessa|child|kid/i.test(v.name)) ||
      voices.find(v => /en/i.test(v.lang)) ||
      voices[0];
  }
  if(hasSpeech){ pickVoice(); window.speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text){
    if(!voiceOn || !hasSpeech) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.92; utter.pitch = 1.2; utter.volume = 1;
    if(kidVoice) utter.voice = kidVoice;
    window.speechSynthesis.speak(utter);
  }
  function setVoiceOn(v){ voiceOn = v; if(!v && hasSpeech) window.speechSynthesis.cancel(); }

  // ---------- Confetti ----------
  let confettiCanvas, ctx, confettiParticles = [], confettiRunning = false;
  function initConfetti(){
    confettiCanvas = document.getElementById('confetti');
    if(!confettiCanvas) return;
    ctx = confettiCanvas.getContext('2d');
    function resize(){ confettiCanvas.width = window.innerWidth; confettiCanvas.height = window.innerHeight; }
    window.addEventListener('resize', resize);
    resize();
  }
  function pickRand(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
  function burstConfetti(){
    if(!confettiCanvas) return;
    const colors = ['#FF6B9D','#FFD166','#8FD14F','#7EC8E3','#FFF8ED','#B79CED'];
    for(let i=0;i<90;i++){
      confettiParticles.push({
        x: confettiCanvas.width/2 + (Math.random()-0.5)*140,
        y: confettiCanvas.height*0.35,
        vx: (Math.random()-0.5)*8, vy: -Math.random()*8 - 4,
        g: 0.25 + Math.random()*0.1, size: 5 + Math.random()*6,
        color: pickRand(colors), rot: Math.random()*360, vr: (Math.random()-0.5)*12,
        life: 100 + Math.random()*40
      });
    }
    if(!confettiRunning){ confettiRunning = true; requestAnimationFrame(animateConfetti); }
  }
  function animateConfetti(){
    ctx.clearRect(0,0,confettiCanvas.width, confettiCanvas.height);
    confettiParticles.forEach(p=>{
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= 1;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot*Math.PI/180);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size*0.6);
      ctx.restore();
    });
    confettiParticles = confettiParticles.filter(p=> p.life>0 && p.y < confettiCanvas.height+50);
    if(confettiParticles.length>0){ requestAnimationFrame(animateConfetti); }
    else{ confettiRunning = false; ctx.clearRect(0,0,confettiCanvas.width, confettiCanvas.height); }
  }

  // ---------- Mascot speech bubble ----------
  let mascotEl, speechEl;
  function bindMascot(mascotId, speechId){
    mascotEl = document.getElementById(mascotId || 'mascot');
    speechEl = document.getElementById(speechId || 'speech');
  }
  function say(text, mood, opts){
    if(speechEl) speechEl.textContent = text;
    if(mascotEl){
      mascotEl.classList.remove('happy','oops');
      if(mood==='happy') mascotEl.classList.add('happy');
      if(mood==='oops') mascotEl.classList.add('oops');
    }
    if(!opts || opts.speakToo !== false) speak(text);
  }

  function shuffle(arr){
    const a = arr.slice();
    for(let i=a.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
    return a;
  }
  function randInt(min, max){ return Math.floor(Math.random()*(max-min+1))+min; }

  // ---------- Onboarding (first-run age check-in) ----------
  function showOnboardOverlay(cb){
    const overlay = document.createElement('div');
    overlay.className = 'onboardOverlay';
    overlay.innerHTML = `
      <div class="onboardCard">
        <div class="onboardMascot">✨</div>
        <h2>Hi! I'm Twinkle!</h2>
        <p>How old are you? I'll set up games that are just right for you!</p>
        <div class="ageGrid" id="ageGridBtns"></div>
        <p class="onboardNote">A grown-up can change this anytime from the home screen.</p>
      </div>`;
    document.body.appendChild(overlay);
    const grid = overlay.querySelector('#ageGridBtns');
    const ages = [4,5,6,7,8,9,10,11,12,'13+'];
    ages.forEach(a=>{
      const btn = document.createElement('button');
      btn.className = 'ageBtn';
      btn.textContent = a;
      btn.addEventListener('click', (e)=>{
        e.stopPropagation();
        const n = a === '13+' ? 13 : a;
        setAgeNumber(n);
        overlay.remove();
        cb();
      });
      grid.appendChild(btn);
    });
  }
  function ensureOnboarded(cb){
    if(isOnboarded()){ cb(); return; }
    showOnboardOverlay(cb);
  }
  function reopenAgeSwitcher(cb){
    showOnboardOverlay(cb || function(){});
  }

  function canInstall(){ return !!window.__twinkleInstallPrompt; }
  async function installApp(){
    const promptEvent = window.__twinkleInstallPrompt;
    if(!promptEvent) return 'unavailable';
    promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    window.__twinkleInstallPrompt = null;
    return choice.outcome; // 'accepted' | 'dismissed'
  }
  function isStandalone(){
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }
  function platformHint(){
    const ua = navigator.userAgent || '';
    if(/iPad|iPhone|iPod/.test(ua)) return 'ios';
    if(/Android/.test(ua)) return 'android';
    return 'other';
  }

  return {
    getStars, addStars, getStarsByGame, setGame,
    getAge, setAge, getAgeNumber, setAgeNumber, isOnboarded, ageNumToBand,
    getBadges, awardBadge,
    getJournalEntries, addJournalEntry,
    ensureAudio, playCorrect, playWrong, playWin, playFlip, setSoundOn,
    speak, setVoiceOn, hasSpeech,
    initConfetti, burstConfetti,
    bindMascot, say, pick: pickRand, shuffle, randInt,
    ensureOnboarded, reopenAgeSwitcher,
    canInstall, installApp, isStandalone, platformHint
  };
})();
