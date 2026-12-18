import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { autoFitOnShow, computeFit, fitInsets, revealPan, zoomAbout, ZOOM_KEY_FACTOR, MAX_SCALE, MIN_SCALE, FIT_GUTTER, type Box, type Insets, type Fit } from "../src/areas/studio/canvas/fit.js";

/**
 * Where the content box lands on screen, in the element's own pixel space.
 *
 * This mirrors what the browser does with Panzoom's transform, and it is the
 * reason the assertions below read as geometry rather than as a second copy
 * of the formula: `transform: scale(s) translate(x, y)` with
 * `transform-origin: 50% 50%` maps a user-space point `p` to
 * `C + s * (p + t - C)`, where `C` is the element centre.
 */
function project(fit: Fit, content: Box, element: { width: number; height: number }) {
  const cx = element.width / 2;
  const cy = element.height / 2;
  const left = cx + fit.scale * (content.x + fit.x - cx);
  const top = cy + fit.scale * (content.y + fit.y - cy);
  return { left, top, right: left + content.width * fit.scale, bottom: top + content.height * fit.scale };
}

/** The area the fit must land inside, after the insets come off. */
function target(element: { width: number; height: number }, insets: Insets) {
  return {
    left: insets.left,
    top: insets.top,
    right: element.width - insets.right,
    bottom: element.height - insets.bottom,
  };
}

// A toolbar 38px tall at 8px from the top edge, plus the gutter.
const TOOLBAR_CLEARANCE = 38 + 8 + FIT_GUTTER;
const INSETS: Insets = { top: TOOLBAR_CLEARANCE, right: FIT_GUTTER, bottom: FIT_GUTTER, left: FIT_GUTTER };

// The graph from issue #3: request -> decision -> approved/rejected, as
// `autoPlaceSteps` positions it (three columns of 240, two rows of 120, nodes
// 180x60). The box is an input to computeFit, so this file stays green
// whatever those constants say — which is exactly why it has to be re-derived
// by hand when they move, rather than left to a failing assertion.
const GRAPH: Box = { x: 0, y: 0, width: 660, height: 180 };

describe("canvas fit: a canvas wider than the graph", () => {
  const element = { width: 1200, height: 800 };

  it("keeps the scale at 1 and centres the graph in the inset area", () => {
    // Worked by hand, so a reader can check it without running anything.
    // Usable area 1168x722. Scale min(1168/660, 722/180, 1) = 1.
    // Target centre (16 + 584, 62 + 361) = (600, 423); element centre
    // (600, 400); content centre (330, 90).
    // x = (600 - 600)/1 + 600 - 330 = 270
    // y = (423 - 400)/1 + 400 -  90 = 333
    const fit = computeFit(GRAPH, element, INSETS);
    expect(fit.scale).toBe(1);
    expect(fit.x).toBeCloseTo(270, 6);
    expect(fit.y).toBeCloseTo(333, 6);
  });

  it("lands the graph inside the inset area", () => {
    const fit = computeFit(GRAPH, element, INSETS);
    const box = project(fit, GRAPH, element);
    const area = target(element, INSETS);
    expect(box.left).toBeGreaterThanOrEqual(area.left);
    expect(box.top).toBeGreaterThanOrEqual(area.top);
    expect(box.right).toBeLessThanOrEqual(area.right);
    expect(box.bottom).toBeLessThanOrEqual(area.bottom);
  });
});

describe("canvas fit: a canvas narrower than the graph", () => {
  // 500px wide is the studio canvas with the inspector open, which is the
  // case issue #3 reports and the case the shipped formula gets wrong. 576px
  // is the canvas's 36rem floor, not its height: the column grows with the
  // window above that floor. `computeFit` takes the size as an argument, so
  // this case holds whatever the real column measures.
  const element = { width: 500, height: 576 };

  it("reduces the scale below 1", () => {
    const fit = computeFit(GRAPH, element, INSETS);
    expect(fit.scale).toBeLessThan(1);
    expect(fit.scale).toBeCloseTo(468 / 660, 6);
  });

  it("lands both horizontal edges exactly on the inset area", () => {
    const fit = computeFit(GRAPH, element, INSETS);
    const box = project(fit, GRAPH, element);
    const area = target(element, INSETS);
    expect(box.left).toBeCloseTo(area.left, 6);
    expect(box.right).toBeCloseTo(area.right, 6);
  });

  it("centres the graph vertically within the inset area", () => {
    const fit = computeFit(GRAPH, element, INSETS);
    const box = project(fit, GRAPH, element);
    const area = target(element, INSETS);
    expect((box.top + box.bottom) / 2).toBeCloseTo((area.top + area.bottom) / 2, 6);
  });

  it("clips no edge of the graph", () => {
    const fit = computeFit(GRAPH, element, INSETS);
    const box = project(fit, GRAPH, element);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(element.width);
    expect(box.bottom).toBeLessThanOrEqual(element.height);
  });
});

describe("canvas fit: the toolbar overlay", () => {
  it("keeps the graph's top edge below the toolbar", () => {
    const element = { width: 500, height: 576 };
    const fit = computeFit(GRAPH, element, INSETS);
    const box = project(fit, GRAPH, element);
    expect(box.top).toBeGreaterThanOrEqual(TOOLBAR_CLEARANCE);
  });

  it("does not spend the toolbar's clearance on the bottom edge as well", () => {
    // A symmetric inset would; this asymmetry is why the pan carries the
    // division by the scale.
    const element = { width: 500, height: 576 };
    const fit = computeFit(GRAPH, element, INSETS);
    const box = project(fit, GRAPH, element);
    expect(element.height - box.bottom).toBeLessThan(box.top);
  });
});

describe("canvas fit: a content box offset from the origin", () => {
  it("frames a graph whose steps all sit at negative coordinates", () => {
    const element = { width: 500, height: 576 };
    const shifted: Box = { x: -900, y: -400, width: 660, height: 180 };
    const fit = computeFit(shifted, element, INSETS);
    const box = project(fit, shifted, element);
    const area = target(element, INSETS);
    expect(box.left).toBeCloseTo(area.left, 6);
    expect(box.right).toBeCloseTo(area.right, 6);
    expect((box.top + box.bottom) / 2).toBeCloseTo((area.top + area.bottom) / 2, 6);
  });
});

describe("canvas fit: repeated activation", () => {
  it("returns the same result for the same inputs", () => {
    const element = { width: 500, height: 576 };
    const first = computeFit(GRAPH, element, INSETS);
    const second = computeFit(GRAPH, element, INSETS);
    expect(second).toEqual(first);
  });

  it("ignores the scale the canvas already holds", () => {
    // The element size is the layout box, so it does not change with the
    // zoom. Feeding the same layout box twice must agree, which is what the
    // shipped code fails by reading a transformed rect instead.
    const element = { width: 500, height: 576 };
    const fit = computeFit(GRAPH, element, INSETS);
    const again = computeFit(GRAPH, { width: 500, height: 576 }, INSETS);
    expect(again).toEqual(fit);
  });
});

describe("canvas fit: bounds", () => {
  it("clamps to the minimum scale for a graph far wider than the canvas", () => {
    const element = { width: 500, height: 576 };
    const huge: Box = { x: 0, y: 0, width: 20000, height: 174 };
    expect(computeFit(huge, element, INSETS).scale).toBe(MIN_SCALE);
  });

  it("never magnifies a graph smaller than the canvas", () => {
    const element = { width: 1200, height: 800 };
    const tiny: Box = { x: 0, y: 0, width: 100, height: 50 };
    expect(computeFit(tiny, element, INSETS).scale).toBe(1);
  });
});

describe("canvas fit: an empty canvas", () => {
  it("returns a neutral fit for a zero-sized content box", () => {
    const element = { width: 500, height: 576 };
    expect(computeFit({ x: 0, y: 0, width: 0, height: 0 }, element, INSETS)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("returns a neutral fit for a zero-sized element", () => {
    expect(computeFit(GRAPH, { width: 0, height: 0 }, INSETS)).toEqual({ scale: 1, x: 0, y: 0 });
  });
});

describe("canvas fit: the insets", () => {
  it("clears the toolbar's bottom edge plus the gutter on top, the gutter elsewhere", () => {
    expect(fitInsets(46)).toEqual({ top: 46 + FIT_GUTTER, right: FIT_GUTTER, bottom: FIT_GUTTER, left: FIT_GUTTER });
  });
});

describe("canvas fit: revealPan", () => {
  const view = { width: 800, height: 600 };
  const insets = fitInsets(46);
  // Room between the insets: x 16..784, y 62..584.

  for (const scale of [1, 0.5, 2]) {
    const current: Fit = { scale, x: 30, y: -20 };
    const tag = `at scale ${scale}`;

    it(`leaves a box in view where it is, ${tag}`, () => {
      const box: Box = { x: 100, y: 100, width: 100, height: 60 };
      expect(revealPan(box, view, insets, current)).toEqual(current);
    });

    it(`shifts a box past the right edge left until it meets the inset, ${tag}`, () => {
      const box: Box = { x: 750, y: 100, width: 100, height: 60 };
      const next = revealPan(box, view, insets, current);
      expect(next.scale).toBe(scale);
      expect(next.y).toBe(current.y);
      expect(next.x).toBeCloseTo(current.x - (850 - (800 - FIT_GUTTER)) / scale, 9);
    });

    it(`shifts a box past the left edge right until it meets the inset, ${tag}`, () => {
      const box: Box = { x: -40, y: 100, width: 100, height: 60 };
      const next = revealPan(box, view, insets, current);
      expect(next.x).toBeCloseTo(current.x + (FIT_GUTTER + 40) / scale, 9);
      expect(next.y).toBe(current.y);
    });

    it(`shifts a box past the bottom edge up until it meets the inset, ${tag}`, () => {
      const box: Box = { x: 100, y: 560, width: 100, height: 60 };
      const next = revealPan(box, view, insets, current);
      expect(next.y).toBeCloseTo(current.y - (620 - (600 - FIT_GUTTER)) / scale, 9);
      expect(next.x).toBe(current.x);
    });

    it(`shifts a box under the toolbar inset down, ${tag}`, () => {
      const box: Box = { x: 100, y: 20, width: 100, height: 60 };
      const next = revealPan(box, view, insets, current);
      expect(next.y).toBeCloseTo(current.y + (insets.top - 20) / scale, 9);
      expect(next.x).toBe(current.x);
    });

    it(`aligns a box wider than the room to the left inset, ${tag}`, () => {
      const box: Box = { x: 300, y: 100, width: 900, height: 60 };
      const next = revealPan(box, view, insets, current);
      expect(next.x).toBeCloseTo(current.x + (insets.left - 300) / scale, 9);
    });

    it(`aligns a box taller than the room to the top inset, ${tag}`, () => {
      const box: Box = { x: 100, y: 300, width: 100, height: 700 };
      const next = revealPan(box, view, insets, current);
      expect(next.y).toBeCloseTo(current.y + (insets.top - 300) / scale, 9);
    });

    it(`puts the revealed box inside the room, ${tag}`, () => {
      const box: Box = { x: 790, y: 590, width: 100, height: 60 };
      const next = revealPan(box, view, insets, current);
      const dx = (next.x - current.x) * scale;
      const dy = (next.y - current.y) * scale;
      expect(box.x + dx + box.width).toBeCloseTo(view.width - insets.right, 9);
      expect(box.y + dy + box.height).toBeCloseTo(view.height - insets.bottom, 9);
    });
  }
});

describe("canvas fit: zoomAbout", () => {
  const view = { width: 800, height: 600 };
  const centre = { x: 400, y: 300 };

  /** Where a user-space point lands on screen: `C + s * (p + t - C)`. */
  const screenOf = (fit: Fit, p: { x: number; y: number }) => ({
    x: centre.x + fit.scale * (p.x + fit.x - centre.x),
    y: centre.y + fit.scale * (p.y + fit.y - centre.y),
  });

  it("steps by 1.25 each way", () => {
    expect(ZOOM_KEY_FACTOR).toBe(1.25);
  });

  for (const [from, to] of [
    [1, 1.25],
    [1, 0.8],
    [0.5, 0.625],
    [1.5, 1.2],
  ] as const) {
    it(`keeps the anchor's screen point fixed going ${from} to ${to}`, () => {
      const current: Fit = { scale: from, x: 30, y: -20 };
      // The anchor's screen point, and the user-space point under it.
      const anchor = { x: 150, y: 480 };
      const under = { x: centre.x + (anchor.x - centre.x) / from - current.x, y: centre.y + (anchor.y - centre.y) / from - current.y };
      const next = zoomAbout(current, to, anchor, view);
      expect(next.scale).toBeCloseTo(to, 10);
      const after = screenOf(next, under);
      expect(after.x).toBeCloseTo(anchor.x, 6);
      expect(after.y).toBeCloseTo(anchor.y, 6);
    });
  }

  it("leaves the pan as it was for a centre anchor", () => {
    const current: Fit = { scale: 1, x: 30, y: -20 };
    expect(zoomAbout(current, 1.25, centre, view)).toEqual({ scale: 1.25, x: 30, y: -20 });
  });

  it("clamps at MAX_SCALE", () => {
    const next = zoomAbout({ scale: 1.9, x: 0, y: 0 }, 1.9 * ZOOM_KEY_FACTOR, { x: 100, y: 100 }, view);
    expect(next.scale).toBe(MAX_SCALE);
  });

  it("clamps at MIN_SCALE", () => {
    const next = zoomAbout({ scale: 0.3, x: 0, y: 0 }, 0.3 / ZOOM_KEY_FACTOR, { x: 100, y: 100 }, view);
    expect(next.scale).toBe(MIN_SCALE);
  });

  it("changes nothing at a bound it already holds", () => {
    const current: Fit = { scale: MAX_SCALE, x: 12, y: 7 };
    expect(zoomAbout(current, MAX_SCALE * ZOOM_KEY_FACTOR, { x: 100, y: 100 }, view)).toEqual(current);
  });
});

describe("canvas frame: clips instead of scrolling", () => {
  const source = readFileSync(new URL("../src/areas/studio/canvas/CanvasView.tsx", import.meta.url), "utf8");

  it("sets overflow: \"clip\" on the wrap style", () => {
    expect(/wrap: \{[^}]*?overflow: "clip"/s.test(source)).toBe(true);
  });

  it("passes overflow: \"clip\" to Panzoom", () => {
    expect(/Panzoom\(el, \{[^}]*?overflow: "clip"/s.test(source)).toBe(true);
  });
});

describe("autoFitOnShow: the automatic fit runs once, on the first show", () => {
  /** Walks one mount's renders as `CanvasView`'s effect does and counts the fits. */
  function fitsOver(renders: { visible: boolean; steps: number }[]): number {
    let latched = false;
    let fits = 0;
    for (const { visible, steps } of renders) {
      const step = autoFitOnShow(latched, visible, steps);
      if (step === "wait") continue;
      latched = true;
      if (step === "fit") fits += 1;
    }
    return fits;
  }

  it("fits a draft that opens with steps, once", () => {
    expect(fitsOver([{ visible: true, steps: 2 }, { visible: true, steps: 3 }])).toBe(1);
  });

  it("fits nothing in a mount whose draft opened empty, when steps arrive later", () => {
    expect(autoFitOnShow(false, true, 0)).toBe("latch");
    expect(fitsOver([{ visible: true, steps: 0 }, { visible: true, steps: 1 }, { visible: true, steps: 2 }])).toBe(0);
  });

  it("waits while the canvas is hidden, then fits on the first show", () => {
    expect(autoFitOnShow(false, false, 0)).toBe("wait");
    expect(fitsOver([{ visible: false, steps: 0 }, { visible: false, steps: 1 }, { visible: true, steps: 1 }])).toBe(1);
  });

  it("is what CanvasView's effect reads", () => {
    const source = readFileSync(new URL("../src/areas/studio/canvas/CanvasView.tsx", import.meta.url), "utf8");
    // The latch, the wait return before it and the fit after it, in one sequence.
    expect(source).toMatch(
      /autoFitOnShow\(hasFitOnLoad\.current, visible, nodePositions\.length\);\s*if \(step === "wait"\) return;\s*hasFitOnLoad\.current = true;\s*if \(step === "fit"\) fitToView\(\);/,
    );
  });
});
