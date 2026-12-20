// DOM and Troika both accept literal strings. Neither path parses markup.
export function safeText(target: Element | { text: string }, value: string): void {
  if ('textContent' in target) target.textContent = value;
  else target.text = value;
}
