// Keyboard + mouse (pointer lock) + touch input.
export class Input {
  constructor(el) {
    this.el = el;
    this.keys = Object.create(null);
    this.move = { x: 0, y: 0 };      // -1..1 (x = strafe, y = forward)
    this.sprint = false;
    this.jumpQueued = false;
    this.empQueued = false;
    this.lookDX = 0;
    this.lookDY = 0;
    this.locked = false;
    this.enabled = false;            // true while playing
    this._drag = false;
    this._touchMove = { x: 0, y: 0 };
    this.isTouch = ('ontouchstart' in window) && matchMedia('(pointer: coarse)').matches;

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (e.code === 'Space') { this.jumpQueued = true; e.preventDefault(); }
      if (e.code === 'KeyF') this.empQueued = true;
      if (e.code === 'Escape') this.onEscape && this.onEscape();
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = Object.create(null); });

    // mouse look
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || this._drag) {
        this.lookDX += e.movementX || 0;
        this.lookDY += e.movementY || 0;
      }
    });
    addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (e.button === 0) {
        if (this.locked) this.empQueued = true;
        else this._drag = true;
      }
    });
    addEventListener('mouseup', () => { this._drag = false; });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el;
      if (!this.locked && this._wasLocked && this.enabled && !this.isTouch) {
        this.onLockLost && this.onLockLost();
      }
      this._wasLocked = this.locked;
    });

    if (this.isTouch) this._setupTouch();
  }

  requestLock() {
    if (!this.isTouch && this.el.requestPointerLock) {
      try { this.el.requestPointerLock(); } catch (_) {}
    }
  }

  _setupTouch() {
    const stick = document.getElementById('stick');
    const knob = document.getElementById('knob');
    let sid = null, ox = 0, oy = 0;
    const R = 52;
    stick.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      sid = t.identifier;
      const r = stick.getBoundingClientRect();
      ox = r.left + r.width / 2; oy = r.top + r.height / 2;
      e.preventDefault();
    }, { passive: false });
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) {
          let dx = t.clientX - ox, dy = t.clientY - oy;
          const len = Math.hypot(dx, dy) || 1;
          const cl = Math.min(len, R);
          dx = dx / len * cl; dy = dy / len * cl;
          knob.style.transform = `translate(${dx}px,${dy}px)`;
          this._touchMove.x = dx / R; this._touchMove.y = -dy / R;
        } else if (this._lookId === t.identifier) {
          this.lookDX += t.clientX - this._lookX;
          this.lookDY += t.clientY - this._lookY;
          this._lookX = t.clientX; this._lookY = t.clientY;
        }
      }
    }, { passive: false });
    addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) {
          sid = null; this._touchMove.x = 0; this._touchMove.y = 0;
          knob.style.transform = '';
        }
        if (t.identifier === this._lookId) this._lookId = null;
      }
    });
    // right side = look
    addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      for (const t of e.changedTouches) {
        if (t.clientX > innerWidth * 0.35 && this._lookId == null &&
            !e.target.classList.contains('tbtn') && e.target.id !== 'stick' && !e.target.closest('#stick')) {
          this._lookId = t.identifier; this._lookX = t.clientX; this._lookY = t.clientY;
        }
      }
    }, { passive: true });

    const jump = document.getElementById('btnJump');
    const emp = document.getElementById('btnEmp');
    jump.addEventListener('touchstart', (e) => { this.jumpQueued = true; e.preventDefault(); }, { passive: false });
    emp.addEventListener('touchstart', (e) => { this.empQueued = true; e.preventDefault(); }, { passive: false });
    document.getElementById('touch').classList.add('on');
  }

  // called once per frame BEFORE gameplay update
  poll() {
    let x = 0, y = 0;
    if (this.keys.KeyW || this.keys.ArrowUp) y += 1;
    if (this.keys.KeyS || this.keys.ArrowDown) y -= 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) x -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) x += 1;
    if (this.isTouch) { x += this._touchMove.x; y += this._touchMove.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    this.move.x = x; this.move.y = y;
    this.sprint = !!(this.keys.ShiftLeft || this.keys.ShiftRight);
  }

  consumeJump() { const v = this.jumpQueued; this.jumpQueued = false; return v; }
  consumeEmp() { const v = this.empQueued; this.empQueued = false; return v; }
  consumeLook() {
    const d = { x: this.lookDX, y: this.lookDY };
    this.lookDX = 0; this.lookDY = 0;
    return d;
  }
}
