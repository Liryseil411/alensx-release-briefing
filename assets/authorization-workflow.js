"use strict";

const graph = document.querySelector(".workflow-graph");
const svg = graph.querySelector(".workflow-edges");
const paths = svg.querySelector(".workflow-paths");
const steps = Array.from(graph.querySelectorAll(".workflow-step"));
let zoom = 1;
const diagramWidth = window.matchMedia("(min-width: 1021px)");
const marker = "url(#workflow-arrow)";

function point(card, origin) {
  const box = card.getBoundingClientRect();
  return {
    left: (box.left - origin.left) / zoom,
    right: (box.right - origin.left) / zoom,
    top: (box.top - origin.top) / zoom,
    bottom: (box.bottom - origin.top) / zoom,
    center: ((box.left + box.width / 2) - origin.left) / zoom,
    headingEnd: (card.closest(".workflow-stage").querySelector("h2").getBoundingClientRect().right - origin.left) / zoom,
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
  if (!diagramWidth.matches || graph.querySelector(".workflow-stage").hidden) return;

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
  const methods = step.querySelector('.step-methods')?.cloneNode(true);
  const timing = step.querySelector('.step-timing')?.cloneNode(true);
  if (timing) content.prepend(timing);
  if (methods) content.prepend(methods);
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

const board = document.querySelector('#flow-board');
const viewport = document.querySelector('#flow-window');
const reset = document.querySelector('#zoom-reset');
const full = document.querySelector('#full');
const fitButton = document.querySelector('#fit');
let fitting = false;

function scaleTo(value, fit = false) {
  fitting = fit;
  zoom = Math.max(.25, Math.min(2, value));
  graph.style.zoom = zoom;
  reset.textContent = Math.round(zoom * 100) + '%';
  fitButton.setAttribute('aria-pressed', String(fitting));
  document.getElementById('zoom-in').disabled = zoom >= 2;
  document.getElementById('zoom-out').disabled = zoom <= .25;
  drawEdges();
}
function resizeDiagram() {
  // Keep the node grid stable when zooming. Scale SVG coordinates in the same space.
  graph.style.width = viewport.clientWidth + 'px';
  if (fitting) {
    const room = Math.max(220, innerHeight - board.querySelector('.flow-tools').offsetHeight - 80);
    scaleTo(Math.min(1, room / graph.offsetHeight), true);
  }
  drawEdges();
}
document.getElementById('zoom-out').onclick = () => scaleTo(zoom - .1);
document.getElementById('zoom-in').onclick = () => scaleTo(zoom + .1);
reset.onclick = () => scaleTo(1);
fitButton.onclick = () => {
  if (fitting) scaleTo(1);
  else {
    fitting = true;
    resizeDiagram();
    viewport.scrollIntoView({block:'nearest'});
  }
};
function syncFull() {
  const expanded = !!document.fullscreenElement || board.classList.contains('expanded');
  full.textContent = expanded ? '退出全屏' : '全屏';
  full.setAttribute('aria-pressed', String(expanded));
  resizeDiagram();
}
full.onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (!board.classList.contains('expanded') && document.fullscreenEnabled) {
    try { await board.requestFullscreen(); return; } catch { /* use the in-page view */ }
  }
  board.classList.toggle('expanded');
  syncFull();
};
document.addEventListener('fullscreenchange', syncFull);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !dialog.open && board.classList.contains('expanded')) {
    board.classList.remove('expanded');
    syncFull();
  }
});
const stages = [...graph.querySelectorAll('.workflow-stage')];
const recurringStage = graph.querySelector('[aria-labelledby="stage-recurring"]');

function selectStage() {
  const target = document.getElementById(location.hash.slice(1));
  const all = location.hash === '#flow-all';
  const recurring = recurringStage.contains(target);
  const selected = all ? '#flow-all' : recurring ? '#stage-recurring' : '#stage-1';
  for (const stage of stages) stage.hidden = !all && (stage === recurringStage) !== recurring;
  board.classList.toggle('recurring-only', recurring && !all);
  for (const link of board.querySelectorAll('.seg a')) {
    if (link.hash === selected) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
  resizeDiagram();
  viewport.scrollLeft = 0;
  if (target && graph.contains(target) && location.hash !== selected) {
    target.scrollIntoView({block:'center'});
  } else if (document.fullscreenElement || board.classList.contains('expanded')) {
    board.scrollTop = 0;
  } else {
    window.scrollTo(0,0);
  }
}
board.querySelector('.seg').addEventListener('click', event => {
  const link = event.target.closest('a');
  if (link && link.hash === location.hash) {
    event.preventDefault();
    selectStage();
  }
});
window.addEventListener('hashchange', selectStage);
new ResizeObserver(resizeDiagram).observe(viewport);
selectStage();
