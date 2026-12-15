const button = document.querySelector('button');
const statusLine = document.querySelector('[role="status"]');
const original = statusLine.textContent;
let reserved = false;

if (window !== window.top) {
  window.addEventListener('focus', () => {
    if (document.activeElement === document.body) button.focus({ preventScroll: true });
  });
}

button.addEventListener('click', () => {
  reserved = !reserved;
  button.textContent = reserved ? 'Release seat' : 'Reserve a seat';
  statusLine.textContent = reserved ? 'Seat reserved in this preview only.' : original;
});
