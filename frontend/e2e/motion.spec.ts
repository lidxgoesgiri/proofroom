import { expect, test } from "@playwright/test";

test.describe("Landing scroll story and motion acceptance (UI-01 to UI-05)", () => {
  test("UI-01 & UI-02: desktop landing scrolls cleanly with persistent Try the demo button", async ({
    page,
    browserName,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop scroll test");
    void browserName;

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { level: 1, name: /AI reads\. Code checks\. You decide\./i }),
    ).toBeVisible();

    const headerDemoBtn = page.getByTestId("header-try-demo");
    await expect(headerDemoBtn).toBeVisible();

    // Scroll through 5 positions down to #start and confirm sticky Try the demo stays visible
    const totalHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    const fractions = [0, 0.2, 0.45, 0.72, 0.95];

    for (const frac of fractions) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.round(totalHeight * frac));
      await page.waitForTimeout(250);
      await expect(headerDemoBtn).toBeInViewport();
    }

    // Confirm Start panel and key Brindille SAS demo numbers are present
    await expect(page.locator("#start")).toBeVisible();
    await expect(page.getByText("ARR_VS_MRR").first()).toBeVisible();
    await expect(page.getByText("504,000 EUR").first()).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test("UI-03: system reduced-motion disables pinning and shows all scene copy", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop reduced motion test");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForTimeout(300);

    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect(page.locator(".pin-spacer")).toHaveCount(0);

    await expect(
      page.getByText(/Your data room: a deck, a cap table, a model and an investor update\./i),
    ).toBeVisible();
    await expect(
      page.getByText(/The model only reads\. Every number comes with the exact sentence it came from\./i),
    ).toBeVisible();
    await expect(
      page.getByText(/Nine fixed rules compare the numbers\. No model decides here\./i),
    ).toBeVisible();
    await expect(
      page.getByText(/Nothing is preselected\. You pick the true value and attach the evidence\./i),
    ).toBeVisible();
    await expect(
      page.getByText(/Export unlocks when every critical conflict has a decision\./i),
    ).toBeVisible();
  });

  test("UI-03: footer Reduce motion toggle reverts pins dynamically", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop toggle test");

    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForTimeout(400);

    const toggle = page.getByRole("switch", { name: /Reduce motion/i });
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    await page.waitForTimeout(250);

    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect(page.locator(".pin-spacer")).toHaveCount(0);
  });

  test("UI-04: mobile layout (390x844) stacks scenes with no pinning and no horizontal overflow", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-mobile", "Mobile layout test");

    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForTimeout(350);

    await expect(page.locator(".pin-spacer")).toHaveCount(0);
    await expect(page.getByTestId("header-try-demo")).toBeInViewport();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("UI-05: first Tab focuses skip link and Enter jumps to Start panel", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Keyboard navigation test");

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "networkidle" });

    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: /Skip to the demo/i });
    await expect(skipLink).toBeFocused();

    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    await expect(page.locator("#start-heading")).toBeInViewport();

    // Progress rail buttons are keyboard reachable
    const rail = page.getByRole("navigation", { name: /Story progress/i });
    await expect(rail.getByRole("button", { name: "Read" })).toBeVisible();
    await expect(rail.getByRole("button", { name: "Check" })).toBeVisible();
    await expect(rail.getByRole("button", { name: "Decide" })).toBeVisible();
  });
});

test.describe("Review export gate and 422 problem+json handling (UI-07)", () => {
  test("UI-07: Export stays disabled until count reaches 0, handles 422 detail, then exports", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop gate test");

    const seedRun = {
      run_id: "run_e2e01",
      facts: [
        {
          id: "deck.md#slide-3:arr",
          fact: "arr",
          value: 380000,
          unit: "EUR/year",
          as_of: "2026-10",
          source: { doc: "deck.md", location: "Slide 3", quote: "€380k ARR" },
          extracted_by: "regex",
        },
        {
          id: "updates/2026-10.md#line-5:arr",
          fact: "arr",
          value: 504000,
          unit: "EUR/year",
          as_of: "2026-10",
          source: {
            doc: "updates/2026-10.md",
            location: "Line 5",
            quote: "ARR run-rate €504k",
          },
          extracted_by: "regex",
        },
      ],
      conflicts: [
        {
          id: "C-01",
          rule: "ARR_VS_MRR",
          severity: "critical",
          fact: "arr",
          unit: "EUR/year",
          as_of: "2026-10",
          facts: ["deck.md#slide-3:arr", "updates/2026-10.md#line-5:arr"],
          options: [
            {
              fact_id: "deck.md#slide-3:arr",
              doc: "deck.md",
              location: "Slide 3",
              quote: "€380k ARR",
              value: 380000,
              derived: false,
              formula: null,
            },
            {
              fact_id: "updates/2026-10.md#line-5:arr",
              doc: "updates/2026-10.md",
              location: "Line 5",
              quote: "ARR run-rate €504k",
              value: 504000,
              derived: false,
              formula: null,
            },
          ],
          detail: "€380,000 (deck.md, Slide 3) vs €504,000 (updates/2026-10.md, Line 5)",
        },
      ],
      not_checked: ["Bank statements"],
      usage: {
        mode: "cache",
        model: null,
        llm_calls: 0,
        tokens: 0,
        quotes_checked: 2,
        quotes_rejected: 0,
        duration_ms: 8,
      },
      signature: "mock-signature",
    };

    await page.route("**/api/v1/runs/preview", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          resolved_value: 504000,
          affected_facts: [],
          documents_to_fix: [
            {
              doc: "deck.md",
              location: "Slide 3",
              fact: "arr",
              current: 380000,
              should_be: 504000,
              note: "Replace €380,000 with €504,000",
              conflict_id: "C-01",
            },
          ],
        }),
      });
    });

    let exportCalls = 0;
    await page.route("**/api/v1/exports", async (route) => {
      exportCalls += 1;
      if (exportCalls === 1) {
        await route.fulfill({
          status: 422,
          contentType: "application/problem+json",
          body: JSON.stringify({
            type: "https://proofroom.example/problems/checkpoint-incomplete",
            title: "Checkpoint incomplete",
            status: 422,
            detail: "Decide all critical conflicts and add evidence before export (1 left).",
            undecided_critical: ["C-01"],
            missing_evidence: [],
            invalid_decisions: [],
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          fact_sheet_md: "# Fact sheet\n",
          fact_sheet: [
            {
              fact: "arr",
              value: 504000,
              unit: "EUR/year",
              as_of: "2026-10",
              source: "updates/2026-10.md, Line 5",
              evidence: "Stripe export, Oct 2026 (accounting)",
              decision: "C-01 (choose_value)",
              definitions: null,
            },
          ],
          readiness_report_md: "# Data room readiness report\n",
          fix_list: [
            {
              doc: "deck.md",
              location: "Slide 3",
              fact: "arr",
              current: 380000,
              should_be: 504000,
              note: "Replace €380,000 with €504,000",
              conflict_id: "C-01",
            },
          ],
          fix_list_csv: "doc,location,fact,current,should_be,note,conflict_id\n",
          decision_log: [
            {
              conflict_id: "C-01",
              rule: "ARR_VS_MRR",
              severity: "critical",
              fact: "arr",
              as_of: "2026-10",
              type: "choose_value",
              value: 504000,
              chosen_fact: "updates/2026-10.md#line-5:arr",
              definitions: null,
              evidence: { document: "Stripe export, Oct 2026", kind: "accounting" },
              reason: null,
              decided_at: "2026-12-10T09:00:00.000Z",
            },
          ],
        }),
      });
    });

    await page.addInitScript((runData) => {
      window.sessionStorage.setItem("proofroom:active-run", JSON.stringify(runData));
      window.sessionStorage.setItem("proofroom:active-decisions", JSON.stringify({}));
    }, seedRun);

    await page.goto("/review", { waitUntil: "networkidle" });

    // Gate starts locked with 1 critical conflict left
    await expect(page.getByTestId("critical-left-count")).toHaveText("1");
    const exportBtn = page.getByTestId("export-button");
    await expect(exportBtn).toBeDisabled();

    // Decide the critical conflict with evidence
    const card = page.locator("#conflict-C-01");
    const radios = card.getByRole("radio");
    await radios.nth(1).check();
    await card.getByLabel(/Supporting evidence/i).fill("Stripe export, Oct 2026");
    await card.getByRole("button", { name: /^Decide$/i }).click();

    // Gate unlocks
    await expect(page.getByTestId("critical-left-count")).toHaveText("0");
    await expect(exportBtn).toBeEnabled();

    // Mocked 422 response renders RFC 9457 detail right above Export button
    await exportBtn.click();
    await expect(page.getByTestId("export-gate-problem")).toContainText(
      "Decide all critical conflicts and add evidence before export (1 left).",
    );

    // Second click succeeds and opens /report with Exported toast
    await exportBtn.click();
    await expect(page).toHaveURL(/\/report/);
    await expect(page.getByRole("status")).toContainText("Exported");
    await expect(page.getByText("Verified fact sheet")).toBeVisible();
  });
});
