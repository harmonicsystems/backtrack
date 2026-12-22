// Depth for the pop-ups (v156, David: "How can we add depth to the modal pop ups without disturbing the experience of changing
// settings?"; "having the source change the filter would fit with the ethos"). One veil behind all of them: it dims what
// is behind and lets every touch through, so the groove, the tab and play stay live. The shades are index.html's .lift and
// --lift…; the Setup sheet has its own scrim (a tap on it closes the sheet) in the same shade. No blur: it costs battery
// and hides what is being changed. No settings here.
const veil = document.createElement('div'), up = new Set();
veil.className = 'veil'; veil.setAttribute('aria-hidden', 'true'); document.getElementById('app').prepend(veil);

// host: the bar a pop-up comes out of (the status bar, the strip, Rest's bar). It rises over the veil with its pop-up and dims itself.
export function lift(host, on){ if(on) up.add(host); else up.delete(host); host.classList.toggle('lifted', on); veil.classList.toggle('on', up.size > 0); }

// The pop-up's two corners on its button's side: square where the button runs along the edge, round otherwise.
// x: the button's left edge in the pop-up (null: they aren't joined), w: its width.
export function corners(pop, x, w){
  const r = d => x === null ? '14px' : Math.max(0, Math.min(14, d)) + 'px';
  pop.style.setProperty('--rl', r(x)); pop.style.setProperty('--rr', r(pop.offsetWidth - x - w));
}
