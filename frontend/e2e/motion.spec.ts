import { expect, test } from "@playwright/test";

test.describe("v2 Obsidian & Alabaster redesign: route separation, InteractiveGrid, and live app preview", () => {
  test("Landing (/) separates upload, renders InteractiveGrid + interactive app window, and toggles themes exclusively in navbar", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop landing test");

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/", { waitUntil: "networkidle" });

    // Exact tagline in Hero
    await expect(
      page.getByRole("heading", { level: 1, name: /AI reads\. Code checks\. You decide\./i }),
    ).toBeVisible();

    // InteractiveGrid background & Rough Notation annotations mounted cleanly
    await expect(page.locator('[data-slot="interactive-grid"]').first()).toBeVisible();
    await expect(page.locator("svg.rough-annotation").first()).toBeAttached();
    await expect(page.getByTestId("scroll-progress-bar")).toBeAttached();

    // Strictly NO file upload inputs on landing page
    await expect(page.locator('input[type="file"]')).toHaveCount(0);

    // Dark-first default; toggle exists exclusively in top navbar (none in footer)
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const navToggle = page.getByTestId("navbar-theme-toggle");
    await expect(navToggle).toBeVisible();
    await expect(page.locator("footer").getByRole("switch", { name: /Dark/i })).toHaveCount(0);

    // Toggle dark -> light -> dark
    await navToggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await navToggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // Interactive embedded app window (#preview)
    const preview = page.locator("#preview");
    await expect(preview.getByText(/24\.6% variance between stated deck ARR/i)).toBeVisible();
    // WAI-ARIA tablist: arrow keys move focus and selection to the next sample conflict
    await preview.getByRole("tab", { selected: true }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(preview.getByRole("tab", { name: /Runway/i })).toBeFocused();
    await expect(preview.getByRole("tab", { name: /Runway/i })).toHaveAttribute("aria-selected", "true");
    await preview.getByRole("tab", { name: /Runway/i }).click();
    await expect(
      preview.getByText(/3\.1 months variance between deck claim and cash/i),
    ).toBeVisible();

    // Test interactive founder checkpoint inside preview window (triggers Rough Notation underline + strike-through)
    await expect(preview.getByText("Export gate locked")).toBeVisible();
    const pickState = preview.getByTestId("hero-selection-state");
    await expect(pickState).toHaveText("No default selected");
    await preview.getByRole("radio", { name: /10\.9 mo/i }).click();
    await expect(preview.getByRole("radio", { name: /10\.9 mo/i })).toHaveAttribute("aria-checked", "true");
    await expect(pickState).toHaveText("Selected: 10.9 mo");
    await preview.getByLabel(/Attach evidence: Qonto bank statement/i).check();
    await expect(preview.getByText("Decision verified")).toBeVisible();
    await expect(pickState).toHaveText("Decided");
    await expect(preview.locator("svg.rough-annotation")).toHaveCount(2);

    // Scroll scrubbing advances AuditScrubSection stages from 0 -> 2 and supports interactive scenario switching
    const scrubSection = page.getByTestId("audit-scrub-section");
    await expect(scrubSection).toBeVisible();
    await expect(page.getByTestId("audit-scrub-slider")).toBeVisible();
    await page.evaluate(() => {
      const el = document.getElementById("how-it-works");
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY;
        window.scrollTo(0, top + 1450);
      }
    });
    await expect(scrubSection).toHaveAttribute("data-scrub-stage", "2", { timeout: 5000 });
    await expect(scrubSection.getByText(/Founder verified · Export gate unlocked/i)).toBeVisible();
    await scrubSection.getByRole("tab", { name: "Runway" }).click();
    await expect(scrubSection.getByText(/Qonto bank statement, Oct 2026/i)).toBeVisible();

    // Primary CTA routes cleanly to dedicated /workspace (footer stays at full opacity after route change)
    await page.getByTestId("header-open-workspace").click();
    await expect(page).toHaveURL(/\/workspace$/);
    await expect(page.getByRole("heading", { level: 1, name: /Data room workspace/i })).toBeVisible();
    await expect(page.locator('input[type="file"]')).toHaveCount(4);
    const footerBarOpacity = await page
      .locator("footer > div > div")
      .first()
      .evaluate((el) => Number(window.getComputedStyle(el).opacity));
    expect(footerBarOpacity).toBe(1);

    // /upload alias also resolves to /workspace
    await page.goto("/upload", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/workspace$/);

    expect(consoleErrors).toEqual([]);
  });

  test("Reduced motion preference works cleanly without errors", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop reduced motion test");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect(page.locator("footer").getByRole("switch")).toHaveCount(0);
    await expect(page.getByTestId("scroll-progress-bar")).toHaveCount(0);
    await expect(page.getByTestId("audit-scrub-section")).toHaveAttribute(
      "data-scrub-stage",
      "2",
    );
  });

  test("Mobile layout (390x844) renders cleanly on / and /workspace with zero horizontal overflow", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-mobile", "Mobile layout test");

    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByTestId("navbar-theme-toggle")).toBeVisible();
    await expect(page.getByTestId("header-open-workspace")).toBeVisible();
    const landingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(landingOverflow).toBeLessThanOrEqual(1);

    await page.goto("/workspace", { waitUntil: "networkidle" });
    const wsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(wsOverflow).toBeLessThanOrEqual(1);
  });
});

test.describe("Landing header on tablet and phone (BUG-002, BUG-009)", () => {
  test("768x1024 tablet: no horizontal overflow and every header control on one line", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Sets its own viewport");

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/", { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    for (const control of [page.getByTestId("header-try-demo"), page.getByTestId("header-open-workspace")]) {
      await expect(control).toBeVisible();
      expect((await control.boundingBox())!.height).toBeLessThanOrEqual(40); // one line, not wrapped
    }
    await expect(page.getByRole("button", { name: "Open navigation menu" })).toBeVisible();
  });

  test("375x844 phone: the menu lists the four sections and Try demo, and Escape closes it", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-mobile", "Phone layout");

    await page.setViewportSize({ width: 375, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const toggle = page.getByRole("button", { name: "Open navigation menu" });
    const menu = page.locator("#landing-mobile-menu");
    await expect(menu).toBeHidden();

    await toggle.click();
    await expect(menu.getByRole("link")).toHaveText(["Product", "Workflow", "Capabilities", "Audit rules"]);
    await expect(menu.getByRole("button", { name: "Try demo" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();

    await toggle.click();
    await menu.getByRole("link", { name: "Workflow" }).click();
    await expect(menu).toBeHidden();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

const reportRun = {
  run_id: "run_e2e02",
  created_at: "2026-12-10T05:00:00+00:00",
  expires_at: "2099-12-31T00:00:00+00:00",
  rules_version: "1.0.0",
  extractor_version: "2.1.0",
  facts: [],
  conflicts: [],
  not_checked: ["Bank statements"],
  usage: { mode: "recorded", model: null, llm_calls: 0, tokens: 0, quotes_checked: 0, quotes_rejected: 0, duration_ms: 1 },
  signature: "mock-signature",
};
const reportExport = {
  fact_sheet_md: "# Fact sheet\n",
  fact_sheet: [],
  readiness_report_md: "# Data room readiness report\n",
  fix_list: [],
  fix_list_csv: "doc,location,fact,current,should_be,note,conflict_id\n",
  decision_log: [],
};

test.describe("Report toast, page titles and 404 (BUG-008, BUG-011)", () => {
  test("/report?exported=1 drops the flag, the toast fits a 375px phone, and a reload shows no toast", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-mobile", "Phone layout");

    await page.setViewportSize({ width: 375, height: 667 });
    await page.addInitScript(
      ([run, exported]) => {
        window.sessionStorage.setItem("proofroom:active-run", JSON.stringify(run));
        window.sessionStorage.setItem("proofroom:active-export", JSON.stringify(exported));
      },
      [reportRun, reportExport],
    );
    await page.goto("/report?exported=1", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/report$/);
    const toast = page.locator(".pr-toast");
    await expect(toast).toBeVisible();
    const box = (await toast.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(15);
    expect(box.x + box.width).toBeLessThanOrEqual(375 - 15);

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("Verified fact sheet")).toBeVisible();
    await expect(page.locator(".pr-toast")).toHaveCount(0);
  });

  test("review and report have their own titles and an unknown URL shows the Proofroom 404", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop");

    await page.goto("/review", { waitUntil: "networkidle" });
    await expect(page).toHaveTitle("Review — Proofroom");
    await page.goto("/report", { waitUntil: "networkidle" });
    await expect(page).toHaveTitle("Report — Proofroom");
    const missing = await page.goto("/does-not-exist", { waitUntil: "networkidle" });
    expect(missing?.status()).toBe(404);
    await expect(page).toHaveTitle("Page not found — Proofroom");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: "Back to home" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

const guardRun = {
  ...reportRun,
  run_id: "run_e2e03",
  conflicts: [
    {
      id: "C-01",
      rule: "SAME_FACT_DIFF",
      severity: "critical",
      fact: "founder_ownership",
      unit: "%",
      as_of: null,
      facts: ["cap_table.csv#sum:founder_ownership", "updates/2026-11.md#2026-11:l13:founder_ownership"],
      options: [
        {
          fact_id: "cap_table.csv#sum:founder_ownership",
          doc: "cap_table.csv",
          location: "cap_table.csv!D2:D7 (founder rows / total)",
          quote: "Founder shares divided by fully diluted shares",
          value: 66.666667,
          derived: false,
          formula: "Founder shares divided by fully diluted shares",
        },
        {
          fact_id: "updates/2026-11.md#2026-11:l13:founder_ownership",
          doc: "updates/2026-11.md",
          location: "Line 13",
          quote: "Founders hold 68% fully diluted.",
          value: 68,
          derived: false,
          formula: null,
        },
      ],
      detail: "66.67% (cap_table.csv) vs 68.0% (updates/2026-11.md, Line 13)",
    },
    {
      id: "C-08",
      rule: "OWNERSHIP_SUM",
      severity: "critical",
      fact: "fully_diluted_shares",
      unit: "shares",
      as_of: "2026-11",
      facts: ["cap_table.csv#row-8:declared_total_shares", "cap_table.csv#sum:fully_diluted_shares"],
      options: [
        {
          fact_id: "cap_table.csv#row-8:declared_total_shares",
          doc: "cap_table.csv",
          location: "cap_table.csv!D8 (total row)",
          quote: "12100000",
          value: 12100000,
          derived: false,
          formula: null,
        },
        {
          fact_id: "cap_table.csv#sum:fully_diluted_shares",
          doc: "cap_table.csv",
          location: "cap_table.csv!D2:D7 (sum)",
          quote: "Sum of shares: 12,000,000",
          value: 12000000,
          derived: true,
          formula: "sum of holder rows = 12,000,000",
        },
      ],
      detail: "Holder rows sum to 12,000,000 shares but the total row says 12,100,000",
    },
  ],
};

test.describe("Review guards (BUG-001, BUG-003)", () => {
  test("an impossible percentage is refused before any preview, and a 422 lists every rejected decision", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop review");

    let previewCalls = 0;
    await page.route("**/api/v1/runs/preview", async (route) => {
      previewCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ resolved_value: 1, affected_facts: [], documents_to_fix: [], clashes: [] }),
      });
    });
    const owners = "C-08 and C-01 give cap_table.csv (cap_table.csv!D2:D7 (founder rows / total)) different values: 66.67% vs 66.12%.";
    const deck = "C-08 and C-01 give deck.md (Slide 7) different values: 66.12% vs 66.7%.";
    await page.route("**/api/v1/exports", async (route) => {
      await route.fulfill({
        status: 422,
        contentType: "application/problem+json",
        body: JSON.stringify({
          type: "/problems/checkpoint-incomplete",
          title: "Decisions disagree",
          status: 422,
          detail: `${owners} Change one of these decisions, then export. 1 more figure(s) have the same problem.`,
          undecided_critical: [],
          missing_evidence: [],
          invalid_decisions: [
            { conflict_id: "C-08", messages: [owners, deck] },
            { conflict_id: "C-01", messages: [owners, deck] },
          ],
        }),
      });
    });
    await page.addInitScript((runData) => {
      window.sessionStorage.setItem("proofroom:active-run", JSON.stringify(runData));
      window.sessionStorage.setItem("proofroom:active-decisions", JSON.stringify({}));
    }, guardRun);
    await page.goto("/review", { waitUntil: "networkidle" });

    const ownership = page.locator("#conflict-C-01");
    await ownership.getByLabel(/Enter another value/i).check();
    await ownership.getByLabel(/Custom value/i).fill("-5");
    await expect(ownership.getByText("Percentage must be between 0 and 100")).toBeVisible();
    await page.waitForTimeout(600); // past the preview debounce
    expect(previewCalls).toBe(0);

    const decide = async (cardId: string, optionIndex: number) => {
      const card = page.locator(`#conflict-${cardId}`);
      await card.getByRole("radio").nth(optionIndex).check();
      await card.getByLabel(/Supporting evidence/i).fill("Share register, 30 Nov 2026");
      await card.getByLabel(/Evidence type/i).selectOption("legal");
      await card.getByRole("button", { name: /^Decide$/i }).click();
    };
    await decide("C-01", 0);
    await decide("C-08", 0);
    await page.getByTestId("export-button").click();

    const banner = page.getByTestId("export-gate-problem");
    await expect(banner).toContainText("Decisions disagree");
    await expect(banner).toContainText("deck.md (Slide 7)"); // beyond the first figure the detail names
    await expect(banner.getByRole("button", { name: "Go to C-08" })).toBeVisible();
    await expect(page.locator('[data-conflict-card="C-08"][data-clash="true"]')).toBeVisible();
    await banner.getByRole("button", { name: "Go to C-01" }).click();
    await expect(page.locator("#conflict-C-01")).toBeFocused();
  });
});

test.describe("Every route at every width: no CSP violation, no horizontal overflow (TECH-02, BUG-002)", () => {
  for (const width of [375, 390, 768, 1024, 1366]) {
    test(`${width}px`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "chromium-desktop", "Sets its own viewport");

      const problems: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") problems.push(msg.text());
      });
      page.on("pageerror", (err) => problems.push(err.message));
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (e) => {
          console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
        });
      });
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/", "/workspace", "/review", "/report", "/does-not-exist", "/apidocs"]) {
        const response = await page.goto(path, { waitUntil: "networkidle" });
        const csp = response?.headers()["content-security-policy"] ?? "";
        const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src")) ?? "";
        expect(scriptSrc, `${path} CSP`).toMatch(/^\s*script-src 'self' 'nonce-[^']+' 'strict-dynamic'$/);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(1);
      }
      // the 404 route's own document answers 404, which Chrome logs as a failed resource
      expect(problems.filter((p) => !p.includes("status of 404"))).toEqual([]);
    });
  }
});

test.describe("Review Master-Detail workbench & 422 problem+json gate (UI-07)", () => {
  test("UI-07: Export stays disabled until count reaches 0, handles 422 detail, then exports", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Desktop gate test");

    const seedRun = {
      run_id: "run_e2e01",
      created_at: "2026-12-10T05:00:00+00:00",
      expires_at: "2099-12-31T00:00:00+00:00", // far future: the gate test must not depend on the date
      rules_version: "1.0.0",
      extractor_version: "2.1.0",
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
        mode: "recorded",
        model: "nvidia/nemotron-3.5-super-vl:free",
        llm_calls: 2,
        tokens: 4032,
        input_tokens: 2310,
        output_tokens: 1722,
        quotes_checked: 2,
        quotes_rejected: 0,
        rejected_facts: 0,
        truncated: false,
        fallback_path: ["nemotron-3.5-super-vl:free:ok", "nemotron-3.5-super-vl:free:ok"],
        stage_ms: { ingest: 2, extract: 0, reconcile: 1 },
        duration_ms: 8,
        recorded_at: "2026-12-10T04:59:33+00:00",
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
            type: "/problems/checkpoint-incomplete",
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

    await expect(page.getByTestId("critical-left-count")).toHaveText("1");
    const exportBtn = page.getByTestId("export-button");
    await expect(exportBtn).toBeDisabled();

    const card = page.locator("#conflict-C-01");
    const radios = card.getByRole("radio");
    await radios.nth(1).check();
    await card.getByLabel(/Supporting evidence/i).fill("Stripe export, Oct 2026");
    await card.getByLabel(/Evidence type/i).selectOption("accounting");
    await card.getByRole("button", { name: /^Decide$/i }).click();

    await expect(page.getByTestId("critical-left-count")).toHaveText("0");
    await expect(exportBtn).toBeEnabled();

    await exportBtn.click();
    await expect(page.getByTestId("export-gate-problem")).toContainText(
      "Decide all critical conflicts and add evidence before export (1 left).",
    );

    await exportBtn.click();
    await expect(page).toHaveURL(/\/report/);
    await expect(page.getByRole("status")).toContainText("Exported");
    await expect(page.getByText("Verified fact sheet")).toBeVisible();
  });
});
