// The warning before anything that cannot be undone (src/ui/lockwarn.ts) has tests of its own (lockwarn.test.ts), and the
// tests of the tutorial and of online play answer it. For the other tests, which are about what a click does and not
// about being asked first, a browser starts with it switched off, and stays so when its storage is emptied.
if (typeof Storage !== 'undefined' && typeof localStorage !== 'undefined') {
  const quiet = (): void => localStorage.setItem('mw-lockwarn', 'off');
  const clear = Storage.prototype.clear;
  Storage.prototype.clear = function (): void { clear.call(this); if (this === localStorage) quiet(); };
  quiet();
}
