import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { UploadWorkbench } from "@/features/workspace/upload-workspace";
import { getDemoDocuments, triggerDownload } from "@/lib/api/client";

vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  triggerDownload: vi.fn(),
  getDemoDocuments: vi.fn(),
}));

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

describe("UploadWorkbench bring-your-own key", () => {
  beforeEach(() => {
    setupMatchMedia();
    window.sessionStorage.clear();
  });

  it("lets the founder pick Groq or OpenRouter and sends only that provider's header", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ run_id: "run_x", facts: [], conflicts: [] }), { status: 200 }),
    );
    const onRunComplete = vi.fn();
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={onRunComplete} onTryDemo={() => {}} demoLoading={false} />
      </MotionPreferencesProvider>,
    );

    const file = (name: string) => new File(["x"], name, { type: "text/plain" });
    fireEvent.change(screen.getByLabelText(/Cap table/i), { target: { files: [file("cap_table.csv")] } });
    fireEvent.change(screen.getByLabelText(/Financial model/i), { target: { files: [file("financial_model.csv")] } });
    fireEvent.change(screen.getByLabelText(/Pitch deck/i), { target: { files: [file("deck.md")] } });

    fireEvent.click(screen.getByRole("button", { name: /use your own Groq or OpenRouter API key/i }));
    fireEvent.click(screen.getByLabelText(/^OpenRouter$/i));
    fireEvent.change(screen.getByLabelText(/OpenRouter API key/i), { target: { value: " sk-or-test " } });
    fireEvent.click(screen.getByRole("button", { name: /Run tie-out check/i }));

    await vi.waitFor(() => expect(onRunComplete).toHaveBeenCalled());
    const headers = fetchSpy.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers["X-OpenRouter-Key"]).toBe("sk-or-test");
    expect(headers).not.toHaveProperty("X-Groq-Key");
    fetchSpy.mockRestore();
  });
});

describe("UploadWorkbench blank templates", () => {
  beforeEach(() => setupMatchMedia());

  it("downloads a blank file per slot with headers and labels but no number", () => {
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={() => {}} onTryDemo={() => {}} demoLoading={false} />
      </MotionPreferencesProvider>,
    );

    for (const name of ["deck.md", "cap_table.csv", "financial_model.csv", "YYYY-MM.md"]) {
      fireEvent.click(screen.getByRole("button", { name: `Download blank ${name}` }));
      const [content, filename] = vi.mocked(triggerDownload).mock.calls.at(-1)!;
      expect(filename).toBe(name);
      // a digit would become a fact and could raise a conflict; slide headings are titles, never a source
      expect(content.replace(/^## Slide \d+/gm, "")).not.toMatch(/\d/);
    }
  });
});

describe("UploadWorkbench key safety", () => {
  beforeEach(() => {
    setupMatchMedia();
    window.sessionStorage.clear();
  });

  it("never sends a key to the other provider: switching clears it, a mismatched prefix is refused", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={() => {}} onTryDemo={() => {}} demoLoading={false} />
      </MotionPreferencesProvider>,
    );
    const file = (name: string) => new File(["x"], name, { type: "text/plain" });
    fireEvent.change(screen.getByLabelText(/Cap table/i), { target: { files: [file("cap_table.csv")] } });
    fireEvent.change(screen.getByLabelText(/Financial model/i), { target: { files: [file("financial_model.csv")] } });
    fireEvent.change(screen.getByLabelText(/Pitch deck/i), { target: { files: [file("deck.md")] } });
    fireEvent.click(screen.getByRole("button", { name: /use your own Groq or OpenRouter API key/i }));

    fireEvent.change(screen.getByLabelText(/Groq API key/i), { target: { value: "gsk_secret" } });
    fireEvent.click(screen.getByLabelText(/^OpenRouter$/i));
    expect(screen.getByLabelText(/OpenRouter API key/i)).toHaveValue("");

    fireEvent.change(screen.getByLabelText(/OpenRouter API key/i), { target: { value: "gsk_secret" } });
    fireEvent.click(screen.getByRole("button", { name: /Run tie-out check/i }));
    expect(screen.getByText(/looks like a Groq key/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("downloads all three sample investor updates, so the 22-conflict demo can be rebuilt from this page", async () => {
    const user = userEvent.setup();
    vi.mocked(getDemoDocuments).mockResolvedValueOnce({
      cap_table: "",
      financial_model: "",
      deck: "",
      deck_name: "deck.md",
      updates: { "2026-11.md": "nov", "2026-09.md": "sep", "2026-10.md": "oct" },
    });
    vi.mocked(triggerDownload).mockClear();
    render(
      <MotionPreferencesProvider>
        <UploadWorkbench onRunComplete={() => {}} onTryDemo={() => {}} demoLoading={false} />
      </MotionPreferencesProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Download sample updates" }));
    expect(vi.mocked(triggerDownload).mock.calls.map(([content, name]) => [name, content])).toEqual([
      ["2026-09.md", "sep"],
      ["2026-10.md", "oct"],
      ["2026-11.md", "nov"],
    ]);
    expect(
      // the browser may hold the 2nd and 3rd file behind a "multiple downloads" prompt: claim only what was started
      await screen.findByText(
        "Started 3 sample downloads (2026-09.md, 2026-10.md, 2026-11.md). If your browser asks, allow multiple downloads.",
      ),
    ).toBeInTheDocument();
  });
});
