"use strict";

const graph = document.querySelector(".workflow-graph");
const svg = graph.querySelector(".workflow-edges");
const paths = svg.querySelector(".workflow-paths");
const steps = Array.from(graph.querySelectorAll(".workflow-step"));
const diagramWidth = window.matchMedia("(min-width: 1021px)");
const marker = "url(#workflow-arrow)";

function point(card, origin) {
  const box = card.getBoundingClientRect();
  return {
    left: box.left - origin.left,
    right: box.right - origin.left,
    top: box.top - origin.top,
    bottom: box.bottom - origin.top,
    center: (box.left + box.width / 2) - origin.left,
    headingEnd: card.closest(".workflow-stage").querySelector("h2").getBoundingClientRect().right - origin.left,
  };
}

function spreadExit(from, to) {
  const margin = (from.right - from.left) * 0.2;
  return Math.max(from.left + margin, Math.min(from.right - margin, to));
}

function topEntry(from, to) {
  const margin = Math.min(36, (to.right - to.left) * 0.2);
  return Math.min(to.right - margin, Math.max(to.left + margin, to.headingEnd + 8, from));
}

function drawPath(shape, { arrow = true, variant = "" } = {}) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("class", ["workflow-edge", variant].filter(Boolean).join(" "));
  path.setAttribute("d", shape);
  if (arrow) path.setAttribute("marker-end", marker);
  paths.append(path);
}

function connect(from, to, variant) {
  const end = topEntry(from.center, to);
  const start = spreadExit(from, end);
  const elbow = (from.bottom + to.top) / 2;
  drawPath(`M ${start} ${from.bottom} V ${elbow} H ${end} V ${to.top - 1}`, { variant });
}

function merge(inputs, outputs) {
  const start = Math.max(...inputs.map(card => card.bottom));
  const end = Math.min(...outputs.map(card => card.top));
  const x = outputs.reduce((sum, card) => sum + card.center, 0) / outputs.length;
  const join = start + (end - start) * 0.32;
  const split = start + (end - start) * 0.68;

  for (const from of inputs) {
    const exit = spreadExit(from, x);
    drawPath(`M ${exit} ${from.bottom} V ${join} H ${x}`, { arrow: false });
  }
  if (outputs.length === 1) {
    drawPath(`M ${x} ${join} V ${end - 1}`);
    return;
  }
  drawPath(`M ${x} ${join} V ${split}`, { arrow: false });
  for (const to of outputs) {
    drawPath(`M ${x} ${split} H ${to.center} V ${to.top - 1}`);
  }
}

function drawEdges() {
  paths.replaceChildren();
  if (!diagramWidth.matches) return;

  const bounds = graph.getBoundingClientRect();
  const positions = new Map(steps.map(card => [card.id.slice(5), point(card, bounds)]));
  const mergeGroups = new Map();

  for (const step of steps) {
    if (!step.dataset.from) continue;
    const to = positions.get(step.id.slice(5));
    const parents = step.dataset.from.split(" ");
    if (parents.length > 1) {
      const group = mergeGroups.get(step.dataset.from) ?? [];
      group.push(to);
      mergeGroups.set(step.dataset.from, group);
      continue;
    }
    const from = positions.get(parents[0]);
    const optional = step.id === "step-desktop" || step.id === "step-audit";
    connect(from, to, optional ? "is-conditional" : "");
  }
  for (const [parents, outputs] of mergeGroups) {
    merge(parents.split(" ").map(id => positions.get(id)), outputs);
  }

  const quality = positions.get("quality");
  const audit = positions.get("audit");
  const gutter = quality.left / 2;
  const qualityExit = (quality.top + quality.bottom) / 2;
  const auditEntry = (audit.top + audit.bottom) / 2;
  drawPath(`M ${quality.left} ${qualityExit} H ${gutter} V ${auditEntry} H ${audit.left - 1}`,
    { variant: "is-bypass" });
}

const dialog = document.querySelector(".workflow-dialog");
const title = dialog.querySelector("h2");
const content = dialog.querySelector(".dialog-content");
let activeTrigger;

graph.addEventListener("click", event => {
  const trigger = event.target.closest(".step-details");
  if (!trigger) return;

  const step = trigger.closest(".workflow-step");
  activeTrigger = trigger;
  title.textContent = trigger.textContent.trim();
  content.replaceChildren(step.querySelector("template").content.cloneNode(true));
  dialog.showModal();
  dialog.scrollTop = 0;
});

dialog.addEventListener("close", () => activeTrigger?.focus({ preventScroll: true }));

let drawFrame;
const resizeObserver = new ResizeObserver(() => {
  cancelAnimationFrame(drawFrame);
  drawFrame = requestAnimationFrame(drawEdges);
});
resizeObserver.observe(graph);
diagramWidth.addEventListener("change", drawEdges);
drawEdges();
