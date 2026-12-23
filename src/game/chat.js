import './chat.css';
// Online room chat. Enter or the CHAT button opens it, Enter sends, Esc closes.
export function createChat({ send, player }) {
  const root = document.body.appendChild(document.createElement('div'));
  root.className = 'chat';
  root.innerHTML = '<div class="chat-log" role="log"></div><button type="button">CHAT ⏎</button><input maxlength="120" placeholder="Message..." enterkeyhint="send" hidden>';
  const [log, button, input] = root.children;

  function add(name, text) {
    const line = log.appendChild(document.createElement('p'));
    line.textContent = `${name}: ${String(text).slice(0, 120)}`;
    while (log.children.length > 30) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    setTimeout(() => line.classList.add('old'), 8000);
  }
  function open() {
    player.keys.clear(); // otherwise a held movement key sticks while typing
    input.hidden = false;
    button.hidden = true;
    root.classList.add('is-open');
    input.focus();
  }
  function close() {
    input.value = '';
    input.hidden = true;
    button.hidden = false;
    root.classList.remove('is-open');
    input.blur();
  }

  button.addEventListener('click', open);
  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // typing must not move, shoot or buy
    if (e.key === 'Escape') close();
    if (e.key !== 'Enter' || e.isComposing) return;
    const text = input.value.trim();
    if (text) { send(text); add('You', text); }
    close();
  });
  input.addEventListener('keyup', (e) => e.stopPropagation());
  input.addEventListener('blur', () => { if (!input.hidden) close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || e.target.closest?.('button, input, select')) return;
    e.preventDefault();
    open();
  });
  return { add };
}
