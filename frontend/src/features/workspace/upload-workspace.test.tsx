import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { UploadWorkbench } from "@/features/workspace/upload-workspace";

function setupMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("UploadWorkbench validation and honest waiting panel (UI-08)", () => {
  beforeEach(() => {
    setupMatchMedia();
  });

  it("rejects unsupported file formats with a calm inline message", () => {
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={() => {}} onTryDemo={() => {}} demoLoading={false} />
      </MotionPreferencesProvider>,
    );

    const capInput = screen.getByLabelText(/Cap table/i) as HTMLInputElement;
    const badFile = new File(["not csv"], "cap_table.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    fireEvent.change(capInput, { target: { files: [badFile] } });

    expect(
      screen.getByText(/cap_table\.xlsx is not an accepted format/i),
    ).toBeInTheDocument();
  });

  it("rejects uploads larger than 4 MB", () => {
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={() => {}} onTryDemo={() => {}} demoLoading={false} />
      </MotionPreferencesProvider>,
    );

    const deckInput = screen.getByLabelText(/Pitch deck/i) as HTMLInputElement;
    const hugeContent = new Uint8Array(4 * 1024 * 1024 + 100);
    const hugeFile = new File([hugeContent], "deck.md", { type: "text/markdown" });

    fireEvent.change(deckInput, { target: { files: [hugeFile] } });

    expect(
      screen.getByText(/deck\.md pushes total upload above 4 MB/i),
    ).toBeInTheDocument();
  });

  it("renders an honest waiting panel with elapsed time and no fake completed stages", () => {
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={() => {}} onTryDemo={() => {}} demoLoading />
      </MotionPreferencesProvider>,
    );

    expect(screen.getByText(/Reading 4 files, 0:00/i)).toBeInTheDocument();
    expect(screen.queryByText(/Step 1 complete/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("adds investor updates chosen one at a time and replaces a file with the same name", () => {
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={() => {}} onTryDemo={() => {}} demoLoading={false} />
      </MotionPreferencesProvider>,
    );

    const updatesInput = screen.getByLabelText(/Investor updates/i) as HTMLInputElement;
    const sep = new File(["# Sep"], "2026-09.md", { type: "text/markdown" });
    const oct = new File(["# Oct"], "2026-10.md", { type: "text/markdown" });
    fireEvent.change(updatesInput, { target: { files: [sep] } });
    fireEvent.change(updatesInput, { target: { files: [oct] } });
    fireEvent.change(updatesInput, { target: { files: [oct] } });

    expect(screen.getAllByRole("button", { name: /^Remove 2026-/ })).toHaveLength(2);
  });

  it("refuses more than 12 investor updates", () => {
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={() => {}} onTryDemo={() => {}} demoLoading={false} />
      </MotionPreferencesProvider>,
    );

    const updatesInput = screen.getByLabelText(/Investor updates/i) as HTMLInputElement;
    const files = Array.from({ length: 13 }, (_, i) =>
      new File([`# ${i}`], `2026-${String(i + 1).padStart(2, "0")}-x.md`, { type: "text/markdown" }),
    );
    fireEvent.change(updatesInput, { target: { files } });

    expect(screen.getByText(/Upload at most 12 investor updates/i)).toBeInTheDocument();
  });
});
