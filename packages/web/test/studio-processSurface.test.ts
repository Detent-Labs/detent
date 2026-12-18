import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";
import { PROCESS_TABS } from "../src/areas/studio/routing.js";

/**
 * The shape of the one process surface, guarded at the source.
 *
 * No harness in this package can mount the surface: `DraftProvider` fetches on
 * mount and `renderToStaticMarkup` never resolves those effects, which is why
 * every other test over this component renders a hand-built `DraftContext`
 * instead. So the facts a mount would show — that all six bodies render, that
 * none unmounts on a tab switch, that the two screens collapsed into one — are
 * asserted the way `studio-no-confirm.test.ts` asserts its own: read the file,
 * match a pattern.
 *
 * A browser check covers what this cannot see, per `development-toolchain`'s
 * split rule: that a half-typed value survives a real tab switch.
 */
const ROOT = new URL("../", import.meta.url).pathname;
const read = (file: string) => readFileSync(`${ROOT}${file}`, "utf8");

const SURFACE = "src/areas/studio/screens/EditScreen.tsx";

/** Block comments first, then line comments — the order matters for a `//`
 * inside a block comment. A name in a comment is not a call. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

describe("the two screens collapsed into one surface", () => {
  it("leaves no panels screen behind", () => {
    expect(existsSync(`${ROOT}src/areas/studio/screens/PanelsScreen.tsx`)).toBe(false);
  });

  it("renders one body per tab, all six of them", () => {
    const code = stripComments(read(SURFACE));
    // Every `tabPanel("<name>"` call the surface makes, whatever line the
    // argument sits on.
    const mounted = [...code.matchAll(/tabPanel\(\s*"([a-zA-Z]+)"/g)].map((m) => m[1]);

    expect(mounted).toHaveLength(PROCESS_TABS.length);
    expect(mounted.sort()).toEqual([...PROCESS_TABS].sort());
  });

  it("hides a body rather than unmounting it, so it keeps its half-typed values", () => {
    const code = stripComments(read(SURFACE));

    // `hidden` takes the subtree out of the tab order and the accessibility
    // tree while the subtree itself stays mounted. The named hidden style
    // rides along because a compiled `display` would otherwise beat the UA
    // sheet's own `[hidden]` rule.
    expect(code).toContain("hidden={hide}");
    expect(code).toContain("styles.tabBodyHidden");
  });
});

describe("what the surface no longer carries", () => {
  it("stands no canvas ribbon and no bar over the canvas", () => {
    const code = stripComments(read(SURFACE));

    expect(code).not.toContain("ribbon");
    expect(code).not.toContain("Ribbon");
  });

  it("stands no index rail of view names", () => {
    // The Catalog and Where values come from views keep their own entity
    // rails: a field still moves into a group and out of it from a row. The
    // tab row stands where a rail of view names would.
    const code = stripComments(read(SURFACE));

    expect(code).not.toContain("panelsRail");
    expect(code).not.toContain("PanelsScreen");
  });

  it("keeps the header bar clear of the Structure and JSON pair", () => {
    const code = stripComments(read("src/areas/studio/panels/ProcessHeaderBar.tsx"));

    expect(code).not.toContain("surfaceToggle");
    expect(code).not.toContain('role="tablist"');
  });

  it("gives the header bar menu the Views and Draft groups, with Discard draft and no Save or Publish", () => {
    const code = stripComments(read("src/areas/studio/panels/ProcessHeaderBar.tsx"));
    // Publish stands in the header row itself, so the "clear of"
    // assertion reads the menu's own slice. A whole-file search would find them.
    // The slice ends where the confirmation dialogs begin, not at </header>:
    // PublishConfirmDialog's own `busy={actions.publishing}`
    // prop sits between the menu and </header>, and "actions.publishing"
    // contains "actions.publish" as a substring.
    const menuAt = code.indexOf("styles.headerBarMenu)} ref={menuRef}");
    const dialogsAt = code.indexOf('actions.pendingDialog === "publish"', menuAt);
    const menu = code.slice(menuAt, dialogsAt);

    expect(menuAt).toBeGreaterThan(-1);
    expect(dialogsAt).toBeGreaterThan(-1);
    expect(code).not.toContain("actions.save(");
    expect(menu).not.toContain("actions.publish");
    expect(menu).toContain("runMenuAction(actions.discard)");
    expect(menu).toContain("btn btn-secondary btn-destructive");
    // The process settings and the admin groups link stand on the Settings tab.
    expect(menu).toContain("headerBar.menuGroupViews");
    expect(menu).toContain("headerBar.menuGroupDraft");
    expect(menu).toContain("headerBar.versions");
    expect(menu).not.toContain("AddLocaleControl");
    expect(menu).not.toContain("headerBar.manageGroups");
    // They render in the header row's own top-level code.
    expect(code).toContain("actions.publish");
  });

  it("stands the open menu above the field matrix's sticky headers", () => {
    const code = stripComments(read("src/areas/studio/panels/ProcessHeaderBar.tsx"));
    const panel = code.slice(code.indexOf("headerBarMenuPanel: {"), code.indexOf("headerBarMenuGroup: {"));

    expect(panel).toContain("zIndex: 4");
  });

  it("returns the discard dialog's focus to the menu trigger", () => {
    const code = stripComments(read("src/areas/studio/panels/ProcessHeaderBar.tsx"));
    const dialog = code.slice(code.indexOf("<DiscardDraftDialog"));

    expect(dialog).toContain("triggerRef={triggerRef}");
  });

  // The menu is a conditional render: its entry unmounts in the commit that
  // closes it, so the dialog's focus return needs the trigger to hold the
  // focus before the entry goes.
  it("focuses the ⋮ trigger before a menu action closes the menu", () => {
    const code = stripComments(read("src/areas/studio/panels/ProcessHeaderBar.tsx"));
    const run = code.slice(code.indexOf("const runMenuAction"), code.indexOf("const dialogOpen"));

    expect(run).toContain("triggerRef.current?.focus()");
    expect(run.indexOf("triggerRef.current?.focus()")).toBeLessThan(run.indexOf("setMenuOpen(false)"));
    expect(run.indexOf("setMenuOpen(false)")).toBeLessThan(run.indexOf("action()"));
  });

  it("reads the discard request's pending flag and a running save into the discard dialog's busy", () => {
    const code = stripComments(read("src/areas/studio/panels/ProcessHeaderBar.tsx"));
    const dialog = code.slice(code.indexOf("<DiscardDraftDialog"));

    expect(dialog).toContain("busy={actions.discarding || actions.saving}");
  });

  // `studio-draftToolbarState.test.ts` tests the rule. This pins its wiring: the
  // inputs the effect hands over, and the wait for the save's answer.
  it("wires Try again's focus, its removal and the focus on the body into saveFocusTarget", () => {
    const code = stripComments(read("src/areas/studio/panels/ProcessHeaderBar.tsx"));
    const effect = code.slice(code.indexOf("useEffect(() => {\n    if (actions.saving) return;"), code.indexOf("const runMenuAction"));

    expect(code).toContain("tryAgainHeld.current = true");
    expect(code).toContain("tryAgainHeld.current = false");
    expect(effect).toContain("saveFocusTarget({ heldControl: tryAgainHeld.current, controlGone: tryAgainGone, focusOnBody: document.activeElement === document.body })");
    expect(effect).toContain('target === "stateLine"');
    expect(effect).toContain("[actions.saving, isDirty, tryAgainGone]");
  });

  it("sizes the process name to its text, up to the cap", () => {
    const code = stripComments(read("src/areas/studio/panels/ProcessHeaderBar.tsx"));
    const name = code.slice(code.indexOf("headerBarName: {"), code.indexOf("headerBarNameInput: {"));
    const input = code.slice(code.indexOf("headerBarNameInput: {"), code.indexOf("warning: {"));

    expect(name).toContain('maxWidth: "min(40ch, 100%)"');
    expect(name).toContain("minWidth: 0");
    expect(input).toContain('fieldSizing: "content"');
    expect(input).toContain('maxWidth: "100%"');
  });
});

describe("the process surface's frame around the header bar", () => {
  it("keeps no screen nav above the bar", () => {
    const code = stripComments(read(SURFACE));

    expect(code).not.toContain("<nav");
    expect(code).not.toContain("studioHeaderNav");
    expect(code).not.toContain("studioBackInNav");
    expect(code).toContain('onBack={() => navigate({ name: "processes" })}');
  });

  it("renders the structural banner after the bar", () => {
    const code = stripComments(read(SURFACE));
    const barAt = code.indexOf("<ProcessHeaderBar");
    const bannerAt = code.indexOf("structuralBannerStands(validation, openTab, jsonOpen) &&");

    expect(barAt).toBeGreaterThan(-1);
    expect(bannerAt).toBeGreaterThan(code.indexOf("/>", barAt));
  });

  // `studio-draftToolbarState.test.ts` tests the transition. This pins its
  // wiring: a publish raises the flag, and each render feeds it the dirty state.
  it("wires the just-published flag to a publish and to justPublishedAfter", () => {
    const code = stripComments(read(SURFACE));

    expect(code).toContain("setJustPublished(result !== null)");
    expect(code).toContain("justPublishedAfter(justPublished, dirtyNow)");
  });

  it("opens Settings on its Process view, leaving the form editor where one stands", () => {
    const code = stripComments(read(SURFACE));
    const opener = code.slice(code.indexOf("const openSettings = "), code.indexOf("const leaveFormEditor = "));

    expect(opener).toContain('leaveFormEditorFor("settings")');
    expect(opener).toContain('goToTab("settings", "process")');
    expect(opener).toContain('setPendingFocus({ tab: "settings" })');
  });
});

/**
 * A Fix control's landing (`studio-process-tabs`, design.md D7). The shape that
 * keeps it working is one batch and one effect, read off the source; the focus
 * itself is walked in the browser.
 */
describe("the structural banner", () => {
  it("takes the refusal color as plain text, with no stamp", () => {
    const style = read(SURFACE).match(/draftIncomplete: \{[^}]*\}/)?.[0] ?? "";
    expect(style).toContain("color: colors.refusal");
    expect(style).not.toContain("borderWidth");
    expect(style).not.toContain("rotate");
  });
});

describe("the JSON surface's note", () => {
  it("clears on an Apply", () => {
    const mount = read(SURFACE).match(/<JsonView[\s\S]*?\/>/)?.[0] ?? "";
    expect(mount.indexOf("setJsonNote(undefined)")).toBeGreaterThan(-1);
    expect(mount.indexOf("setJsonNote(undefined)")).toBeLessThan(mount.indexOf("replace(next)"));
  });
});

describe("the Fix control's landing", () => {
  const body = () => stripComments(read(SURFACE));
  const slice = (code: string, from: string, to: string) => code.slice(code.indexOf(from), code.indexOf(to, code.indexOf(from)));

  it("points the rail's Fix at fixCheck, over the draft", () => {
    expect(body()).toContain("onFix={(issue) => fixCheck(checkTarget(issue, draft), issueText(issue))}");
  });

  it("keeps openTabFromRow for a Read by row, with focus on the tab", () => {
    const code = body();
    const row = slice(code, "const openTabFromRow = ", "const fixCheck = ");

    expect(code).toContain("else openTabFromRow(action.target);");
    expect(row).toContain("setPendingFocus({ tab: target.tab })");
  });

  it("opens the JSON surface and asks for focus in one batch", () => {
    const fix = slice(body(), "const fixCheck = ", "useEffect(");

    expect(fix).toContain("setJsonOpen(true);");
    expect(fix).toContain("setJsonNote(sentence);");
    expect(fix).toContain("setPendingFocus(fixPendingFocus(target))");
  });

  it("leaves a field's and a source's focus to the Fields tab", () => {
    const fix = slice(body(), "const fixCheck = ", "useEffect(");
    const request = fix.indexOf("setFixRequest(");

    expect(request).toBeGreaterThan(-1);
    expect(fix.indexOf("return;", request)).toBeGreaterThan(-1);
    expect(fix.indexOf("return;", request)).toBeLessThan(fix.indexOf("setPendingFocus("));
  });

  it("keys the focus effect on the tab and the request, acts on its own tab alone, and clears", () => {
    const code = body();
    const effect = slice(code, "if (!pendingFocusLands(pendingFocus, openTab, sectionRequest)) return;", "}, [openTab, pendingFocus, sectionRequest]);");

    expect(code).toContain("}, [openTab, pendingFocus, sectionRequest]);");
    expect(effect).toContain("if (element === null) focusTabButton(openTab);");
    expect(effect).toContain("else if (pendingFocus.toTop) focusAtTop(element);");
    expect(effect).toContain("setPendingFocus(undefined);");
  });

  // `pressTab` is the handler the tab row's `onOpen` takes. The body is cut by
  // brace matching from its `const`, so a function declared after it is not in it.
  const pressTabBody = (code: string): string => {
    const open = code.indexOf("{", code.indexOf("const pressTab = "));
    let depth = 0;
    for (let i = open; i < code.length; i++) {
      if (code[i] === "{") depth++;
      else if (code[i] === "}" && --depth === 0) return code.slice(open + 1, i);
    }
    return "";
  };

  it("leaves the JSON surface on any tab press, and drops the check's sentence with it", () => {
    const press = pressTabBody(body());

    expect(press).toContain("setJsonOpen(false);");
    expect(press).toContain("setJsonNote(undefined);");
    expect(press).toContain("goToTab(target)");
    expect(press).toContain("leaveFormEditorFor(target)");
  });

  it("lands focus on the pressed tab only after the JSON surface lets go", () => {
    expect(pressTabBody(body())).toContain("setPendingFocus({ tab: target })");
  });

  it("hands the tab row pressTab, and the header bar's Checks press the same handler", () => {
    const code = body();

    expect(code).toContain("onOpen={pressTab}");
    expect(code).toContain('onOpenChecks={() => pressTab("checks")}');
  });

  it("drops the check's sentence when the menu entry toggles the surface", () => {
    const toggle = slice(body(), "onToggleJson={() =>", "onVersions=");

    expect(toggle).toContain("setJsonNote(undefined);");
  });

  it("hands the JSON surface the check's sentence", () => {
    expect(body()).toContain("note={jsonNote}");
  });

  it("names no retired focus state", () => {
    expect(read(SURFACE)).not.toContain("PendingTabFocus");
  });

  /** The body of the first brace pair after `const name =`, cut by brace matching. */
  const handlerBody = (code: string, name: string): string => {
    const at = code.indexOf(`const ${name} =`);
    const open = code.indexOf("{", at);
    let depth = 0;
    for (let i = open; i < code.length; i++) {
      if (code[i] === "{") depth++;
      else if (code[i] === "}" && --depth === 0) return code.slice(open + 1, i);
    }
    return "";
  };

  it("opens the foot's name input and writes nothing to the draft", () => {
    const add = handlerBody(body(), "onAddStep");

    expect(add).toContain("setPendingStep(");
    expect(add).not.toContain("appendStep(");
    expect(add).not.toContain("onSelectStep(");
  });

  it("opens a bar pending step from the canvas bar's press and drop, and writes nothing to the draft", () => {
    for (const name of ["onCanvasBarAddStep", "onCanvasBarDrop"]) {
      const handler = handlerBody(body(), name);

      expect(handler).toContain('setPendingStep({ origin: "bar"');
      expect(handler).not.toContain("appendStep(");
      expect(handler).not.toContain("insertOnPath(");
    }
  });

  it("commits a bar pending step through the bar's own writes", () => {
    const commit = handlerBody(body(), "commitBarStep");

    expect(commit).toContain("namedStepFor(");
    expect(commit).toContain("insertOnPath(");
    expect(commit).toContain("appendStep(");
  });

  it("selects the committed step and asks for focus on its rail row, on Enter only", () => {
    const commit = handlerBody(body(), "onPendingCommit");
    const guard = 'if (by === "enter") {';
    const at = commit.indexOf(guard);
    const open = commit.indexOf("{", at);
    let close = open;
    for (let depth = 0, i = open; i < commit.length; i++) {
      if (commit[i] === "{") depth++;
      else if (commit[i] === "}" && --depth === 0) {
        close = i;
        break;
      }
    }
    const inside = commit.slice(open + 1, close);
    const outside = commit.slice(0, at) + commit.slice(close + 1);

    expect(commit).toContain("namedStepFor(");
    expect(commit.indexOf("appendStep(")).toBeGreaterThan(-1);
    expect(commit.indexOf("appendStep(")).toBeLessThan(at);
    // A blur commit selects nothing on the Steps tab (design D3): both calls sit
    // inside the Enter guard, and neither stands outside it.
    expect(at).toBeGreaterThan(-1);
    expect(inside).toContain("onSelectStep(");
    expect(inside).toContain('setPendingFocus({ tab: "steps", elementId: STEPS_RAIL_CURRENT_ID })');
    expect(outside).not.toContain("onSelectStep(");
    expect(outside).not.toContain("setPendingFocus(");
  });

  it("passes the section request to the page, and the field request to the Fields tab", () => {
    const code = body();

    expect(code).toContain("sectionRequest={sectionRequest}");
    expect(code).toContain("onSectionOpened={clearSectionRequest}");
    expect(code).toContain("fixRequest={fixRequest}");
    expect(code).toContain("onFixLanded={clearFixRequest}");
  });

  it("carries the two header ids on their existing inputs", () => {
    expect(read("src/areas/studio/panels/ProcessHeaderBar.tsx")).toContain("id={PROCESS_HEADER_NAME_ID}");
    expect(read("src/areas/studio/panels/JsonView.tsx")).toContain("id={JSON_SURFACE_INPUT_ID}");
  });
});

describe("the canvas opens the Steps tab, and keeps its own selection behavior", () => {
  const CANVAS = "src/areas/studio/canvas/CanvasView.tsx";

  /** The `onDoubleClick` handler's body after `anchor`, up to its closing `}}`. */
  const doubleClickAfter = (code: string, anchor: string): string => {
    const from = code.indexOf(anchor);
    expect(from).toBeGreaterThan(-1);
    const at = code.indexOf("onDoubleClick={(e) => {", from);
    expect(at).toBeGreaterThan(-1);
    return code.slice(at, code.indexOf("}}", at));
  };

  it("opens the Steps tab from Enter, and Enter on a path passes its id", () => {
    const code = stripComments(read(CANVAS));
    const enterAt = code.indexOf('if (e.key === "Enter")');
    const binding = code.slice(enterAt, code.indexOf("const arrow", enterAt));

    expect(enterAt).toBeGreaterThan(-1);
    expect(binding).toContain("onOpenStepPage?.(focus.stepId)");
    expect(binding).toContain("onOpenStepPage?.(owner.id, focus.pathId)");
    // Two from Enter, and one from each of the five double-click routes: the
    // node, its docking point, the edge group, the sentence and the midpoint
    // handle. An eighth would mean a single press reached it too.
    expect(code.match(/onOpenStepPage\?\.\(/g)).toHaveLength(7);
  });

  it("opens the step from a double-click on its node", () => {
    const handler = doubleClickAfter(stripComments(read(CANVAS)), "const renderNode");

    expect(handler).toContain("onSelectStep(step.id as string)");
    expect(handler).toContain("onOpenStepPage?.(step.id as string)");
  });

  it("opens the source step's Ways out from a double-click on the edge group", () => {
    const handler = doubleClickAfter(stripComments(read(CANVAS)), 'tabIndex={focus.kind === "path"');

    expect(handler).toContain("onSelectStep(step.id, path.id)");
    expect(handler).toContain("onOpenStepPage?.(step.id as string, path.id)");
  });

  it("opens the source step's Ways out from a double-click on the sentence", () => {
    const code = stripComments(read(CANVAS));
    const handler = doubleClickAfter(code, "function EdgeLabel");
    const at = code.indexOf("<EdgeLabel");
    const opener = code.slice(code.indexOf("onOpen={", at), code.indexOf("/>", at));

    expect(handler).toContain("onOpen()");
    expect(opener).toContain("onSelectStep(label.stepId, label.pathId)");
    expect(opener).toContain("onOpenStepPage?.(label.stepId, label.pathId)");
  });

  it("opens the way out from a double-click on its midpoint handle, and adds no waypoint", () => {
    const code = stripComments(read(CANVAS));
    const at = code.indexOf("const onMidpointDoubleClick");
    const handler = code.slice(at, code.indexOf("};", at));
    const handles = code.slice(code.indexOf("{waypointHandles.map("));
    const wiring = handles.slice(handles.indexOf("onDoubleClick="), handles.indexOf("/>"));

    expect(at).toBeGreaterThan(-1);
    expect(handler).toContain("e.stopPropagation()");
    expect(handler).toContain("onSelectStep(stepId, pathId)");
    expect(handler).toContain("onOpenStepPage?.(stepId, pathId)");
    expect(handler).not.toContain("onWaypointsChange");
    // The midpoint handle opens; an existing waypoint's handle still deletes.
    expect(wiring).toContain("h.index === undefined ? onMidpointDoubleClick(e, h.stepId, h.pathId)");
    expect(wiring).toContain("onWaypointDoubleClick(e, h.pathId, h.index)");
  });

  it("moves the roving stop from a press on the sentence, as from a press on the line", () => {
    const code = stripComments(read(CANVAS));
    const label = code.slice(code.indexOf("function EdgeLabel"), code.indexOf("export function CanvasView"));
    const at = code.indexOf("<EdgeLabel");
    const press = code.slice(code.indexOf("onPress={", at), code.indexOf("onSelect=", at));

    expect(label).toContain("onPointerDown={onPress}");
    // The mouse press's default would move focus to the canvas svg after it.
    expect(label).toContain("onMouseDown={(e) => e.preventDefault()}");
    expect(press).toContain('if (label.pathId !== undefined) moveFocus({ kind: "path", pathId: label.pathId, from: "source" })');
  });

  it("opens the step from a double-click on its docking points, which draw outside the node", () => {
    const code = stripComments(read(CANVAS));
    const points = code.slice(code.indexOf("{dockingSets.map("));
    const from = points.indexOf("onDoubleClick={(e) => {");
    const handler = points.slice(from, points.indexOf("}}", from));

    expect(from).toBeGreaterThan(-1);
    expect(handler).toContain("onSelectStep(set.stepId)");
    expect(handler).toContain("onOpenStepPage?.(set.stepId)");
    // The points draw above every sentence and every waypoint handle, and the
    // disclosures stay last. No obstacle stands for them on a resting canvas.
    expect(code).not.toContain("handleObstacle");
    expect(code.indexOf("{dockingSets.map(")).toBeGreaterThan(code.indexOf("{edgeLabels.map("));
    expect(code.indexOf("{dockingSets.map(")).toBeGreaterThan(code.indexOf("{waypointHandles.map("));
    expect(code.indexOf("{disclosures.map(")).toBeGreaterThan(code.indexOf("{dockingSets.map("));
  });

  it("keeps focus on the node from a press on a docking point, and moves the roving stop there", () => {
    const code = stripComments(read(CANVAS));
    const down = code.slice(code.indexOf("const onHandlePointerDown"), code.indexOf("const onHandlePointerMove"));
    const points = code.slice(code.indexOf("{dockingSets.map("), code.indexOf("{disclosures.map("));

    expect(down).toContain('moveFocus({ kind: "step", stepId })');
    // Pointer capture and the drag stay as they were, and the drag keeps the pressed point.
    expect(down).toContain("capturePointer(e)");
    expect(down).toContain("setConnectDrag({ sourceStepId: stepId, pressed, refused, start: p, current: p })");
    // Without this the press's default focused the canvas svg, which drew
    // its outline around the whole graph.
    expect(points).toContain("onMouseDown={(e) => e.preventDefault()}");
  });

  it("resolves a press to the nearest point of the pressed step", () => {
    const code = stripComments(read(CANVAS));
    const points = code.slice(code.indexOf("{dockingSets.map("), code.indexOf("{disclosures.map("));

    expect(points).toContain("pressedDockingPoint({ x: set.x, y: set.y }, toSvgPoint(e))");
    expect(points).toContain("onHandlePointerDown(e, set.stepId, { side: pressed.side, at: pressed.at })");
  });

  it("writes nothing from a click on a docking point, only from a drag past the threshold", () => {
    const code = stripComments(read(CANVAS));
    const down = code.slice(code.indexOf("const onHandlePointerDown"), code.indexOf("const onHandlePointerMove"));
    const up = code.slice(code.indexOf("const onHandlePointerUp"), code.indexOf("setConnectDrag(null);\n  };"));
    const guard = "if (!exceedsClickThreshold(dragDelta(connectDrag.start, point))) {";

    expect(down).toContain("setConnectDrag({ sourceStepId: stepId, pressed, refused, start: p, current: p })");
    expect(up).toContain(guard);
    // The guard returns before any write: a way out, a pending step or a
    // toast. A drop on a step adds through `addWayOut`, the one writer the menu
    // shares; a drop on empty canvas opens a pending step first.
    const afterGuard = up.indexOf("return;", up.indexOf(guard));
    for (const write of ["resolveConnectDrop(", "addWayOut(", "onPendingStep?.(", "showRejection("]) {
      expect(up.indexOf(write)).toBeGreaterThan(afterGuard);
    }
  });

  it("treats a press under the click threshold as a press on the node", () => {
    const code = stripComments(read(CANVAS));
    const up = code.slice(code.indexOf("const onHandlePointerUp"), code.indexOf("setConnectDrag(null);\n  };"));
    const from = up.indexOf("if (!exceedsClickThreshold");
    const guard = up.slice(from, up.indexOf("return;", from));

    expect(guard).toContain("onSelectSteps(toggleSelection(selectedStepIds, sourceStepId))");
    expect(guard).toContain("onSelectStep(sourceStepId)");
  });

  it("keeps the pointed-at step out of the route memos' dependency lists", () => {
    const code = stripComments(read(CANVAS));
    expect(code).toContain("const [pointedStepId, setPointedStepId] = useState");
    for (const memo of ["const drawnPaths = useMemo(", "const sentenceBoxes = useMemo(", "const heldPoints = useMemo("]) {
      const at = code.indexOf(memo);
      expect(at).toBeGreaterThan(-1);
      const deps = code.slice(code.indexOf("\n  }, [", at), code.indexOf("]);", code.indexOf("\n  }, [", at)));
      expect(deps).not.toContain("pointedStepId");
      expect(deps).not.toContain("connectDrag");
    }
  });

  it("hands the canvas memoized waypoints and groups, so a selection click places nothing again", () => {
    const code = stripComments(read(SURFACE));

    expect(code).toMatch(/const waypoints = useMemo\(\(\) => \{[\s\S]*?\}, \[storedWaypoints\]\);/);
    expect(code).toMatch(/const groups = useMemo\(\(\) => \{[\s\S]*?\}, \[storedGroups, steps\]\);/);
    expect(code).toContain("waypoints={waypoints}");
    expect(code).toContain("groups={groups}");
  });

  it("places no sentence while the Map tab is hidden, and places them when it shows", () => {
    const code = stripComments(read(CANVAS));
    const at = code.indexOf("const sentenceBoxes = useMemo(");
    const memo = code.slice(at, code.indexOf("const [nodeDrag", at));

    expect(at).toBeGreaterThan(-1);
    expect(memo).toContain("if (!visible) return new Map<string, SentenceBox>();");
    expect(memo).toMatch(/\}, \[visible, /);
  });

  it("leaves a pointer press on the canvas, so a set can still be built", () => {
    const code = stripComments(read(CANVAS));
    const up = code.indexOf("const onNodePointerUp");
    const handler = code.slice(up, code.indexOf("const ", up + 10));

    expect(up).toBeGreaterThan(-1);
    expect(handler).not.toContain("onOpenStepPage");
  });

  it("has no inline rename left on a node's double-click", () => {
    const code = stripComments(read(CANVAS));

    expect(doubleClickAfter(code, "const renderNode")).not.toContain("startRename");
    expect(code).not.toContain("renaming");
    expect(code).not.toContain("inlineRename");
  });

  it("wires the surface's own opener to the Steps tab, bumping waysOutRequest for a way out", () => {
    const code = stripComments(read(SURFACE));
    const at = code.indexOf("onOpenStepPage={");
    const opener = code.slice(at, code.indexOf("}}", at));

    expect(opener).toContain("setWaysOutRequest(");
    expect(opener).toContain('goToTab("steps")');
    expect(code).toContain("waysOutRequest={waysOutRequest}");
  });
});

describe("the Map tab's pending step", () => {
  const PENDING_NODE = "src/areas/studio/canvas/usePendingNode.ts";

  /** The body of the first brace pair at or after `from`, cut by brace matching. */
  const blockAt = (code: string, from: number): string => {
    if (from < 0) return "";
    const open = code.indexOf("{", from);
    let depth = 0;
    for (let i = open; i < code.length; i++) {
      if (code[i] === "{") depth++;
      else if (code[i] === "}" && --depth === 0) return code.slice(open + 1, i);
    }
    return "";
  };
  const bodyOf = (code: string, name: string): string => blockAt(code, code.indexOf(`const ${name} =`));

  it("reads a connect or menu source again by id and writes nothing when it is gone", () => {
    const commit = bodyOf(stripComments(read(PENDING_NODE)), "commit");
    const reread = commit.indexOf("steps.findIndex((s) => s.id === pending.sourceStepId)");
    const gone = blockAt(commit, commit.indexOf("if (sourceIndex < 0) {"));

    expect(reread).toBeGreaterThan(-1);
    expect(commit.indexOf("if (sourceIndex < 0) {")).toBeGreaterThan(reread);
    expect(gone).toContain("return;");
    expect(gone).not.toContain("addWayOut(");
    expect(commit.indexOf("addWayOut(")).toBeGreaterThan(commit.indexOf("if (sourceIndex < 0) {"));
  });

  it("selects a connect or menu step after Enter and after a blur alike", () => {
    const commit = bodyOf(stripComments(read(PENDING_NODE)), "commit");
    const write = commit.indexOf("addWayOut(");
    const select = commit.indexOf("onSelectStep(added.targetId)");
    const enterOnly = commit.lastIndexOf('if (by !== "enter") return;');

    // After the bar branch's own return, so both the connect and the menu
    // origin reach it; before the Enter guard, so a blur reaches it too.
    expect(commit.indexOf('if (pending.origin === "bar")')).toBeLessThan(write);
    expect(select).toBeGreaterThan(write);
    expect(enterOnly).toBeGreaterThan(select);
  });

  it("hands focus on when an Enter commit writes nothing", () => {
    const commit = bodyOf(stripComments(read(PENDING_NODE)), "commit");
    const gone = blockAt(commit, commit.indexOf("if (sourceIndex < 0) {"));
    const refused = blockAt(commit, commit.indexOf("if (!added) {"));

    expect(commit).toContain("else escape();");
    expect(gone).toContain('if (by === "enter") focusCanvas();');
    expect(refused).toContain('if (by === "enter") escape();');
  });

  // D2: the canvas pans before the input takes focus. The render that opens a
  // pending step reads the live scale, so the first layout effect reveals and
  // focuses at once instead of waiting a render behind the mount focus.
  it("reads the canvas scale in the render that opens a pending step, before the reveal effect", () => {
    const code = stripComments(read(PENDING_NODE));
    const opening = blockAt(code, code.indexOf("if (pending !== openedFor) {"));
    const reveal = code.indexOf("standsRef.current = pending !== undefined;");

    expect(opening).toContain("setOpenedFor(pending);");
    expect(opening).toContain("if (pending) setZoom(panzoomRef.current?.getScale() ?? 1);");
    expect(reveal).toBeGreaterThan(code.indexOf("if (pending !== openedFor) {"));
  });

  it("drops the pending step when the open tab changes", () => {
    const code = stripComments(read(SURFACE));

    expect(code).toMatch(/useEffect\(\(\) => \{\s*setPendingStep\(undefined\);\s*\}, \[openTab, formStepId\]\);/);
  });

  it("keeps a split path's drop-target mark while its pending step stands", () => {
    const code = stripComments(read(SURFACE));
    const at = code.indexOf("insertTargetPathId={", code.indexOf("<CanvasView"));
    const prop = code.slice(at, code.indexOf("\n", at));

    expect(prop).toContain("pendingStep.split.pathId");
  });
});

describe("every new component's styles compile", () => {
  // `DraftNavControls.tsx` left this list when `studio-draft-actions-to-
  // header-bar` narrowed it to a pass-through around `ChecksRail`.
  // `checks-status-consolidation` then deleted the file outright: removing
  // the area nav's Checks control emptied its whole body.
  const NEW_FILES = [
    "src/areas/studio/panels/ProcessTabRow.tsx",
    "src/areas/studio/panels/EntityTabs.tsx",
    "src/areas/studio/panels/StepsRail.tsx",
    "src/areas/studio/panels/StepPage.tsx",
    "src/shell/SubRow.tsx",
    "src/areas/studio/panels/FieldsTabViews.tsx",
    "src/areas/studio/panels/SettingsTab.tsx",
    "src/areas/studio/panels/ProcessSettingsPanel.tsx",
  ];

  for (const file of NEW_FILES) {
    it(`${file} declares a typed style object and no inline one`, () => {
      const code = stripComments(read(file));

      expect(code).toContain("stylex.create(");
      // An inline object literal in a `style` prop is the runtime injection
      // `web-styling` refuses. `style={someProps.style}` is StyleX's own
      // variable map and stays.
      expect(code).not.toContain("style={{");
    });
  }
});
