import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Template from "@/app/template";

vi.mock("next/navigation", () => ({ usePathname: () => "/workspace" }));

describe("Template", () => {
  it("paints the first page at once and plays the entrance only on later navigations", () => {
    const first = render(<Template>Workspace</Template>);
    expect(first.container.firstElementChild).not.toHaveClass("pr-screen-enter");
    first.unmount();

    const next = render(<Template>Workspace</Template>);
    expect(next.container.firstElementChild).toHaveClass("pr-screen-enter");
  });
});
