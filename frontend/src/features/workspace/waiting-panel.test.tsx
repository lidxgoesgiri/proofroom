import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HonestWaitingPanel } from "@/features/workspace/waiting-panel";

describe("HonestWaitingPanel live announcements", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("announces milestones at 0, 30 and 60 seconds, not every tick of the timer", () => {
    const { container } = render(<HonestWaitingPanel fileNames={["deck.md", "cap_table.csv"]} />);
    const live = container.querySelectorAll('[aria-live="polite"]');
    expect(live).toHaveLength(1);
    const status = screen.getByRole("status");
    expect(status).toBe(live[0]);
    const first = status.textContent;
    expect(first).toMatch(/Reading 2 files/);

    for (const second of [1, 2, 3]) {
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.getByText(`Reading 2 files, 0:0${second}`)).toBeInTheDocument(); // the visible timer ticks
      expect(status.textContent).toBe(first); // the announcement does not
    }

    act(() => vi.advanceTimersByTime(27_000));
    expect(status.textContent).toMatch(/30 seconds/);
    act(() => vi.advanceTimersByTime(30_000));
    expect(status.textContent).toMatch(/Large files can take longer/);
  });
});
