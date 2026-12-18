import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { pendingInputAction } from "../../draft/pendingStep.js";

interface Options {
  /** Commits the typed name. */
  onCommit: (name: string, by: "enter" | "blur") => unknown;
  /** Drops the pending step. */
  onClear: () => void;
  /** Runs after Esc, or Enter on a blank input: returns focus to where the gesture began. */
  onEscape?: () => void;
}

/** The state and handlers of a pending step's name input, for the steps rail's
 * foot and the canvas's pending node alike. The host keeps its markup and
 * spreads `inputProps` on its `<input>`. The input takes focus on mount, with
 * `preventScroll`: each host reveals it its own way. The canvas pans first,
 * and the steps rail scrolls the label, input and hint into view together.
 * `settled` keeps one gesture from settling twice. */
export function usePendingInput({ onCommit, onClear, onEscape }: Options) {
  const [text, setText] = useState("");
  const settled = useRef(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const run = (event: Parameters<typeof pendingInputAction>[0]): boolean => {
    const action = pendingInputAction(event, text, settled.current);
    if (action.do === "none") return false;
    settled.current = true;
    if (action.do === "commit") onCommit(action.name, action.by);
    else {
      onClear();
      if (action.escape) onEscape?.();
    }
    return true;
  };
  return {
    ref,
    inputProps: {
      value: text,
      onChange: (e: { target: { value: string } }) => setText(e.target.value),
      onKeyDown: (e: KeyboardEvent) => {
        // An input method's own Enter picks a candidate. It reads
        // `isComposing`, or keyCode 229 in Safari, whose keydown follows
        // `compositionend`.
        const composing = e.nativeEvent.isComposing || e.keyCode === 229;
        if (run({ type: "key", key: e.key, composing })) {
          e.preventDefault();
          if (e.key === "Escape") e.stopPropagation();
        }
      },
      onBlur: () => {
        run({ type: "blur", windowFocused: document.hasFocus() });
      },
    },
  };
}
