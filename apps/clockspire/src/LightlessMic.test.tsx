/**
 * Microphone blow exit for the Lightless Hour. A fake microphone feeds levels; no real device.
 */
import { createLightlessBlowDetector, LightlessHour, openBlowMicrophone, type BlowMicrophone } from '@entropy/ui';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function fakeMic(levels: (t: number) => number) {
  let t = 0;
  const mic: BlowMicrophone & { stopped: number } = {
    stopped: 0,
    level: () => levels((t += 50)),
    stop() {
      mic.stopped += 1;
    },
  };
  return mic;
}

async function setup(openMic: () => Promise<BlowMicrophone>) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<LightlessHour reveals={[{ id: 'x', text: 'A real reveal.' }]} realmName="Clockspire" openMic={openMic} />));
  const click = async (text: string) => {
    const b = [...container.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent?.trim() === text);
    if (!b) throw new Error(`no button ${text}`);
    await act(async () => b.click());
  };
  await click('Enter the Lightless Hour: walk the stopped clocks by candlelight');
  await click('Light my candle');
  const dark = () => container.querySelector('[data-testid="lightless"]') !== null;
  const text = () => container.textContent ?? '';
  return { container, click, dark, text, tick: (ms: number) => act(() => vi.advanceTimersByTime(ms)) };
}

describe('Lightless Hour microphone exit', () => {
  it('asks for the microphone only after the button is pressed', async () => {
    const open = vi.fn(async () => fakeMic(() => 0));
    const ui = await setup(open);
    expect(open).not.toHaveBeenCalled();
    await ui.click('Use my microphone to blow out the flame (optional)');
    expect(open).toHaveBeenCalledTimes(1);
    expect(ui.text()).toContain('Listening, in this page only.');
  });

  it('permission denied: explains it, stays dark, and the keyboard exit still works', async () => {
    const ui = await setup(async () => {
      throw new DOMException('denied', 'NotAllowedError');
    });
    await ui.click('Use my microphone to blow out the flame (optional)');
    expect(ui.container.querySelector('[role="alert"]')?.textContent).toContain('Microphone permission was denied');
    expect(ui.dark()).toBe(true);
    await ui.click('Return to light');
    expect(ui.dark()).toBe(false);
  });

  it('no microphone available: a clear message (real opener with no media devices)', async () => {
    await expect(openBlowMicrophone(undefined)).rejects.toMatchObject({ name: 'NotFoundError' });
    const ui = await setup(() => openBlowMicrophone(undefined));
    await ui.click('Use my microphone to blow out the flame (optional)');
    expect(ui.container.querySelector('[role="alert"]')?.textContent).toContain('No microphone is available');
  });

  it('silence and short noise bursts do not exit', async () => {
    // Quiet, with a 100 ms spike every second: shorter than the 250 ms a blow must last.
    const mic = fakeMic((t) => (t % 1_000 < 100 ? 0.6 : 0.02));
    const ui = await setup(async () => mic);
    await ui.click('Use my microphone to blow out the flame (optional)');
    ui.tick(5_000);
    expect(ui.dark()).toBe(true);
    expect(mic.stopped).toBe(0);
  });

  it('a sustained blow exits and stops the microphone', async () => {
    const mic = fakeMic((t) => (t > 500 ? 0.5 : 0.01));
    const ui = await setup(async () => mic);
    await ui.click('Use my microphone to blow out the flame (optional)');
    ui.tick(1_200);
    expect(ui.dark()).toBe(false);
    expect(mic.stopped).toBeGreaterThanOrEqual(1);
  });

  it('cleanup: stopping, leaving by keyboard and unmounting all stop the microphone', async () => {
    const mic = fakeMic(() => 0);
    const ui = await setup(async () => mic);
    await ui.click('Use my microphone to blow out the flame (optional)');
    await ui.click('Stop the microphone');
    expect(mic.stopped).toBe(1);
    const mic2 = fakeMic(() => 0);
    const ui2 = await setup(async () => mic2);
    await ui2.click('Use my microphone to blow out the flame (optional)');
    await ui2.click('Return to light');
    expect(mic2.stopped).toBe(1);
    const mic3 = fakeMic(() => 0);
    const ui3 = await setup(async () => mic3);
    await ui3.click('Use my microphone to blow out the flame (optional)');
    act(() => root?.unmount());
    root = undefined;
    expect(mic3.stopped).toBe(1);
  });

  it('the detector needs a sustained level and respects the cooldown', () => {
    const detect = createLightlessBlowDetector();
    expect(detect(0.5, 0)).toBe(false);
    expect(detect(0.5, 260)).toBe(true);
    expect(detect(0.5, 600)).toBe(false);
    expect(detect(0.01, 700)).toBe(false);
  });
});
