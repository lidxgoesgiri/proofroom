"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { ensureCoreGsap } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { previewDecision } from "@/lib/api/client";
import {
  formatDelta,
  formatFactName,
  formatPeriod,
  formatRuleDescription,
  formatValue,
  sourceCodeForDoc,
} from "@/lib/api/format";
import type {
  Conflict,
  ConflictOption,
  Decision,
  DecisionType,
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
}: {
  run: RunResult;
  conflict: Conflict;
  decision?: Decision;
  isOpen: boolean;
  onToggleOpen: () => void;
  onDecide: (decision: Decision) => void;
  cardRef?: React.Ref<HTMLElement>;
}) {
  const { reducedMotion } = useMotionMode();
  const baseId = useId();

  const [selection, setSelection] = useState<RadioSelection>(() =>
    initialSelection(conflict, decision),
  );
  const [enteredValue, setEnteredValue] = useState<string>(
    decision?.type === "enter_value" && decision.value !== null && decision.value !== undefined
      ? String(decision.value)
      : "",
  );
  const [definitions, setDefinitions] = useState<Record<string, string>>(
    decision?.definitions ?? {},
  );
  const [evidenceDoc, setEvidenceDoc] = useState<string>(
    decision?.evidence?.document ?? "",
  );
  const [evidenceKind, setEvidenceKind] = useState<EvidenceKind>(
    decision?.evidence?.kind ?? "accounting",
  );
  const [reason, setReason] = useState<string>(decision?.reason ?? "");
  const [fieldError, setFieldError] = useState<{
    target: "option" | "value" | "definitions" | "evidence" | "reason";
    message: string;
  } | null>(null);

  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const firstRadioRef = useRef<HTMLInputElement>(null);
  const valueInputRef = useRef<HTMLInputElement>(null);
  const evidenceInputRef = useRef<HTMLInputElement>(null);
  const reasonInputRef = useRef<HTMLTextAreaElement>(null);
  const firstDefInputRef = useRef<HTMLInputElement>(null);
  const tickCircleRef = useRef<SVGCircleElement>(null);
  const tickCheckRef = useRef<SVGPathElement>(null);

  const isDecided = Boolean(decision);
  const isDeferred = decision?.type === "defer";

  // Animate green founder checkmark stroke once a decision is recorded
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

  const previewDraft: Decision | null = (() => {
    if (!isOpen) return null;
    if (selection.kind === "option") {
      return {
        conflict_id: conflict.id,
        type: "choose_value",
        chosen_fact: selection.option.fact_id,
        value: selection.option.value,
      };
    }
    if (selection.kind === "enter_value") {
      const parsed = Number(enteredValue.replaceAll(",", "").trim());
      if (enteredValue.trim() !== "" && Number.isFinite(parsed)) {
        return {
          conflict_id: conflict.id,
          type: "enter_value",
          value: parsed,
        };
      }
    }
    return null;
  })();

  const draftSignature = previewDraft
    ? `${previewDraft.type}:${previewDraft.chosen_fact ?? ""}:${previewDraft.value ?? ""}`
    : null;

  // Live impact preview whenever a candidate numeric choice is active
  useEffect(() => {
    if (!previewDraft || !draftSignature) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const res = await previewDecision(run, previewDraft);
        if (!cancelled) setPreview(res);
      } catch {
        if (!cancelled) setPreview(null);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, selection.kind === "enter_value" ? 260 : 40);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftSignature, run]);

  const activePreview = draftSignature ? preview : null;
  const activePreviewLoading = Boolean(draftSignature) && previewLoading;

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
      const parsed = Number(enteredValue.replaceAll(",", "").trim());
      if (enteredValue.trim() === "" || !Number.isFinite(parsed)) {
        setFieldError({
          target: "value",
          message: "Enter a valid number before deciding.",
        });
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

    onDecide({
      conflict_id: conflict.id,
      type,
      chosen_fact: chosenFact,
      value: numericValue,
      definitions: defsPayload,
      evidence:
        type === "defer"
          ? null
          : { document: evidenceDoc.trim(), kind: evidenceKind },
      reason: reason.trim() || null,
      decided_at: new Date().toISOString(),
    });
  };

  // Compute baseline conflicting value to show strike-through delta in impact preview
  const displacedOption =
    activePreview && activePreview.resolved_value !== null
      ? conflict.options.find(
          (o) => Math.abs(o.value - (activePreview.resolved_value ?? 0)) > 1e-6,
        )
      : null;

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

  return (
    <article
      ref={cardRef}
      id={`conflict-${conflict.id}`}
      data-conflict-card={conflict.id}
      data-decided={isDecided ? "true" : "false"}
      tabIndex={-1}
      className={`workpaper-sheet pr-border-transition overflow-hidden ${
        isDecided && !isDeferred
          ? "border-tick"
          : conflict.severity === "critical"
            ? "border-field"
            : "border-rule"
      }`}
    >
      {/* Card Header Row — always clickable to expand/collapse */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        aria-controls={`${baseId}-panel`}
        className={`pr-hover-surface flex w-full min-h-[60px] items-start justify-between gap-3 px-4 py-3.5 text-left cursor-pointer sm:px-5 ${
          isDecided && !isDeferred ? "bg-tick-tint" : "bg-paper"
        }`}
      >
        <div className="min-w-0 flex-1 space-y-1">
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

            <span className="font-mono text-[13px] font-semibold text-graphite">
              {conflict.id}
            </span>

            <h3 className="font-display text-[20px] font-bold text-ink">
              {formatFactName(conflict.fact)}
            </h3>

            <span className="text-[13px] tabular-nums text-graphite">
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

          <p className="text-[14px] leading-[1.45] text-graphite tabular-nums">
            {isDecided && summaryDecisionText ? summaryDecisionText : conflict.detail}
          </p>
        </div>

        <span
          aria-hidden="true"
          className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-graphite"
        >
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {/* Expanded Checkpoint Body */}
      {isOpen ? (
        <div
          id={`${baseId}-panel`}
          className="pr-reveal-up border-t border-rule bg-paper px-4 py-5 sm:px-5"
        >
          <p className="text-[13px] text-graphite">
            <strong className="font-semibold text-ink">{conflict.rule}:</strong>{" "}
            {formatRuleDescription(conflict.rule)}
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-5">
            {/* Conflicting Values Side-by-Side (NO default selected) */}
            <fieldset className="space-y-2.5">
              <legend className="text-[14px] font-semibold text-ink">
                Choose the verified value (listed by document, no default)
              </legend>

              {fieldError?.target === "option" ? (
                <p role="alert" className="pr-reveal-up text-[13px] font-medium text-redline">
                  {fieldError.message}
                </p>
              ) : null}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                      className="pr-option-row flex min-h-[44px] cursor-pointer flex-col justify-between gap-2 rounded-[5px] p-3.5"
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
                          className="mt-1 h-4 w-4 shrink-0 accent-ink"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-display text-[22px] font-bold tabular-nums text-ink">
                              {formatValue(opt.value, conflict.unit)}
                            </span>
                            <SourceBadge code={code} />
                          </div>
                          <p className="text-[13px] font-medium text-ink">
                            {opt.doc} · {opt.location}
                          </p>
                          {opt.derived && opt.formula ? (
                            <p className="text-[12px] tabular-nums text-graphite">
                              Computed: {opt.formula}
                            </p>
                          ) : (
                            <p className="flex items-start gap-1 text-[12px] text-graphite">
                              <QuoteVerifiedMark className="mt-0.5 h-3.5 w-3.5" />
                              <span>“{opt.quote}”</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Additional Founder Options: Enter another value / Definition difference / Defer (warning only) */}
              <div className="space-y-2 pt-1">
                {/* Enter another value */}
                <div
                  data-selected={selection.kind === "enter_value" ? "true" : "false"}
                  className="pr-option-row rounded-[5px] p-3"
                >
                  <label
                    htmlFor={`${baseId}-enter-radio`}
                    className="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-[14px] font-medium text-ink"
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
                    <div className="mt-2.5 pl-6 space-y-1">
                      <label htmlFor={enterValId} className="sr-only">
                        Custom value in {conflict.unit}
                      </label>
                      <input
                        ref={valueInputRef}
                        id={enterValId}
                        name="custom_value"
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={enteredValue}
                        onChange={(e) => {
                          setEnteredValue(e.target.value);
                          if (fieldError?.target === "value") setFieldError(null);
                        }}
                        placeholder="504000"
                        aria-invalid={fieldError?.target === "value" ? "true" : undefined}
                        className={`w-full max-w-xs min-h-[44px] rounded-[5px] border bg-paper px-3 py-2 text-[16px] tabular-nums text-ink ${
                          fieldError?.target === "value" ? "border-redline" : "border-field"
                        }`}
                      />
                      {fieldError?.target === "value" ? (
                        <p role="alert" className="pr-reveal-up text-[13px] font-medium text-redline">
                          {fieldError.message}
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
                  className="pr-option-row rounded-[5px] p-3"
                >
                  <label
                    htmlFor={`${baseId}-def-radio`}
                    className="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-[14px] font-medium text-ink"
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
                              className="block text-[13px] font-medium text-ink tabular-nums"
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
                              className="w-full min-h-[44px] rounded-[5px] border border-field bg-paper px-3 py-2 text-[16px] text-ink"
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
                    className="pr-option-row rounded-[5px] p-3"
                  >
                    <label
                      htmlFor={`${baseId}-defer-radio`}
                      className="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-[14px] font-medium text-ink"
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
              <p className="text-[13px] text-graphite">Calculating impact…</p>
            ) : activePreview && activePreview.resolved_value !== null ? (
              <div className="pr-reveal-up rounded-[5px] border border-rule bg-sheet-raised p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink">Impact preview</p>
                  {displacedOption ? (
                    <Badge tone="neutral" className="tabular-nums">
                      {formatDelta(
                        displacedOption.value,
                        activePreview.resolved_value,
                        conflict.unit,
                      )}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
                  {displacedOption ? (
                    <span className="text-[15px] text-graphite line-through">
                      {formatValue(displacedOption.value, conflict.unit)}
                    </span>
                  ) : null}
                  <span className="font-display text-[22px] font-bold text-ink">
                    {formatValue(activePreview.resolved_value, conflict.unit)}
                  </span>
                </div>

                {activePreview.affected_facts.length > 0 ? (
                  <div className="space-y-1 border-t border-rule pt-2 text-[13px]">
                    <p className="font-medium text-graphite">Recomputed derived metrics</p>
                    <ul className="space-y-1 tabular-nums text-ink">
                      {activePreview.affected_facts.map((af) => (
                        <li key={`${af.fact}-${af.as_of ?? ""}`}>
                          <strong>{formatFactName(af.fact)}:</strong>{" "}
                          {formatValue(af.value, af.unit)}{" "}
                          <span className="text-graphite">({af.formula})</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {activePreview.documents_to_fix.length > 0 ? (
                  <div className="space-y-1 border-t border-rule pt-2 text-[13px]">
                    <p className="font-medium text-graphite">
                      Documents to update ({activePreview.documents_to_fix.length})
                    </p>
                    <ul className="space-y-1 text-ink">
                      {activePreview.documents_to_fix.map((fix, i) => (
                        <li key={`${fix.doc}-${fix.location}-${i}`}>
                          <strong>
                            {fix.doc} ({fix.location}):
                          </strong>{" "}
                          {fix.note}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Evidence & Reason Fields (typing triggers zero animations) */}
            {selection.kind !== "defer" ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor={evidenceId}
                    className="block text-[14px] font-semibold text-ink"
                  >
                    Supporting evidence{" "}
                    <span className="font-normal text-graphite">(required)</span>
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
                    className={`pr-border-transition w-full min-h-[44px] rounded-[5px] border bg-paper px-3 py-2 text-[16px] text-ink ${
                      fieldError?.target === "evidence" ? "border-redline" : "border-field"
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

                <div className="space-y-1">
                  <label
                    htmlFor={evidenceKindId}
                    className="block text-[14px] font-semibold text-ink"
                  >
                    Evidence type
                  </label>
                  <select
                    id={evidenceKindId}
                    name="evidence_kind"
                    value={evidenceKind}
                    onChange={(e) => setEvidenceKind(e.target.value as EvidenceKind)}
                    className="w-full min-h-[44px] rounded-[5px] border border-field bg-paper px-3 py-2 text-[16px] text-ink"
                  >
                    {EVIDENCE_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}

            {/* Optional Note / Mandatory Defer Reason */}
            <div className="space-y-1">
              <label htmlFor={reasonId} className="block text-[14px] font-medium text-ink">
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
                className={`w-full rounded-[5px] border bg-paper px-3 py-2 text-[16px] text-ink ${
                  fieldError?.target === "reason" ? "border-redline" : "border-field"
                }`}
              />
              {fieldError?.target === "reason" ? (
                <p role="alert" className="pr-reveal-up text-[13px] font-medium text-redline">
                  {fieldError.message}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[13px] text-graphite">
                Recorded in the signed decision log.
              </span>
              <Button type="submit" variant={isDecided ? "tick" : "primary"}>
                {isDecided ? "Update decision" : "Decide"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </article>
  );
}
