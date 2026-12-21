import { safeText } from '../../ui/safeText';
import { dialogueQueue } from '../dialogue/queue';
import { type Souvenir, souvenirs } from './displays';
import type { Card, Inspect } from './inspect';

function element(tag: string, parent: HTMLElement, className = '') {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

export function evidencePanel(parent: HTMLElement, inspect: Inspect) {
  const hud = element('section', parent, 'evidence');
  hud.hidden = true;
  const prompt = element('p', hud, 'proximity');
  prompt.setAttribute('role', 'status');
  const panel = element('section', hud, 'inspection');
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');
  const treatment = element('small', panel);
  const title = element('h2', panel, 'item-name');
  const blurb = element('p', panel);
  const detail = element('div', panel, 'offer');
  const action = element('p', panel, 'instruction');
  const hint = element('small', panel);
  safeText(hint, 'E · Close');
  const hand = element('ol', hud);
  hand.setAttribute('aria-label', 'Evidence cards');
  const slots = Array.from({ length: 4 }, (_, index) => {
    const slot = element('li', hand);
    safeText(element('kbd', slot), String(index + 1));
    const label = element('span', slot);
    safeText(label, 'Empty');
    return { slot, label, id: undefined as string | undefined };
  });
  const caption = element('p', hud, 'relic-line');
  caption.setAttribute('role', 'status');
  const speaker = element('strong', caption);
  const words = element('span', caption);
  const queue = dialogueQueue((line) => {
    safeText(speaker, line?.speaker ?? '');
    safeText(words, line?.text ?? '');
    caption.hidden = !line;
  });
  caption.hidden = true;

  let nearby: Souvenir | undefined;
  let offer: Card | undefined;
  let pending = false;
  const free = () => slots.findIndex((slot) => !slot.id);
  function fill(index: number, id?: string, name = 'Empty') {
    const slot = slots[index];
    slot.id = id;
    slot.slot.classList.toggle('filled', !!id);
    safeText(slot.label, name);
  }
  function restore(held: string[]) {
    // The server appends replacements. Keep the player's chosen slot order.
    slots.forEach(({ id }, index) => {
      if (id && !held.includes(id)) fill(index);
    });
    for (const id of held) {
      if (!slots.some((s) => s.id === id)) {
        fill(free(), id, souvenirs.find((item) => item.id === id)?.name ?? id);
      }
    }
  }
  function showPrompt() {
    prompt.hidden = !nearby || !panel.hidden || queue.busy;
    if (nearby)
      safeText(prompt, `E · ${nearby.sealed ? 'Press glass' : 'Inspect'} · ${nearby.name}`);
  }
  function showCard(card: Card) {
    detail.replaceChildren();
    safeText(element('small', detail), 'Evidence');
    safeText(element('p', detail, 'fact'), card.text);
    for (const source of card.citations) safeText(element('cite', detail), source.label);
    offer = slots.some((s) => s.id === card.id) ? undefined : card;
    safeText(
      action,
      !offer ? 'In your hand' : free() < 0 ? 'Swap · Choose slot 1–4' : 'Enter · Take card',
    );
    hand.classList.toggle('swapping', !!offer && free() < 0);
  }

  async function request(item: Souvenir, index?: number) {
    pending = true;
    hint.hidden = true;
    safeText(action, index === undefined ? 'Inspecting…' : 'Taking card…');
    try {
      const drop = index === undefined ? undefined : slots[index].id;
      const { card, line, held } = await inspect(item, index === undefined, drop);
      if (held) restore(held);
      if (item.sealed) {
        if (!line || card) throw new Error('Invalid relic response');
        panel.hidden = true;
        queue.play([line]);
        return;
      }
      if (line) safeText(blurb, line.text);
      if (!card) {
        offer = undefined;
        detail.replaceChildren();
        hand.classList.remove('swapping');
        safeText(action, 'No card for this mode.');
        return;
      }
      if (card.id !== item.id) throw new Error('Unexpected card');
      if (index !== undefined) fill(index, card.id, card.title);
      showCard(card);
    } catch {
      offer = undefined;
      hand.classList.remove('swapping');
      safeText(action, 'Could not inspect. Close and try again.');
    } finally {
      pending = false;
      hint.hidden = false;
      showPrompt();
    }
  }

  return {
    get open() {
      return !panel.hidden;
    },
    update(visible: boolean, target: Souvenir | undefined, dt: number) {
      hud.toggleAttribute('hidden', !visible);
      if (!visible) return;
      const speaking = queue.busy;
      queue.update(dt);
      if (queue.busy && target && target !== nearby) queue.clear();
      if (!panel.hidden || (target === nearby && speaking === queue.busy)) return;
      nearby = target;
      showPrompt();
    },
    async press(key: 'inspect' | 'take' | number) {
      if (hud.hidden || pending || !nearby) return;
      if (key === 'inspect') {
        if (!panel.hidden) {
          panel.hidden = true;
          offer = undefined;
          hand.classList.remove('swapping');
          showPrompt();
          return;
        }
        if (queue.busy) return;
        panel.hidden = false;
        showPrompt();
        safeText(treatment, nearby.treatment);
        safeText(title, nearby.name);
        safeText(blurb, nearby.blurb);
        detail.replaceChildren();
        await request(nearby);
      } else if (offer) {
        const empty = free();
        if (key === 'take' && empty >= 0) await request(nearby, empty);
        if (typeof key === 'number' && empty < 0 && slots[key - 1]) await request(nearby, key - 1);
      }
    },
  };
}
