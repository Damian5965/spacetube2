// DOM HUD + screens wiring.
export class Hud {
  constructor() {
    this.$ = (id) => document.getElementById(id);
    this.screens = ['scrLoad', 'scrMenu', 'scrPause', 'scrOver', 'scrWin'];
    this._titleT = 0;
    this._toastT = 0;
  }

  show(id) {
    for (const s of this.screens) this.$(s).classList.toggle('hidden', s !== id);
    if (id === null) for (const s of this.screens) this.$(s).classList.add('hidden');
  }
  hideAll() { this.show(null); }

  hud(on) { this.$('hud').classList.toggle('on', on); }

  loading(p, text) {
    this.$('loadFill').style.width = `${Math.round(p * 100)}%`;
    if (text) this.$('loadText').textContent = text;
  }

  setHp(v) {
    const f = this.$('hpFill');
    f.style.transform = `scaleX(${Math.max(0, v / 100)})`;
    this.$('hpNum').textContent = Math.ceil(v);
    f.classList.toggle('flash', v <= 30);
  }
  setScore(v) { this.$('scoreNum').textContent = v; }
  setKills(v) { this.$('killNum').textContent = v; }
  setSector(i, n) { this.$('secNum').textContent = `${i} / ${n}`; }

  emp(frac, ready) {
    this.$('empRing').style.setProperty('--emp', `${Math.round(frac * 100)}%`);
    this.$('empRing').classList.toggle('ready', ready);
    this.$('empState').textContent = ready ? 'ГОТОВ' : 'ПЕРЕЗАРЯДКА';
  }

  sectionTitle(idx, name) {
    this.$('secNum2').textContent = `СЕКТОР ${String(idx + 1).padStart(2, '0')}`;
    this.$('secName').textContent = name;
    const el = this.$('secTitle');
    el.classList.add('show');
    clearTimeout(this._titleT);
    this._titleT = setTimeout(() => el.classList.remove('show'), 2200);
  }

  toast(text, ms = 1400) {
    const el = this.$('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), ms);
  }

  vignette(strength = 1) {
    const el = this.$('dmgVignette');
    el.style.opacity = strength;
    clearTimeout(this._vigT);
    this._vigT = setTimeout(() => { el.style.opacity = 0; }, 260);
  }

  over(stats) {
    this.$('overScore').textContent = stats.score;
    this.$('overSec').textContent = stats.sector;
    this.$('overKills').textContent = stats.kills;
    this.show('scrOver');
  }
  win(stats) {
    this.$('winScore').textContent = stats.score;
    this.$('winSec').textContent = stats.sector;
    this.$('winKills').textContent = stats.kills;
    this.show('scrWin');
  }

  on(btn, fn) { this.$(btn).addEventListener('click', fn); }
}
