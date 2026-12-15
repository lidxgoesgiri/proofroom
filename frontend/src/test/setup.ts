import "@testing-library/jest-dom/vitest";

// jsdom has no SVG geometry; tick marks and Rough Notation measure stroke lengths to animate them.
if (typeof SVGElement !== "undefined") {
  Object.defineProperty(SVGElement.prototype, "getTotalLength", { configurable: true, value: () => 100 });
}
