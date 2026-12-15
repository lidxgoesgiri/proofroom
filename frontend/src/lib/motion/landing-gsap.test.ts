import { afterEach, describe, expect, it, vi } from "vitest";

function setViewport({ wide = false, scrollY = 0 }) {
  Object.defineProperty(window, "scrollY", { value: scrollY, configurable: true });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({ matches: wide && query === "(min-width: 1024px)", media: query }),
  });
}

// The start is a module-level promise: load a fresh copy of the module for each case.
async function freshStart() {
  vi.resetModules();
  return (await import("@/lib/motion/landing-gsap")).whenScrollStoryStarts;
}

describe("whenScrollStoryStarts", () => {
  afterEach(() => setViewport({}));

  it("holds the scroll story on a phone until the reader first moves", async () => {
    setViewport({});
    const whenScrollStoryStarts = await freshStart();
    let started = false;
    void whenScrollStoryStarts().then(() => {
      started = true;
    });

    await Promise.resolve();
    expect(started).toBe(false);

    window.dispatchEvent(new Event("touchstart"));
    await Promise.resolve();
    expect(started).toBe(true);
  });

  it("starts at once on a wide screen or a page that opens already scrolled", async () => {
    setViewport({ wide: true });
    await expect((await freshStart())()).resolves.toBeUndefined();

    setViewport({ scrollY: 900 });
    await expect((await freshStart())()).resolves.toBeUndefined();
  });
});
