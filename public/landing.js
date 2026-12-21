const toggle=document.querySelector('.menu-toggle');
const menu=document.querySelector('#mobile-nav');
toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')==='true';toggle.setAttribute('aria-expanded',String(!open));toggle.setAttribute('aria-label',open?'Open menu':'Close menu');menu.hidden=open});
menu.addEventListener('click',event=>{if(event.target.closest('a')){menu.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Open menu')}});
document.querySelector('#year').textContent=new Date().getFullYear();

// The loop animates on its own; a small, eased camera offset creates a subtle
// response to the pointer without tying the blocks' movement to tracking data.
const hero=document.querySelector('.hero');
const backdrop=document.querySelector('.hero-backdrop');
const video=document.querySelector('.hero-video');
const motionButton=document.querySelector('.motion-toggle');
if(hero&&backdrop&&video&&motionButton){
  const reduced=typeof window.matchMedia==='function'?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
  let enabled=!reduced.matches,manualChoice=false,visible=true;
  const buttonLabel=()=>{motionButton.innerHTML=enabled?'Ⅱ <span>Pause motion</span>':'▷ <span>Play motion</span>';motionButton.setAttribute('aria-label',enabled?'Pause background animation':'Play background animation')};
  const resetOffset=()=>{backdrop.style.setProperty('--hero-shift-x','0px');backdrop.style.setProperty('--hero-shift-y','0px')};
  const sync=()=>{video.hidden=!enabled;buttonLabel();if(enabled&&visible&&!document.hidden){const playing=video.play();if(playing&&typeof playing.catch==='function')playing.catch(()=>{if(enabled&&visible&&!document.hidden){enabled=false;video.hidden=true;buttonLabel()}})}else video.pause()};
  motionButton.addEventListener('click',()=>{manualChoice=true;enabled=!enabled;if(!enabled)resetOffset();sync()});
  hero.addEventListener('pointermove',event=>{if(!enabled||event.pointerType==='touch')return;const box=hero.getBoundingClientRect();if(!box.width||!box.height)return;const x=Math.max(-1,Math.min(1,((event.clientX-box.left)/box.width-.5)*2));const y=Math.max(-1,Math.min(1,((event.clientY-box.top)/box.height-.5)*2));backdrop.style.setProperty('--hero-shift-x',`${(-x*7).toFixed(1)}px`);backdrop.style.setProperty('--hero-shift-y',`${(-y*4).toFixed(1)}px`)});
  hero.addEventListener('pointerleave',resetOffset);
  document.addEventListener('visibilitychange',sync);
  if(typeof IntersectionObserver==='function'){const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync()},{threshold:.02});observer.observe(hero)}
  if(typeof reduced.addEventListener==='function')reduced.addEventListener('change',event=>{if(!manualChoice){enabled=!event.matches;resetOffset();sync()}});
  sync();
}
