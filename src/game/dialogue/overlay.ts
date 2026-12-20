import { safeText } from '../../ui/safeText';

export function dialogueOverlay(
  parent: HTMLElement,
  transcript: (text: string, final: boolean) => void,
) {
  const overlay = document.createElement('section');
  overlay.className = 'dialogue';
  const caption = document.createElement('p');
  caption.setAttribute('aria-live', 'polite');
  caption.setAttribute('aria-atomic', 'true');
  const name = document.createElement('strong');
  const words = document.createElement('span');
  caption.append(name, words);
  const input = document.createElement('input');
  input.hidden = true;
  input.autocomplete = 'off';
  input.placeholder = 'Type your answer · Enter to send · Esc to cancel';
  input.setAttribute('aria-label', 'Your answer');
  overlay.append(caption, input);
  parent.append(overlay);
  function keydown(event: KeyboardEvent) {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (input.hidden) {
      if (event.code !== 'KeyT' || event.repeat || parent.hidden) return;
      event.preventDefault();
      input.hidden = false;
      input.focus();
      transcript('', false);
    } else if (event.key === 'Enter' || event.key === 'Escape') {
      const value = event.key === 'Enter' ? input.value.trim() : '';
      if (event.key === 'Enter' && !value) return;
      event.preventDefault();
      input.value = '';
      input.hidden = true;
      transcript(value, true);
    }
  }
  input.oninput = () => transcript(input.value, false);
  window.addEventListener('keydown', keydown);
  return {
    subtitle(speaker: string, text: string) {
      safeText(name, speaker);
      safeText(words, text);
      caption.hidden = !text;
    },
    dispose() {
      window.removeEventListener('keydown', keydown);
      overlay.remove();
    },
  };
}
