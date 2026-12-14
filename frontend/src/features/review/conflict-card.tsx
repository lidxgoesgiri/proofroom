"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { ensureCoreGsap } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { ApiProblemError, previewDecision } from "@/lib/api/client";
import {
  formatDelta,
  formatFactName,
  formatPeriod,
  formatRuleDescription,
  formatValue,
  sourceCodeForDoc,
  validateFounderValue,
} from "@/lib/api/format";
import type {
  Conflict,
  ConflictOption,
  Decision,
  DecisionType,
  Evidence,
  EvidenceKind,
  PreviewResult,
  RunResult,
} from "@/lib/api/types";
import {
  ConflictInequalityMark,
  FounderTickMark,
  QuoteVerifiedMark,
  SourceBadge,
} from "@/components/tickmarks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const EVIDENCE_KINDS: Array<{ value: EvidenceKind; label: string }> = [
  { value: "accounting", label: "Accounting / billing ledger" },
  { value: "bank", label: "Bank statement" },
  { value: "legal", label: "Legal / cap table register" },
  { value: "contract", label: "Signed contract" },
  { value: "other", label: "Other primary document" },
];

type RadioSelection =
  | { kind: "none" }
  | { kind: "option"; index: number; option: ConflictOption }
  | { kind: "enter_value" }
  | { kind: "definition_difference" }
  | { kind: "defer" };

/** What the founder has entered on a card but not decided yet, kept by the parent across card switches. */
export type CardDraft = {
  selection: RadioSelection;
  enteredValue: string;
  definitions: Record<string, string>;
  evidenceDoc: string;
  evidenceKind: EvidenceKind | "";
  reason: string;
};

/** A number as a founder types it: "42 000", "42,000", "8,5" (French decimal comma), "1.234,5", "1,234.5". */
export function parseFounderNumber(raw: string): number | null {
  let s = raw.replace(/\s/g, ""); // \s covers the no-break and narrow no-break spaces of French thousands
  if (!/^-?[\d.,]+$/.test(s)) return null;
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    // both marks: the last one is the decimal separator
    s = comma > dot ? s.replaceAll(".", "").replace(",", ".") : s.replaceAll(",", "");
  } else if (comma >= 0) {
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replaceAll(",", "") : s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** An example in the card's own unit, so a percentage field never suggests a euro amount. */
export function placeholderForUnit(unit: string, fact: string): string {
  if (unit === "%") return fact === "option_pool" ? "10.0" : fact === "growth_mom" ? "8.0" : "66.7";
  if (unit === "people") return "14";
  if (unit === "customers") return "98";
  if (unit === "months") return "12.0";
  if (unit === "shares") return "12000000";
  if (fact === "arpa") return "420";
  return unit === "EUR/month" ? "42000" : "504000";
}

/** What the founder has picked so far, in place of "No default selected" once there is a pick. */
function selectionLabel(selection: RadioSelection, entered: number | null, unit: string): string {
  switch (selection.kind) {
    case "option":
      return `Selected: ${formatValue(selection.option.value, unit)}`;
    case "enter_value":
      return `Selected: ${entered === null ? "another value" : formatValue(entered, unit)}`;
    case "definition_difference":
      return "Selected: definition difference";
    case "defer":
      return "Selected: defer";
    default:
      return "No default selected";
  }
}

function initialSelection(conflict: Conflict, existing?: Decision): RadioSelection {
  if (!existing) return { kind: "none" };
  if (existing.type === "choose_value") {
    const idx = conflict.options.findIndex(
      (o) =>
        o.fact_id === existing.chosen_fact &&
        (existing.value === null ||
          existing.value === undefined ||
          Math.abs(o.value - existing.value) < 1e-6),
    );
    if (idx >= 0) return { kind: "option", index: idx, option: conflict.options[idx] };
  }
  if (existing.type === "enter_value") return { kind: "enter_value" };
  if (existing.type === "definition_difference") return { kind: "definition_difference" };
  if (existing.type === "defer") return { kind: "defer" };
  return { kind: "none" };
}

export function ConflictCard({
  run,
  conflict,
  decision,
  isOpen,
  onToggleOpen,
  onDecide,
  cardRef,
  mode = "accordion",
  serverMessages,
  draft,
  onDraftChange,
  recentEvidence,
  allDecisions,
  onClashesChange,
}: {
  run: RunResult;
  conflict: Conflict;
  decision?: Decision;
  isOpen: boolean;
  onToggleOpen: () => void;
  onDecide: (decision: Decision) => void;
  cardRef?: React.Ref<HTMLElement>;
  mode?: "accordion" | "inspector";
  /** Why the export gate rejected this card's decision (422 invalid_decisions). */
  serverMessages?: string[];
  draft?: CardDraft;
  onDraftChange?: (draft: CardDraft) => void;
  /** Evidence the founder typed on earlier cards of this run: offered as one-click chips, never prefilled. */
  recentEvidence?: Evidence[];
  /** Every decision so far: the preview recomputes derived facts with them, like the export does. */
  allDecisions?: Decision[];
  /** Conflict ids whose decisions the current choice disagrees with (empty when none, or when the card closes). */
  onClashesChange?: (conflictIds: string[]) => void;
}) {
  const { reducedMotion } = useMotionMode();
  const baseId = useId();
  const isInspector = mode === "inspector";
  const bodyVisible = isInspector || isOpen;

  const [selection, setSelection] = useState<RadioSelection>(
    () => draft?.selection ?? initialSelection(conflict, decision),
  );
  const [enteredValue, setEnteredValue] = useState<string>(
    draft?.enteredValue ??
      (decision?.type === "enter_value" && decision.value !== null && decision.value !== undefined
        ? String(decision.value)
        : ""),
  );
  const [definitions, setDefinitions] = useState<Record<string, string>>(
    draft?.definitions ?? decision?.definitions ?? {},
  );
  const [evidenceDoc, setEvidenceDoc] = useState<string>(
    draft?.evidenceDoc ?? decision?.evidence?.document ?? "",
  );
  // No default: the founder states what kind of document proves the value.
  const [evidenceKind, setEvidenceKind] = useState<EvidenceKind | "">(
    draft?.evidenceKind ?? decision?.evidence?.kind ?? "",
  );
  const [reason, setReason] = useState<string>(draft?.reason ?? decision?.reason ?? "");

  useEffect(() => {
    onDraftChange?.({ selection, enteredValue, definitions, evidenceDoc, evidenceKind, reason });
  }, [selection, enteredValue, definitions, evidenceDoc, evidenceKind, reason, onDraftChange]);
  const [fieldError, setFieldError] = useState<{
    target: "option" | "value" | "definitions" | "evidence" | "kind" | "reason";
    message: string;
  } | null>(null);

  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const firstRadioRef = useRef<HTMLInputElement>(null);
  const valueInputRef = useRef<HTMLInputElement>(null);
  const evidenceInputRef = useRef<HTMLInputElement>(null);
  const evidenceKindRef = useRef<HTMLSelectElement>(null);
  const reasonInputRef = useRef<HTMLTextAreaElement>(null);
  const firstDefInputRef = useRef<HTMLInputElement>(null);
  const tickCircleRef = useRef<SVGCircleElement>(null);
  const tickCheckRef = useRef<SVGPathElement>(null);

  const isDecided = Boolean(decision);
  const isDeferred = decision?.type === "defer";

  // Animate emerald founder checkmark stroke once a decision is recorded
  useEffect(() => {
    if (!decision || isDeferred || reducedMotion) return;
    const circle = tickCircleRef.current;
    const check = tickCheckRef.current;
    if (!circle || !check) return;
    const { gsap } = ensureCoreGsap();
    const cLen = circle.getTotalLength();
    const pLen = check.getTotalLength();
    gsap.fromTo(
      circle,
      { strokeDasharray: cLen, strokeDashoffset: cLen },
      { strokeDashoffset: 0, duration: MOTION.dur.ui, ease: MOTION.ease.gsapOut },
    );
    gsap.fromTo(
      check,
      { strokeDasharray: pLen, strokeDashoffset: pLen },
      {
        strokeDashoffset: 0,
        duration: MOTION.dur.ui,
        delay: 0.05,
        ease: MOTION.ease.gsapOut,
      },
    );
  }, [decision, isDeferred, reducedMotion]);

  const enteredNumber = selection.kind === "enter_value" ? parseFounderNumber(enteredValue) : null;
  // A value no company can have (negative revenue, 105% ownership) is never previewed or submitted.
  const enteredProblem = enteredNumber !== null ? validateFounderValue(conflict.fact, enteredNumber) : null;

  const previewDraft: Decision | null = (() => {
    if (!bodyVisible) return null;
    if (selection.kind === "option") {
      return {
        conflict_id: conflict.id,
        type: "choose_value",
        chosen_fact: selection.option.fact_id,
        value: selection.option.value,
      };
    }
    if (selection.kind === "enter_value" && enteredNumber !== null && !enteredProblem) {
      return {
        conflict_id: conflict.id,
        type: "enter_value",
        value: enteredNumber,
      };
    }
    return null;
  })();

  const draftSignature = previewDraft
    ? `${previewDraft.type}:${previewDraft.chosen_fact ?? ""}:${previewDraft.value ?? ""}`
    : null;
  // Only the values of the other decisions change a preview. This card's own saved decision, or evidence typed
  // on another card, must not send it again.
  const othersSignature = (allDecisions ?? [])
    .filter((d) => d.conflict_id !== conflict.id)
    .map((d) => `${d.conflict_id}:${d.type}:${d.chosen_fact ?? ""}:${d.value ?? ""}`)
    .sort()
    .join("|");

  // Live impact preview whenever a candidate numeric choice is active: one request per real change, and a newer
  // change or a closed card aborts the request still in flight.
  useEffect(() => {
    if (!previewDraft || !draftSignature) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const others = (allDecisions ?? []).filter((d) => d.conflict_id !== conflict.id);
        const res = await previewDecision(run, previewDraft, others, controller.signal);
        if (!controller.signal.aborted) {
          setPreview(res);
          setPreviewError(null);
        }
      } catch (err) {
        if (controller.signal.aborted) return; // AbortError: this preview was replaced
        setPreview(null);
        setPreviewError(
          err instanceof ApiProblemError
            ? err.message
            : "the server could not be reached.",
        );
      } finally {
        if (!controller.signal.aborted) setPreviewLoading(false);
      }
    }, selection.kind === "enter_value" ? 260 : 40);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftSignature, othersSignature, run]);

  const activePreview = draftSignature ? preview : null;
  const activePreviewLoading = Boolean(draftSignature) && previewLoading;
  const activePreviewError = draftSignature ? previewError : null;
  const clashes = activePreview?.clashes ?? [];
  const clashKey = [...new Set(clashes.flatMap((c) => c.conflict_ids))].join(",");

  useEffect(() => {
    if (!onClashesChange) return;
    onClashesChange(clashKey ? clashKey.split(",") : []);
    return () => onClashesChange([]);
  }, [clashKey, onClashesChange]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);

    if (selection.kind === "none") {
      setFieldError({
        target: "option",
        message: "Select one option before deciding.",
      });
      firstRadioRef.current?.focus();
      return;
    }

    let type: DecisionType = "choose_value";
    let chosenFact: string | null = null;
    let numericValue: number | null = null;
    let defsPayload: Record<string, string> | null = null;

    if (selection.kind === "option") {
      type = "choose_value";
      chosenFact = selection.option.fact_id;
      numericValue = selection.option.value;
    } else if (selection.kind === "enter_value") {
      type = "enter_value";
      const parsed = parseFounderNumber(enteredValue);
      const problem =
        parsed === null ? "Enter a valid number before deciding." : validateFounderValue(conflict.fact, parsed);
      if (problem) {
        setFieldError({ target: "value", message: problem });
        valueInputRef.current?.focus();
        return;
      }
      numericValue = parsed;
    } else if (selection.kind === "definition_difference") {
      type = "definition_difference";
      const cleanDefs: Record<string, string> = {};
      for (const opt of conflict.options) {
        const v = (definitions[opt.fact_id] ?? "").trim();
        if (v) cleanDefs[opt.fact_id] = v;
      }
      if (Object.keys(cleanDefs).length < 2) {
        setFieldError({
          target: "definitions",
          message: "Write a definition for at least two of the conflicting values.",
        });
        firstDefInputRef.current?.focus();
        return;
      }
      defsPayload = cleanDefs;
    } else if (selection.kind === "defer") {
      type = "defer";
      if (!reason.trim()) {
        setFieldError({
          target: "reason",
          message: "Add a written reason to defer this warning.",
        });
        reasonInputRef.current?.focus();
        return;
      }
    }

    if (type !== "defer" && !evidenceDoc.trim()) {
      setFieldError({
        target: "evidence",
        message: "Add evidence to decide.",
      });
      evidenceInputRef.current?.focus();
      return;
    }

    if (type !== "defer" && !evidenceKind) {
      setFieldError({ target: "kind", message: "Choose the evidence type." });
      evidenceKindRef.current?.focus();
      return;
    }

    onDecide({
      conflict_id: conflict.id,
      type,
      chosen_fact: chosenFact,
      value: numericValue,
      definitions: defsPayload,
      evidence:
        type === "defer"
          ? null
          : { document: evidenceDoc.trim(), kind: evidenceKind as EvidenceKind },
      reason: reason.trim() || null,
      decided_at: new Date().toISOString(),
    });
  };

  // Stated values the decision replaces, one per displayed value; derived options are formulas, not claims.
  const resolvedText =
    activePreview && activePreview.resolved_value !== null
      ? formatValue(activePreview.resolved_value, conflict.unit)
      : null;
  const replacedOptions = resolvedText
    ? conflict.options.filter(
        (o, i, all) =>
          !o.derived &&
          formatValue(o.value, conflict.unit) !== resolvedText &&
          all.findIndex(
            (x) => !x.derived && formatValue(x.value, conflict.unit) === formatValue(o.value, conflict.unit),
          ) === i,
      )
    : [];

  const summaryDecisionText = (() => {
    if (!decision) return null;
    if (decision.type === "defer") return `Deferred: ${decision.reason ?? ""}`;
    if (decision.type === "definition_difference") {
      return `Definition difference · ${decision.evidence?.document ?? ""}`;
    }
    const val =
      decision.value !== null && decision.value !== undefined
        ? formatValue(decision.value, conflict.unit)
        : "—";
    return `${val} · ${decision.evidence?.document ?? ""}`;
  })();

  const radioGroupName = `${baseId}-decision-option`;
  const evidenceId = `${baseId}-evidence`;
  const evidenceErrId = `${baseId}-evidence-error`;
  const evidenceKindId = `${baseId}-evidence-kind`;
  const reasonId = `${baseId}-reason`;
  const enterValId = `${baseId}-enter-value`;

  const headerInner = (
    <div className="min-w-0 flex-1 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {isDecided && !isDeferred ? (
          <FounderTickMark
            size={20}
            circleRef={tickCircleRef}
            checkRef={tickCheckRef}
          />
        ) : (
          <ConflictInequalityMark size={20} />
        )}

        <span className="font-mono text-[12.5px] font-medium text-muted">
          {conflict.id}
        </span>

        <h3 className="font-display text-[20px] text-ink">
          {formatFactName(conflict.fact)}
        </h3>

        <span className="font-mono text-[12px] tabular-nums text-muted">
          {formatPeriod(conflict.as_of)}
        </span>

        {isDecided ? (
          <Badge tone={isDeferred ? "neutral" : "tick"}>
            {isDeferred ? "Deferred" : "Decided"}
          </Badge>
        ) : (
          <Badge tone={conflict.severity === "critical" ? "redline" : "neutral"}>
            {conflict.severity === "critical" ? "Critical" : "Warning"} · {conflict.rule}
          </Badge>
        )}
      </div>

      <p className="text-[13.5px] leading-[1.5] text-graphite tabular-nums">
        {isDecided && summaryDecisionText ? summaryDecisionText : conflict.detail}
      </p>
    </div>
  );

  return (
    <article
      ref={cardRef}
      id={`conflict-${conflict.id}`}
      data-conflict-card={isInspector ? undefined : conflict.id}
      data-decided={isDecided ? "true" : "false"}
      tabIndex={-1}
      className={`workpaper-sheet pr-border-transition overflow-hidden ${
        isDecided && !isDeferred
          ? "border-tick/50"
          : conflict.severity === "critical"
            ? "border-rule-strong"
            : "border-rule"
      }`}
    >
      {/* Header: static inspector banner OR accordion button */}
      {isInspector ? (
        <div
          className={`flex items-start justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5 ${
            isDecided && !isDeferred ? "bg-tick-tint" : "bg-sheet-raised/70"
          }`}
        >
          {headerInner}
        </div>
      ) : (
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          aria-controls={`${baseId}-panel`}
          className={`pr-hover-surface flex w-full min-h-[60px] items-start justify-between gap-3 px-4 py-3.5 text-left cursor-pointer sm:px-5 ${
            isDecided && !isDeferred ? "bg-tick-tint" : "bg-paper"
          }`}
        >
          {headerInner}
          <span
            aria-hidden="true"
            className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-graphite"
          >
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>
      )}

      {serverMessages?.length ? (
        <div
          role="alert"
          className="border-t border-redline/40 bg-redline-tint px-5 py-3 text-[13px] text-ink sm:px-6"
        >
          {serverMessages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      ) : null}

      {/* Checkpoint Body */}
      {bodyVisible ? (
        <div
          id={`${baseId}-panel`}
          className="pr-reveal-up border-t border-rule bg-paper px-5 py-5 sm:px-6 sm:py-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-rule bg-sheet-raised/60 px-3.5 py-2.5 text-[12.5px]">
            <p className="text-graphite">
              <strong className="font-mono font-medium text-ink">{conflict.rule}</strong>
              {" — "}
              {formatRuleDescription(conflict.rule)}
            </p>
            <span data-testid="selection-state" className="font-mono text-[11.5px] text-muted">
              {isDeferred ? "Deferred" : isDecided ? "Decided" : selectionLabel(selection, enteredNumber, conflict.unit)}
            </span>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-6">
            {/* Conflicting Values Side-by-Side (NO default selected) */}
            <fieldset className="space-y-3">
              <legend className="text-[13.5px] font-semibold text-ink">
                Choose the verified value (listed by document)
              </legend>

              {fieldError?.target === "option" ? (
                <p role="alert" className="pr-reveal-up text-[13px] font-medium text-redline">
                  {fieldError.message}
                </p>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {conflict.options.map((opt, idx) => {
                  const selected =
                    selection.kind === "option" && selection.index === idx;
                  const radioId = `${baseId}-opt-${idx}`;
                  const code = sourceCodeForDoc(opt.doc);

                  return (
                    <label
                      key={`${opt.fact_id}-${opt.derived ? "d" : "s"}-${idx}`}
                      htmlFor={radioId}
                      data-selected={selected ? "true" : "false"}
                      className="pr-option-row flex min-h-[44px] cursor-pointer flex-col justify-between gap-3 p-4"
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          ref={idx === 0 ? firstRadioRef : undefined}
                          id={radioId}
                          type="radio"
                          name={radioGroupName}
                          checked={selected}
                          onChange={() => {
                            setSelection({ kind: "option", index: idx, option: opt });
                            if (fieldError?.target === "option") setFieldError(null);
                          }}
                          className="mt-1.5 h-4 w-4 shrink-0 accent-ink"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-mono text-[24px] font-medium tracking-tight tabular-nums text-ink">
                              {formatValue(opt.value, conflict.unit)}
                            </span>
                            <SourceBadge code={code} />
                          </div>
                          <p className="font-mono text-[12px] text-graphite">
                            {opt.doc} · {opt.location}
                          </p>
                          <div className="rounded-[6px] border border-rule bg-sheet px-2.5 py-2 text-[12px] text-graphite">
                            {opt.derived && opt.formula ? (
                              <span className="font-mono tabular-nums text-ink">
                                Computed: {opt.formula}
                              </span>
                            ) : opt.formula ? (
                              // a cap table ratio or sum: code computed it from rows, nobody wrote it down
                              <span className="font-mono tabular-nums text-ink">
                                Computed from {opt.doc}: {opt.formula}
                              </span>
                            ) : (
                              <span className="flex items-start gap-1.5">
                                <QuoteVerifiedMark className="mt-0.5 h-3.5 w-3.5" />
                                <mark className="rounded-[2px] bg-highlight px-1 text-ink">
                                  “{opt.quote}”
                                </mark>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Additional Founder Options */}
              <div className="space-y-2 pt-1">
                {/* Enter another value */}
                <div
                  data-selected={selection.kind === "enter_value" ? "true" : "false"}
                  className="pr-option-row p-3.5"
                >
                  <label
                    htmlFor={`${baseId}-enter-radio`}
                    className="flex min-h-[30px] cursor-pointer items-center gap-2.5 text-[13.5px] font-medium text-ink"
                  >
                    <input
                      id={`${baseId}-enter-radio`}
                      type="radio"
                      name={radioGroupName}
                      checked={selection.kind === "enter_value"}
                      onChange={() => {
                        setSelection({ kind: "enter_value" });
                        if (fieldError?.target === "option") setFieldError(null);
                      }}
                      className="h-4 w-4 shrink-0 accent-ink"
                    />
                    <span>Enter another value ({conflict.unit})</span>
                  </label>

                  {selection.kind === "enter_value" ? (
                    <div className="mt-2.5 pl-6 space-y-1.5">
                      <label htmlFor={enterValId} className="sr-only">
                        Custom value in {conflict.unit}
                      </label>
                      <div className="flex items-center gap-2">
                      <input
                        ref={valueInputRef}
                        id={enterValId}
                        name="custom_value"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={enteredValue}
                        onChange={(e) => {
                          setEnteredValue(e.target.value);
                          if (fieldError?.target === "value") setFieldError(null);
                        }}
                        placeholder={placeholderForUnit(conflict.unit, conflict.fact)}
                        aria-invalid={fieldError?.target === "value" || enteredProblem ? "true" : undefined}
                        aria-describedby={
                          fieldError?.target === "value" || enteredProblem ? `${enterValId}-message` : undefined
                        }
                        className={`w-full max-w-xs min-h-[42px] rounded-[10px] border bg-sheet px-3.5 py-2 font-mono text-[16px] tabular-nums text-ink placeholder:text-muted sm:text-[14.5px] ${
                          fieldError?.target === "value" || enteredProblem ? "border-redline" : "border-rule-strong"
                        }`}
                      />
                      <span
                        data-testid="custom-value-unit"
                        aria-hidden="true"
                        className="shrink-0 font-mono text-[13px] text-muted"
                      >
                        {conflict.unit}
                      </span>
                      </div>
                      {fieldError?.target === "value" ? (
                        <p
                          id={`${enterValId}-message`}
                          role="alert"
                          className="pr-reveal-up text-[13px] font-medium text-redline"
                        >
                          {fieldError.message}
                        </p>
                      ) : enteredProblem ? (
                        <p id={`${enterValId}-message`} className="text-[13px] font-medium text-redline">
                          {enteredProblem}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Mark as definition difference */}
                <div
                  data-selected={
                    selection.kind === "definition_difference" ? "true" : "false"
                  }
                  className="pr-option-row p-3.5"
                >
                  <label
                    htmlFor={`${baseId}-def-radio`}
                    className="flex min-h-[30px] cursor-pointer items-center gap-2.5 text-[13.5px] font-medium text-ink"
                  >
                    <input
                      id={`${baseId}-def-radio`}
                      type="radio"
                      name={radioGroupName}
                      checked={selection.kind === "definition_difference"}
                      onChange={() => {
                        setSelection({ kind: "definition_difference" });
                        if (fieldError?.target === "option") setFieldError(null);
                      }}
                      className="h-4 w-4 shrink-0 accent-ink"
                    />
                    <span>Mark as definition difference (goes to fact sheet glossary)</span>
                  </label>

                  {selection.kind === "definition_difference" ? (
                    <div className="mt-3 pl-6 space-y-2.5">
                      {conflict.options.map((opt, idx) => {
                        const defInputId = `${baseId}-def-${idx}`;
                        return (
                          <div key={`${opt.fact_id}-${idx}`} className="space-y-1">
                            <label
                              htmlFor={defInputId}
                              className="block font-mono text-[12.5px] text-graphite tabular-nums"
                            >
                              {formatValue(opt.value, conflict.unit)} ({opt.doc}, {opt.location})
                            </label>
                            <input
                              ref={idx === 0 ? firstDefInputRef : undefined}
                              id={defInputId}
                              type="text"
                              autoComplete="off"
                              value={definitions[opt.fact_id] ?? ""}
                              onChange={(e) => {
                                setDefinitions((prev) => ({
                                  ...prev,
                                  [opt.fact_id]: e.target.value,
                                }));
                                if (fieldError?.target === "definitions") setFieldError(null);
                              }}
                              placeholder="e.g. Contracted ARR vs run-rate MRR × 12…"
                              className="w-full min-h-[42px] rounded-[10px] border border-rule-strong bg-sheet px-3.5 py-2 text-[16px] text-ink placeholder:text-muted sm:text-[14.5px]"
                            />
                          </div>
                        );
                      })}
                      {fieldError?.target === "definitions" ? (
                        <p role="alert" className="pr-reveal-up text-[13px] font-medium text-redline">
                          {fieldError.message}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Defer warning (only available for warnings) */}
                {conflict.severity === "warning" ? (
                  <div
                    data-selected={selection.kind === "defer" ? "true" : "false"}
                    className="pr-option-row p-3.5"
                  >
                    <label
                      htmlFor={`${baseId}-defer-radio`}
                      className="flex min-h-[30px] cursor-pointer items-center gap-2.5 text-[13.5px] font-medium text-ink"
                    >
                      <input
                        id={`${baseId}-defer-radio`}
                        type="radio"
                        name={radioGroupName}
                        checked={selection.kind === "defer"}
                        onChange={() => {
                          setSelection({ kind: "defer" });
                          if (fieldError?.target === "option") setFieldError(null);
                        }}
                        className="h-4 w-4 shrink-0 accent-ink"
                      />
                      <span>Defer this warning (requires a written reason)</span>
                    </label>
                  </div>
                ) : null}
              </div>
            </fieldset>

            {/* Live Impact Preview (POST /api/v1/runs/preview) */}
            {activePreviewLoading ? (
              <p className="font-mono text-[12.5px] text-muted">Calculating impact…</p>
            ) : activePreview && activePreview.resolved_value !== null ? (
              <div className="pr-reveal-up rounded-[12px] border border-rule bg-sheet-raised p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold text-ink">Impact preview</p>
                  {replacedOptions.length === 1 ? (
                    <Badge tone="neutral" className="font-mono tabular-nums">
                      {formatDelta(
                        replacedOptions[0].value,
                        activePreview.resolved_value,
                        conflict.unit,
                      )}
                    </Badge>
                  ) : null}
                </div>

                {clashes.length > 0 ? (
                  <div
                    role="alert"
                    className="rounded-[8px] border border-redline/40 bg-redline-tint px-3 py-2.5 text-[12.5px] text-ink"
                  >
                    <p className="font-semibold text-redline">Decision conflict</p>
                    <ul className="mt-1 space-y-0.5">
                      {clashes.map((c) => (
                        <li key={`${c.doc}|${c.location}|${c.fact}`}>{c.message}</li>
                      ))}
                    </ul>
                    <p className="mt-1 text-graphite">Export stays blocked until one of these decisions changes.</p>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-baseline gap-3 font-mono tabular-nums">
                  {replacedOptions.map((o) => (
                    <span key={o.fact_id} className="text-[15px] text-muted line-through">
                      {formatValue(o.value, conflict.unit)}
                    </span>
                  ))}
                  <span className="text-[22px] font-medium text-ink">
                    {formatValue(activePreview.resolved_value, conflict.unit)}
                  </span>
                </div>

                {activePreview.affected_facts.length > 0 ? (
                  <div className="space-y-1.5 border-t border-rule pt-2.5 text-[12.5px]">
                    <p className="font-medium text-muted">Recomputed derived metrics</p>
                    <ul className="space-y-1 tabular-nums text-ink">
                      {activePreview.affected_facts.map((af) => (
                        <li key={`${af.fact}-${af.as_of ?? ""}`}>
                          <strong>{formatFactName(af.fact)}:</strong>{" "}
                          <span className="font-mono">{formatValue(af.value, af.unit)}</span>{" "}
                          <span className="font-mono text-muted">({af.formula})</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {activePreview.documents_to_fix.length > 0 ? (
                  <div className="space-y-1.5 border-t border-rule pt-2.5 text-[12.5px]">
                    <p className="font-medium text-muted">
                      Documents to update ({activePreview.documents_to_fix.length})
                    </p>
                    <ul className="space-y-1 text-ink">
                      {activePreview.documents_to_fix.map((fix, i) => (
                        <li key={`${fix.doc}-${fix.location}-${i}`}>
                          <strong className="font-mono">
                            {fix.doc} ({fix.location}):
                          </strong>{" "}
                          <span className="text-graphite">{fix.note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : activePreviewError ? (
              <p role="status" className="text-[12.5px] text-redline">
                Impact preview unavailable: {activePreviewError} You can still decide.
              </p>
            ) : null}

            {/* Evidence & Reason Fields */}
            {selection.kind !== "defer" ? (
              <div className="space-y-2.5">
              {recentEvidence?.length ? (
                <div
                  role="group"
                  aria-label="Reuse your earlier evidence"
                  className="flex flex-wrap items-center gap-2 text-[12.5px]"
                >
                  <span className="text-muted">Reuse your earlier evidence:</span>
                  {recentEvidence.map((ev) => (
                    <button
                      key={`${ev.kind}|${ev.document}`}
                      type="button"
                      onClick={() => {
                        setEvidenceDoc(ev.document);
                        setEvidenceKind(ev.kind);
                        if (fieldError?.target === "evidence" || fieldError?.target === "kind") setFieldError(null);
                      }}
                      className="pr-pressable min-h-[30px] max-w-full truncate rounded-full border border-rule bg-paper px-3 text-left text-ink cursor-pointer hover:border-ink"
                    >
                      {ev.document}{" "}
                      <span className="text-muted">
                        · {EVIDENCE_KINDS.find((k) => k.value === ev.kind)?.label ?? ev.kind}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor={evidenceId}
                    className="block text-[13.5px] font-semibold text-ink"
                  >
                    Supporting evidence{" "}
                    <span className="font-normal text-muted">(required)</span>
                  </label>
                  <input
                    ref={evidenceInputRef}
                    id={evidenceId}
                    name="evidence_document"
                    type="text"
                    autoComplete="off"
                    maxLength={300}
                    value={evidenceDoc}
                    onChange={(e) => {
                      setEvidenceDoc(e.target.value);
                      if (fieldError?.target === "evidence") setFieldError(null);
                    }}
                    placeholder="Stripe export, Oct 2026…"
                    aria-invalid={fieldError?.target === "evidence" ? "true" : undefined}
                    aria-describedby={
                      fieldError?.target === "evidence" ? evidenceErrId : undefined
                    }
                    className={`pr-border-transition w-full min-h-[42px] rounded-[10px] border bg-sheet px-3.5 py-2 text-[16px] text-ink placeholder:text-muted sm:text-[14.5px] ${
                      fieldError?.target === "evidence" ? "border-redline" : "border-rule-strong"
                    }`}
                  />
                  {fieldError?.target === "evidence" ? (
                    <p
                      id={evidenceErrId}
                      role="alert"
                      className="pr-reveal-up text-[13px] font-medium text-redline"
                    >
                      {fieldError.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={evidenceKindId}
                    className="block text-[13.5px] font-semibold text-ink"
                  >
                    Evidence type
                  </label>
                  <select
                    ref={evidenceKindRef}
                    id={evidenceKindId}
                    name="evidence_kind"
                    required
                    value={evidenceKind}
                    onChange={(e) => {
                      setEvidenceKind(e.target.value as EvidenceKind);
                      if (fieldError?.target === "kind") setFieldError(null);
                    }}
                    aria-invalid={fieldError?.target === "kind" ? "true" : undefined}
                    aria-describedby={fieldError?.target === "kind" ? `${evidenceKindId}-error` : undefined}
                    className={`w-full min-h-[42px] rounded-[10px] border bg-sheet px-3 py-2 text-[16px] text-ink sm:text-[14.5px] ${
                      fieldError?.target === "kind" ? "border-redline" : "border-rule-strong"
                    }`}
                  >
                    <option value="" disabled>
                      Choose type…
                    </option>
                    {EVIDENCE_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  {fieldError?.target === "kind" ? (
                    <p
                      id={`${evidenceKindId}-error`}
                      role="alert"
                      className="pr-reveal-up text-[13px] font-medium text-redline"
                    >
                      {fieldError.message}
                    </p>
                  ) : null}
                </div>
              </div>
              </div>
            ) : null}

            {/* Optional Note / Mandatory Defer Reason */}
            <div className="space-y-1.5">
              <label htmlFor={reasonId} className="block text-[13.5px] font-medium text-ink">
                {selection.kind === "defer"
                  ? "Reason for deferring (required)"
                  : "Founder note (optional)"}
              </label>
              <textarea
                ref={reasonInputRef}
                id={reasonId}
                name="decision_reason"
                rows={2}
                maxLength={2000}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (fieldError?.target === "reason") setFieldError(null);
                }}
                placeholder={
                  selection.kind === "defer"
                    ? "Deck reflects Q3 close; updating in next month's deck…"
                    : "Optional context for investors or teammates…"
                }
                aria-invalid={fieldError?.target === "reason" ? "true" : undefined}
                className={`w-full rounded-[10px] border bg-sheet px-3.5 py-2.5 text-[16px] text-ink placeholder:text-muted sm:text-[14.5px] ${
                  fieldError?.target === "reason" ? "border-redline" : "border-rule-strong"
                }`}
              />
              {fieldError?.target === "reason" ? (
                <p role="alert" className="pr-reveal-up text-[13px] font-medium text-redline">
                  {fieldError.message}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
              <span className="font-mono text-[12px] text-muted">
                Recorded in the decision log
              </span>
              <Button
                type="submit"
                variant={isDecided ? "tick" : "primary"}
                size="default"
                aria-keyshortcuts="Control+Enter Meta+Enter"
              >
                {isDecided ? "Update decision" : "Decide"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </article>
  );
}
