import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const LiveAnnouncerContext = createContext({
  announce: () => {},
  registerDialogSink: () => () => {},
});

export function LiveAnnouncerRegions({ polite = "", assertive = "" }) {
  return (
    <>
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-live-region="polite"
      >
        {polite}
      </div>
      <div
        className="sr-only"
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        data-live-region="assertive"
      >
        {assertive}
      </div>
    </>
  );
}

export function LiveAnnouncerProvider({ children }) {
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");
  const dialogSinkRef = useRef(null);
  const timersRef = useRef(new Map());
  const rafsRef = useRef({ polite: 0, assertive: 0 });
  const lastTextRef = useRef({ polite: "", assertive: "" });

  const registerDialogSink = useCallback((sink) => {
    dialogSinkRef.current = sink;
    return () => {
      if (dialogSinkRef.current === sink) {
        dialogSinkRef.current = null;
      }
    };
  }, []);

  const commit = useCallback((message, politeness) => {
    const text = String(message || "").trim();
    if (!text) return;
    const sink = dialogSinkRef.current;
    const setter =
      politeness === "assertive"
        ? sink?.setAssertive || setAssertive
        : sink?.setPolite || setPolite;
    const channel = politeness === "assertive" ? "assertive" : "polite";

    if (rafsRef.current[channel]) {
      cancelAnimationFrame(rafsRef.current[channel]);
      rafsRef.current[channel] = 0;
    }

    if (lastTextRef.current[channel] === text) {
      setter("");
      rafsRef.current[channel] = requestAnimationFrame(() => {
        rafsRef.current[channel] = requestAnimationFrame(() => {
          setter(text);
          rafsRef.current[channel] = 0;
        });
      });
    } else {
      lastTextRef.current[channel] = text;
      setter(text);
    }
  }, []);

  const announce = useCallback(
    (message, options = {}) => {
      const {
        politeness = "polite",
        debounceMs = 0,
        key = politeness,
      } = options;
      const existing = timersRef.current.get(key);
      if (existing) {
        clearTimeout(existing);
        timersRef.current.delete(key);
      }
      const text = String(message || "").trim();
      if (!text) return;
      if (debounceMs > 0) {
        const timer = setTimeout(() => {
          timersRef.current.delete(key);
          commit(text, politeness);
        }, debounceMs);
        timersRef.current.set(key, timer);
      } else {
        commit(text, politeness);
      }
    },
    [commit],
  );

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current.values()) clearTimeout(timer);
      timersRef.current.clear();
      if (rafsRef.current.polite) cancelAnimationFrame(rafsRef.current.polite);
      if (rafsRef.current.assertive)
        cancelAnimationFrame(rafsRef.current.assertive);
    };
  }, []);

  const value = useMemo(
    () => ({ announce, registerDialogSink }),
    [announce, registerDialogSink],
  );

  return (
    <LiveAnnouncerContext.Provider value={value}>
      {children}
      <LiveAnnouncerRegions polite={polite} assertive={assertive} />
    </LiveAnnouncerContext.Provider>
  );
}

export function useAnnounce() {
  return useContext(LiveAnnouncerContext).announce;
}

export function useDialogLiveRegions() {
  const { registerDialogSink } = useContext(LiveAnnouncerContext);
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");

  useEffect(() => {
    return registerDialogSink({ setPolite, setAssertive });
  }, [registerDialogSink]);

  return { polite, assertive };
}
