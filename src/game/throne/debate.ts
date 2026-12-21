import { distinctCitations } from '../../../shared/throne';
import type { Citation, Line } from '../../../shared/api';
import { safeText } from '../../ui/safeText';
import type { Flow } from '../flow';
import type { client } from './client';
import type { throneScene } from './scene';

function add<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  text = '',
  className = '',
) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  safeText(node, text);
  parent.append(node);
  return node;
}

function sources(parent: HTMLElement, citations: Citation[]) {
  for (const { label, url } of distinctCitations(citations)) {
    const link = add(parent, 'a', `${label} ↗`);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
}

type Scene = Awaited<ReturnType<typeof throneScene>>;
type Start = Awaited<ReturnType<typeof client.start>>;
type Reply = Awaited<ReturnType<typeof client.turn>>;

export function debate(
  parent: HTMLElement,
  flow: Flow,
  scene: Scene,
  api: typeof client,
  start: Start,
) {
  // The server has already passed all three gates for this Easy run.
  for (const stage of [
    'BRIDGE',
    'GATE_LAUDA',
    'GATE_TERSA',
    'GATE_CANDELA',
    'HALL',
    'THRONE_INTRO',
  ] as const)
    flow.accept({ stage });

  const panel = add(parent, 'section', '', 'argument');
  const heading = add(panel, 'div', '', 'round');
  add(heading, 'strong', 'Throne debate');
  const progress = add(heading, 'span', 'Easy · MCU');
  const log = add(panel, 'div', '', 'exchange');
  log.setAttribute('role', 'log');
  const hint = add(log, 'details');
  add(hint, 'summary', 'Candela’s hint');
  add(hint, 'p', start.hint);
  const controls = add(panel, 'div', '', 'reply');
  const message = add(controls, 'p', 'Listen for his double standards. Use them against him.');
  message.setAttribute('role', 'status');
  const input = add(controls, 'textarea');
  input.maxLength = 600;
  input.rows = 3;
  input.placeholder = 'Make your case…';
  input.setAttribute('aria-label', 'Your argument');
  const actions = add(controls, 'div');
  const help = add(actions, 'small', 'Enter to send · Shift + Enter for a new line');
  const send = add(actions, 'button', 'Argue ↵');
  const hand = add(parent, 'section', '', 'throne-hand');
  add(hand, 'h2', 'Evidence · Click a card to add it once');
  const grid = add(hand, 'div');
  const selected = new Set<string>();
  const cards = start.cards.map((card, i) => {
    const slot = add(grid, 'div');
    const button = add(slot, 'button');
    button.setAttribute('aria-pressed', 'false');
    add(button, 'small', String(i + 1));
    add(button, 'strong', card.title);
    add(button, 'span', card.text);
    sources(slot, card.citations);
    button.onclick = () => {
      if (selected.has(card.id)) selected.delete(card.id);
      else selected.add(card.id);
      button.setAttribute('aria-pressed', String(selected.has(card.id)));
    };
    return { ...card, slot, button, used: false };
  });

  function lock(busy: boolean) {
    input.disabled = send.disabled = busy;
    for (const card of cards) card.button.disabled = busy || card.used;
  }
  function entry(name: string, text: string, citations: Citation[] = []) {
    const item = add(log, 'article', '', name === 'You' ? 'player' : '');
    add(item, 'strong', name);
    add(item, 'p', text);
    sources(item, citations);
    log.scrollTop = log.scrollHeight;
  }

  function speak(lines: Line[], citations: Citation[], done: () => void, immediate = false) {
    let i = 0;
    function next() {
      const line = lines[i++];
      if (!line) return done();
      entry('God of Comics', line.text, i === 1 ? citations : []);
      // A new argument can interrupt the last engraving. Keep the intro and
      // multi-line transitions ordered, but never lock typing for a finished reply.
      if (immediate && i === lines.length) {
        scene.speak(line.text, () => {});
        done();
      } else scene.speak(line.text, next);
    }
    next();
  }

  const timings: number[] = [];
  function finish(won: boolean) {
    flow.accept(won ? { stage: 'COUNTER', k: 1 } : { stage: 'THROWN_OUT' });
    window.removeEventListener('keydown', hotkey);
    controls.remove();
    hand.remove();
    const end = add(parent, 'section', '', 'verdict');
    end.setAttribute('role', 'status');
    scene.resize();
    add(end, 'h2', won ? 'Counter round coming' : 'Thrown out');
    add(end, 'p', won ? 'You broke his ego.' : 'He still holds the throne.');
    const again = add(end, 'a', start.runsLeft ? 'Argue again ↗' : 'Return to title ↗');
    again.href = start.runsLeft ? location.href : '/';
    if (timings.length) {
      const report = add(end, 'details');
      add(report, 'summary', 'Reply times');
      add(report, 'p', `${timings.map((ms) => (ms / 1000).toFixed(3)).join(' · ')} s`);
    }
    again.focus();
    log.scrollTop = log.scrollHeight;
  }

  let seq = 0;
  function receive(reply: Reply) {
    seq = reply.seq + 1;
    scene.react(reply.bossState, reply.reactions);
    const q = Math.floor(reply.seq / 2) + 1;
    const t = (reply.seq % 2) + 1;
    safeText(message, '');
    speak(reply.lines, reply.citations, () => {
      if (reply.stage !== 'debate') return finish(reply.stage === 'counter');
      flow.accept({ stage: 'DEBATE', q, t });
      safeText(progress, `Question ${q} of 5`);
      safeText(message, t === 1 ? 'Argue the other side.' : 'One follow-up. Answer his rebuttal.');
      safeText(send, t === 1 ? 'Argue ↵' : 'Follow up ↵');
      safeText(help, 'Enter to send · Shift + Enter for a new line');
      lock(false);
      input.focus();
    }, reply.stage === 'debate');
  }

  async function submit() {
    const sent = performance.now();
    lock(true);
    const text = input.value.trim();
    const cardIds = [...selected];
    safeText(message, seq ? 'He’s weighing your argument…' : 'The first question awaits…');
    let reply: Reply;
    try {
      reply = await api.turn({
        runId: start.runId,
        stage: seq ? 'debate' : 'hall',
        seq,
        input: { text, via: 'typed' },
        cardIds,
      });
    } catch (error) {
      // Freeze the exact request. A lost success is replayed by sequence.
      safeText(
        message,
        error instanceof Error && error.name === 'PlayError'
          ? error.message
          : 'Couldn’t reach the throne. Retry this turn.',
      );
      safeText(help, 'Your answer and cards are saved for retry.');
      safeText(send, 'Retry');
      send.disabled = false;
      return;
    }
    if (seq) {
      entry(
        'You',
        text,
        cards.filter((c) => selected.has(c.id)).flatMap((c) => c.citations),
      );
      for (const card of cards) {
        if (!selected.has(card.id)) continue;
        card.used = true;
        card.button.setAttribute('aria-pressed', 'false');
        card.slot.classList.add('spent');
        safeText(card.button, `Played · ${card.title}`);
      }
      selected.clear();
      input.value = '';
    }
    receive(reply);
    // End on the first frame containing the reply, independently of the engraving.
    if (reply.seq > 0)
      requestAnimationFrame(() => {
        const sample = performance.measure('throne.send-to-text', { start: sent });
        timings.push(sample.duration);
      });
  }

  send.onclick = () => {
    if (send.disabled || flow.gated || (seq && !input.value.trim())) return;
    if (seq) scene.write(input.value, false);
    void submit();
  };
  input.oninput = () => scene.write(input.value, true);
  input.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send.click();
    } else if (event.key === 'Escape') input.blur();
  };
  function hotkey(event: KeyboardEvent) {
    if (
      flow.gated ||
      input.disabled ||
      event.target === input ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.repeat
    )
      return;
    if (event.code === 'KeyT') {
      event.preventDefault();
      input.focus();
    } else if (/^[1-4]$/.test(event.key)) cards[Number(event.key) - 1].button.click();
  }
  window.addEventListener('keydown', hotkey);
  lock(true);
  speak(start.lines, [], () => void submit());
}
