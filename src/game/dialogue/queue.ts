import type { Line } from '../../../shared/api';

function staticAudio(line: Line) {
  if (line.audio?.kind !== 'static') return;
  const url = URL.parse(line.audio.src, location.origin);
  if (!url || url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
  const audio = new Audio(url.href);
  let finished = false;
  const finish = () => {
    finished = true;
  };
  audio.onended = audio.onerror = finish;
  audio.play().catch(finish);
  return {
    done: () => finished,
    stop() {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    },
  };
}

// One clock for text-only lines and audio. Failed or blocked playback falls back
// to reading time. A stalled download must never block the following turn.
export function dialogueQueue(show: (line: Line | null) => void) {
  const pending: Line[] = [];
  let audio: ReturnType<typeof staticAudio>;
  let remaining: number | undefined;
  function next() {
    audio?.stop();
    const line = pending.shift();
    remaining = line && Math.max(4, line.text.length / 16);
    audio = line && staticAudio(line);
    show(line ?? null);
  }
  return {
    play(lines: readonly Line[]) {
      pending.push(...lines);
      if (remaining === undefined && pending.length) next();
    },
    get busy() {
      return remaining !== undefined;
    },
    update(dt: number) {
      if (remaining === undefined) return;
      remaining -= dt;
      if (remaining <= 0 && (!audio || audio.done() || remaining <= -30)) next();
    },
    clear() {
      pending.length = 0;
      next();
    },
  };
}
