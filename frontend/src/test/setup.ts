import "@testing-library/jest-dom/vitest";

// jsdom has no SVG geometry; tick marks and Rough Notation measure stroke lengths to animate them.
Object.defineProperty(SVGElement.prototype, "getTotalLength", { configurable: true, value: () => 100 });
