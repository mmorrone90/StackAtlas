import React, { useState, useEffect, useRef, useId, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  Network,
  Boxes,
  ReceiptText,
  Plug,
  Plus,
  Minus,
  Maximize,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  ArrowUpRight,
  Mail,
  FolderOpen,
  Cloud,
  Wallet,
  ShieldCheck,
  X,
  Check,
  FileText,
  Layers,
  Trash2,
  PenLine,
  Leaf,
  Orbit,
  BookOpen,
  Coffee,
  Flower2,
  ShoppingBag,
  Globe,
  Triangle,
  Send,
  Database,
  Inspect,
  ScanLine,
  Settings2,
  Link2,
  Info,
  LoaderCircle,
  PanelLeft,
  RefreshCcw,
  CircleHelp,
  Search,
  Rocket,
  Cpu,
  Smartphone,
  Sparkles,
  Upload,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import {
  empty,
  services,
  serviceAccounts,
  projectAccounts,
  setServiceAccount,
  total,
  merge,
  unique,
  suggest,
  sample,
  renewalGroups,
  isRepeatReceipt,
  duplicateProjectCandidates,
  mergeProjects,
  stripFingerprints,
} from "./model.mjs";
import { Logo } from "./logos.jsx";
import {
  LiveAnnouncerProvider,
  LiveAnnouncerRegions,
  useAnnounce,
  useDialogLiveRegions,
} from "./live-announcer.jsx";
import {
  FormField,
  FieldGroup,
  emptyValidation,
  focusFirstInvalid,
} from "./form-fields.jsx";
const api = window.atlas;
const pages = {
  Map: Network,
  Projects: Boxes,
  Bills: ReceiptText,
  Connections: Plug,
};
const colors = ["#08604c", "#7962ae", "#c46b42", "#386a9d", "#ae5271"];
const iconColors = [
  { hex: "#08604c", label: "Pine green" },
  { hex: "#7962ae", label: "Lavender purple" },
  { hex: "#c46b42", label: "Terracotta" },
  { hex: "#386a9d", label: "Steel blue" },
  { hex: "#ae5271", label: "Berry rose" },
  { hex: "#2563eb", label: "Royal blue" },
  { hex: "#b45309", label: "Amber" },
  { hex: "#374151", label: "Charcoal" },
];
const iconPresets = {
  flower: Flower2,
  book: BookOpen,
  bag: ShoppingBag,
  coffee: Coffee,
  orbit: Orbit,
  rocket: Rocket,
  globe: Globe,
  cpu: Cpu,
  phone: Smartphone,
  sparkles: Sparkles,
};
const SAFE_ICON_RE =
  /^data:image\/(?:png|jpeg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/;
function ProjectIcon({ i = 0, p, big }) {
  if (p?.icon && SAFE_ICON_RE.test(p.icon)) {
    return (
      <span className={"projectIcon custom " + (big ? "big" : "")}>
        <img src={p.icon} alt="" />
      </span>
    );
  }
  const idx = Math.max(0, Number(i) || 0);
  const Icon =
    (p?.iconPreset && iconPresets[p.iconPreset]) ||
    [Flower2, BookOpen, ShoppingBag, Coffee, Orbit][idx % 5] ||
    Layers;
  return (
    <span
      className={"projectIcon " + (big ? "big" : "")}
      style={{ background: p?.iconColor || colors[idx % 5] }}
    >
      <Icon size={big ? 34 : 20} />
    </span>
  );
}
function useFocusFallback() {
  return useCallback((getTarget) => {
    requestAnimationFrame(() => {
      const target = typeof getTarget === "function" ? getTarget() : getTarget;
      if (target && target.isConnected && typeof target.focus === "function") {
        target.focus();
      }
    });
  }, []);
}
function ToggleChipGroup({ label, className = "chips", items = [], children }) {
  return (
    <div className={className} role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          className={item.className || (item.pressed ? "active" : "white")}
          aria-pressed={Boolean(item.pressed)}
          aria-label={item.ariaLabel}
          onClick={item.onClick}
        >
          {item.content}
        </button>
      ))}
      {children}
    </div>
  );
}
function ColorSwatchPicker({
  label = "Project icon colors",
  colors: palette = iconColors,
  selectedHex,
  disabled = false,
  onSelect,
}) {
  return (
    <div className="colorSwatches" role="group" aria-label={label}>
      {palette.map(({ hex, label: colorLabel }) => {
        const picked = !disabled && selectedHex === hex;
        return (
          <button
            type="button"
            key={hex}
            aria-label={colorLabel}
            aria-pressed={picked}
            className={"swatch" + (picked ? " picked" : "")}
            style={{ background: hex }}
            onClick={() => onSelect(hex)}
          />
        );
      })}
    </div>
  );
}
function RemovableChip({ label, onRemove }) {
  return (
    <button
      type="button"
      className="white"
      aria-label={"Remove " + label}
      onClick={onRemove}
    >
      {label}
      <X aria-hidden="true" />
    </button>
  );
}
function ConnectionRowActions({ target, actions }) {
  return (
    <>
      {actions.map((act) => (
        <button
          key={act.key}
          type="button"
          disabled={act.disabled}
          aria-label={act.ariaLabel || `${act.label} ${target}`}
          onClick={act.onClick}
        >
          {act.label}
        </button>
      ))}
    </>
  );
}
function Dialog({ title, close, children }) {
  const dialog = useRef();
  const titleId = useId();
  const { polite, assertive } = useDialogLiveRegions();
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <section>
        <header>
          <h2 id={titleId}>{title}</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X aria-hidden="true" />
          </button>
        </header>
        {children}
      </section>
      <LiveAnnouncerRegions polite={polite} assertive={assertive} />
    </dialog>
  );
}
function MapView({
  p,
  d,
  i,
  inspect,
  edit,
  add,
  money,
  pendingCount = 0,
  openBills,
  headingRef,
}) {
  const [zoom, setZoom] = useState(1),
    [page, setPage] = useState(0);
  const list = services(p, d),
    pAccts = projectAccounts(p, d),
    hasApprovedCost = d.bills.some(
      (b) =>
        b.approved &&
        b.period !== "once" &&
        b.currency === d.currency &&
        b.projectIds.includes(p.id),
    ),
    start = page * 6,
    nodes = list.slice(start, start + 6);
  const points = nodes.map((name, k) => {
    const left = k < Math.ceil(nodes.length / 2),
      count = left ? Math.ceil(nodes.length / 2) : Math.floor(nodes.length / 2);
    const j = left ? k : k - Math.ceil(nodes.length / 2);
    return {
      name,
      x: left ? 16 : 84,
      y: 50 + (j - (count - 1) / 2) * (count === 2 ? 38 : 31),
      left,
      shared:
        d.projects.filter((q) => services(q, d).includes(name)).length > 1,
    };
  });
  return (
    <div className="canvas">
      <div className="mapHead">
        <h1 className="mapTitle" ref={headingRef} tabIndex={-1}>
          <Network aria-hidden="true" /> Project map
        </h1>
        <div className="mapActions">
          {pendingCount > 0 && !hasApprovedCost && openBills && (
            <button type="button" className="white" onClick={openBills}>
              <ReceiptText />
              Review {pendingCount} bills
            </button>
          )}
          <button className="white" onClick={edit}>
            <PenLine />
            Edit project
          </button>
        </div>
      </div>
      <div className="viewport">
        <div className="graph" style={{ transform: "scale(" + zoom + ")" }}>
          <svg
            className="edges"
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {Array.from({ length: 10 }, (_, idx) => (
              <ellipse
                key={idx}
                cx="500"
                cy="300"
                rx={130 + idx * 11}
                ry={105 + idx * 11}
                stroke="#d8e8de"
                opacity={1 - idx * 0.095}
                fill="none"
              />
            ))}
            {points.map(({ name, x, y, left, shared }) => (
              <path
                key={name}
                d={
                  "M500 300 C" +
                  (left ? "327" : "673") +
                  " 300 " +
                  (left ? "402" : "598") +
                  " " +
                  y * 6 +
                  " " +
                  x * 10 +
                  " " +
                  y * 6
                }
                stroke={shared ? "var(--edge-shared)" : "var(--edge-connected)"}
                strokeWidth="1.7"
                strokeDasharray={shared ? "6 5" : ""}
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <button className="center" onClick={() => inspect()}>
            <ProjectIcon i={i} p={p} big />
            <strong>{p.name}</strong>
            <span>{list.length} services</span>
            <span className="centerAccount" title={pAccts.join(", ")}>
              {pAccts.length
                ? pAccts[0] +
                  (pAccts.length > 1 ? " +" + (pAccts.length - 1) : "")
                : "No account assigned"}
            </span>
            <div>
              {hasApprovedCost ? (
                <>
                  {money(total(d, p))} <small>/ month</small>
                </>
              ) : pendingCount > 0 ? (
                "Review bills to add cost"
              ) : (
                "No bills linked"
              )}
            </div>
          </button>
          {points.map(({ name, x, y, left, shared }) => {
            const known = d.bills.some(
              (b) =>
                b.approved &&
                b.currency === d.currency &&
                b.period !== "once" &&
                b.provider === name &&
                b.projectIds.includes(p.id),
            );
            const hasPendingBill =
              !known &&
              d.bills.some(
                (b) => !b.approved && !nonbill(b) && b.provider === name,
              );
            const sa = serviceAccounts(p, name, d);
            return (
              <button
                key={name}
                style={{ left: x + "%", top: y + "%" }}
                className={
                  "node " +
                  (left ? "left" : "right") +
                  (shared ? " shared" : "")
                }
                onClick={() => inspect(name)}
              >
                <Logo name={name} />
                <span>
                  <strong>{name}</strong>
                  {known ? (
                    <small>{money(total(d, p, name)) + " / mo"}</small>
                  ) : hasPendingBill ? (
                    <small className="nodePending">Bill waiting review</small>
                  ) : (
                    <small>No bill yet</small>
                  )}
                  <small
                    className={
                      "nodeAccount" +
                      (sa.accounts.length ? " known" : sa.hint ? " hint" : "")
                    }
                    title={
                      sa.accounts.join(", ") || sa.hint || "Account not set"
                    }
                  >
                    {sa.accounts.length
                      ? sa.accounts[0] +
                        (sa.accounts.length > 1
                          ? " +" + (sa.accounts.length - 1)
                          : "")
                      : sa.hint
                        ? sa.hint + " (suggested)"
                        : "Account not set"}
                  </small>
                </span>
                {shared && (
                  <>
                    <Link2 size={14} aria-hidden="true" />
                    <span className="sr-only">, Shared service</span>
                  </>
                )}
              </button>
            );
          })}
          {!nodes.length && (
            <button className="emptyNode white" onClick={edit}>
              <Plus />
              Link a service
            </button>
          )}
        </div>
      </div>
      <div className="mapFoot">
        <div className="legend">
          <i />
          Connected
          <i className="dash" />
          Shared service
        </div>
        {list.length > 6 && (
          <button
            className="white"
            onClick={() => setPage(start + 6 >= list.length ? 0 : page + 1)}
          >
            Group {page + 1} of {Math.ceil(list.length / 6)} <ArrowRight />
          </button>
        )}
        <button className="white" onClick={add}>
          <Plus />
          Add bill
        </button>
        <div className="zoom">
          <button
            aria-label="Zoom out"
            onClick={() => setZoom(Math.max(0.65, zoom - 0.1))}
          >
            <Minus />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Reset zoom"
            aria-label={Math.round(zoom * 100) + "%, reset zoom to 100%"}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            aria-label="Zoom in"
            onClick={() => setZoom(Math.min(1.1, zoom + 0.1))}
          >
            <Plus />
          </button>
        </div>
      </div>
    </div>
  );
}
const currencies = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "INR",
  "BRL",
  "JPY",
  "CHF",
  "NZD",
  "SEK",
];
const types = {
  signup: "Signup",
  trial: "Free trial",
  subscription: "Paid subscription",
  purchase: "One time purchase",
  notice: "Notice",
};
const activity = (b) =>
  b.kind || (b.period === "once" ? "purchase" : "subscription");
const nonbill = (b) => ["signup", "trial", "notice"].includes(activity(b));
function App({ cfg }) {
  const announce = useAnnounce();
  const scheduleFocus = useFocusFallback();
  const [address, enter] = useState(""),
    [found, detect] = useState(null),
    [lookupError, setLookupError] = useState(""),
    [category, choose] = useState("");
  const lookup = useRef(0);
  const lookupInputRef = useRef(null);
  async function findProvider(e) {
    e.preventDefault();
    const trimmed = address.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      const msg = "Enter a valid email address.";
      setLookupError(msg);
      detect({ invalid: true });
      announce(msg, { politeness: "assertive", key: "provider-lookup" });
      scheduleFocus(() => lookupInputRef.current);
      return;
    }
    setLookupError("");
    const n = ++lookup.current;
    detect({ checking: true });
    announce("Checking email provider…", {
      politeness: "polite",
      key: "provider-lookup",
    });
    const result = await api.detect(trimmed);
    if (n === lookup.current) {
      detect(result);
      if (result?.provider) {
        const label =
          result.provider === "Zoho Europe"
            ? "Zoho Mail Europe"
            : result.provider;
        announce("Detected email provider: " + label + ".", {
          politeness: "polite",
          key: "provider-lookup",
        });
      } else if (result?.invalid) {
        const msg = "Enter a valid email address.";
        setLookupError(msg);
        announce(msg, { politeness: "assertive", key: "provider-lookup" });
        scheduleFocus(() => lookupInputRef.current);
      } else {
        announce(
          "Provider unclear. Choose a provider or import messages.",
          { politeness: "polite", key: "provider-lookup" },
        );
      }
    }
  }

  const [real, setReal] = useState(cfg.data || empty()),
    [demo, setDemo] = useState(!cfg.data),
    [example, setExample] = useState(sample),
    [page, go] = useState("Map"),
    [sel, select] = useState(""),
    [modal, show] = useState(""),
    [form, set] = useState({}),
    [busy, wait] = useState(false),
    [msg, tell] = useState(""),
    [validation, setValidation] = useState(emptyValidation);
  const err = validation.formError;
  const fieldErrors = validation.fieldErrors;
  const triggerRef = useRef(null);
  const pendingFocusRef = useRef(null);
  const prevModalRef = useRef("");
  const mainRef = useRef(null);
  const viewHeadingRef = useRef(null);
  const sideSearchRef = useRef(null);
  const projectsSearchRef = useRef(null);
  const serviceAcctRef = useRef(null);
  const linkServiceRef = useRef(null);
  const customServiceRef = useRef(null);
  const serviceChipsRef = useRef(null);
  const modalFormRef = useRef(null);
  const uploadHintId = useId();
  const [inbox, setInbox] = useState(cfg.inbox);
  const [servicesState, setServicesState] = useState(
    cfg.services || { secure: false, accounts: [] },
  );
  const [gh, setGh] = useState({ status: "idle" });
  const [ghNeedsInstall, setGhNeedsInstall] = useState(false);
  const [cloudBusy, setCloudBusy] = useState("");
  const realRef = useRef(real);
  realRef.current = real;
  useEffect(() => {
    const stop = api.onAccounts(setInbox);
    const stopServices = api.onServices(setServicesState);
    const stopProjects = api.onProjects(({ result, source, email }) => {
      setReal((current) => merge(current, result, source, email));
    });
    const off = api.onIncoming((list) =>
      setReal((current) => {
        const ignored = new Set(current.ignored);
        const bills = [...current.bills];
        const fresh = [];
        for (const item of list) {
          if (ignored.has(item.id)) continue;
          const idx = bills.findIndex((b) => b.id === item.id);
          if (idx < 0) fresh.push(item);
          else if (!bills[idx].approved) bills[idx] = { ...bills[idx], ...item };
        }
        return {
          ...current,
          bills: [...fresh, ...bills],
        };
      }),
    );
    const offGh = api.onGitHub((event) => {
      if (event.status === "done" && event.result) {
        const next = merge(
          realRef.current,
          event.result,
          "GitHub",
          event.result.email || "",
        );
        setReal(next);
        setDemo(false);
        api.save(next);
        setGhNeedsInstall(Boolean(event.result.needsInstall));
        select(event.result.projects?.[0]?.id || "");
        go("Map");
        notice(
          event.result.needsInstall
            ? "Imported " +
                event.result.projects.length +
                " public repos from GitHub. Install StackAtlas Desktop on GitHub (read-only) to include private repos."
            : "Imported " +
                event.result.projects.length +
                " projects from GitHub." +
                (event.result.skipped ? " Some items were skipped." : ""),
        );
        setGh({ status: "idle" });
        return;
      }
      if (event.status === "error") {
        notice(event.error || "Could not import from GitHub.");
        setGh({ status: "idle" });
        return;
      }
      setGh(event);
    });
    return () => {
      stop();
      stopServices();
      stopProjects();
      off();
      offGh();
    };
  }, []);
  const [filter, filterBy] = useState("");
  const [grouped, setGrouped] = useState(false);
  const [customService, setCustomService] = useState("");
  const [serviceAcctInput, setServiceAcctInput] = useState("");
  const [projectQuery, setProjectQuery] = useState("");
  const iconFileRef = useRef(null);
  useEffect(() => {
    setProjectQuery("");
  }, [demo]);
  useEffect(() => {
    filterBy("");
    choose("");
    setGrouped(false);
  }, [page, demo]);
  const d = demo ? example : real,
    ps = d.projects,
    p = ps.find((x) => x.id === sel) || ps[0],
    i = ps.indexOf(p),
    pending = d.bills.filter((b) => !b.approved),
    monthly = total(d);
  const matchesProject = (q, query) => {
    const needle = String(query || "").trim().toLowerCase();
    if (!needle) return true;
    const haystack = [
      q.name,
      q.email,
      ...services(q, d),
      ...projectAccounts(q, d),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  };
  const filteredProjects = ps.filter((x) => matchesProject(x, projectQuery));
  const emails = unique(d.bills.map((b) => b.email).filter(Boolean));
  const inScope = d.bills.filter((b) => !filter || b.email === filter);
  const visible = inScope.filter((b) => !category || activity(b) === category);
  const groups = renewalGroups(visible);
  const duplicateGroups = duplicateProjectCandidates(ps);
  const fingerprintCount = d.projects.reduce(
    (sum, proj) => sum + proj.links.filter((l) => Boolean(l.tag)).length,
    0,
  );
  const projectCost = (q) => {
    if (
      d.bills.some(
        (b) =>
          b.approved &&
          b.period !== "once" &&
          b.currency === d.currency &&
          b.projectIds.includes(q.id),
      )
    ) {
      return money(total(d, q));
    }
    const qServices = services(q, d);
    if (
      d.bills.some(
        (b) => !b.approved && !nonbill(b) && qServices.includes(b.provider),
      )
    ) {
      return "Review bill";
    }
    return "No bill yet";
  };
  const money = (n, currency = d.currency) => {
    const value = Number(n) || 0;
    try {
      return value.toLocaleString("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      });
    } catch {
      return currency + " " + value.toFixed(2);
    }
  };
  const error = useCallback(
    (message = "", nextFieldErrors = {}) => {
      setValidation({ formError: message || "", fieldErrors: nextFieldErrors });
      const firstFieldErr = Object.values(nextFieldErrors).find(Boolean);
      const spoken = message || firstFieldErr;
      if (spoken) {
        announce(spoken, { politeness: "assertive", key: "modal-error" });
      }
      if (firstFieldErr) {
        focusFirstInvalid(modalFormRef.current, nextFieldErrors);
      }
    },
    [announce],
  );
  const update = (patch) => {
    set((prev) => ({ ...prev, ...patch }));
    const keys = Object.keys(patch);
    if (keys.some((k) => validation.fieldErrors[k])) {
      setValidation((prev) => {
        const nextErrors = { ...prev.fieldErrors };
        for (const k of keys) delete nextErrors[k];
        return { ...prev, fieldErrors: nextErrors };
      });
    }
  };
  function open(name, obj = {}) {
    if (!modal) {
      triggerRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    }
    setValidation(emptyValidation());
    set(obj);
    show(name);
  }
  function close() {
    if (!busy) {
      show("");
      set({});
    }
  }
  useEffect(() => {
    if (prevModalRef.current && !modal) {
      const pendingFn = pendingFocusRef.current;
      pendingFocusRef.current = null;
      const savedTrigger = triggerRef.current;
      triggerRef.current = null;
      const resolveTarget = () => {
        if (pendingFn) {
          const dest = pendingFn();
          if (dest && dest.isConnected) return dest;
        }
        if (savedTrigger && savedTrigger.isConnected) return savedTrigger;
        return (
          document.querySelector(".center") ||
          viewHeadingRef.current ||
          mainRef.current
        );
      };
      const target = resolveTarget();
      if (target && target.isConnected && typeof target.focus === "function") {
        target.focus();
      } else {
        scheduleFocus(resolveTarget);
      }
    }
    prevModalRef.current = modal;
  }, [modal, scheduleFocus]);
  const focusViewAnchor = useCallback(
    () =>
      document.querySelector(".center") ||
      viewHeadingRef.current ||
      mainRef.current,
    [],
  );
  function goWithFocus(targetPage) {
    go(targetPage);
    if (modal) {
      pendingFocusRef.current = () => viewHeadingRef.current || mainRef.current;
      close();
    } else {
      scheduleFocus(() => viewHeadingRef.current || mainRef.current);
    }
  }
  function notice(s) {
    tell(s);
    if (s) announce(s, { politeness: "polite", key: "notice" });
    clearTimeout(window.note);
    window.note = setTimeout(() => tell(""), 5200);
  }
  const prevQueryRef = useRef("");
  useEffect(() => {
    const trimmed = projectQuery.trim();
    if (trimmed) {
      const text = filteredProjects.length
        ? `Showing ${filteredProjects.length} of ${ps.length} projects.`
        : "No matching projects.";
      announce(text, {
        politeness: "polite",
        debounceMs: 400,
        key: "project-search",
      });
    } else if (prevQueryRef.current) {
      announce(`Showing all ${ps.length} projects.`, {
        politeness: "polite",
        debounceMs: 350,
        key: "project-search",
      });
    }
    prevQueryRef.current = trimmed;
  }, [projectQuery, filteredProjects.length, ps.length, announce]);
  const billsFilterInitRef = useRef(true);
  useEffect(() => {
    if (page !== "Bills") {
      billsFilterInitRef.current = true;
      return;
    }
    if (billsFilterInitRef.current) {
      billsFilterInitRef.current = false;
      return;
    }
    const unapproved = visible.filter((b) => !b.approved).length;
    const text = !visible.length
      ? "No matching activity yet."
      : unapproved > 0
        ? `Review ${unapproved} items. ${visible.length} matching activity items.`
        : `${visible.length} matching activity items.`;
    announce(text, {
      politeness: "polite",
      debounceMs: 350,
      key: "bills-filter",
    });
  }, [page, category, filter, grouped, visible.length, announce]);
  useEffect(() => {
    if (busy && modal) {
      announce("Scanning… Keep StackAtlas open.", {
        politeness: "polite",
        key: "modal-busy",
      });
    }
  }, [busy, modal, announce]);
  useEffect(() => {
    if (inbox.connecting) {
      announce("Finish signing in in your browser.", {
        politeness: "polite",
        key: "inbox-connecting",
      });
    }
  }, [inbox.connecting, announce]);
  useEffect(() => {
    if (gh.status === "pending") {
      announce(
        "GitHub code ready and copied to clipboard. Paste it on GitHub and click Authorize.",
        { politeness: "polite", key: "gh-status" },
      );
    } else if (gh.status === "scanning") {
      announce(
        "Importing repositories and detecting services from GitHub…",
        { politeness: "polite", key: "gh-status" },
      );
    }
  }, [gh.status, announce]);
  useEffect(() => {
    if (cloudBusy) {
      announce(`Finish signing in to ${cloudBusy} in your browser.`, {
        politeness: "polite",
        key: "cloud-busy",
      });
    }
  }, [cloudBusy, announce]);
  const hasDuplicatePlanWarning =
    ["Review activity", "Add bill"].includes(modal) &&
    !nonbill(form) &&
    !form.approved &&
    Boolean(form.email) &&
    d.bills.some(
      (b) =>
        b.approved &&
        b.provider === form.provider &&
        b.email === form.email &&
        b.period !== "once",
    );
  useEffect(() => {
    if (hasDuplicatePlanWarning) {
      announce(
        `A recurring plan for ${form.provider} is already linked to this inbox.`,
        { politeness: "assertive", key: "duplicate-plan" },
      );
    }
  }, [hasDuplicatePlanWarning, form.provider, announce]);
  function save(next, actual = false) {
    if (demo && !actual) {
      setExample(next);
      return;
    }
    setReal(next);
    setDemo(false);
    api.save(next).then((r) => {
      if (r !== true)
        notice("Could not save. Check free space and folder permissions.");
    });
  }
  function start() {
    select("");
    go("Map");
    save(real, true);
    open("Add to workspace");
  }
  function pick(project) {
    select(project.id);
    go("Map");
    if (modal) {
      pendingFocusRef.current = focusViewAnchor;
      close();
    } else {
      scheduleFocus(focusViewAnchor);
    }
  }
  function project(x) {
    setCustomService("");
    open(
      x ? "Edit project" : "New project",
      x || { id: crypto.randomUUID(), name: "", email: "", links: [] },
    );
  }
  function bill(b, provider, projectId) {
    open(
      b ? "Review activity" : "Add bill",
      b
        ? { ...b, kind: activity(b), currency: b.currency || d.currency }
        : {
            kind: "subscription",
            id: crypto.randomUUID(),
            provider: provider || "",
            email: p?.email || "",
            amount: "",
            period: "month",
            currency: d.currency,
            projectIds: projectId ? [projectId] : [],
            date: new Date().toISOString().slice(0, 10),
          },
    );
  }
  function inspect(name) {
    setServiceAcctInput("");
    open(name ? "Service details" : "Project details", { inspect: true, name });
  }
  function dropBill() {
    filterBy("");
    save({
      ...d,
      bills: d.bills.filter((b) => b.id !== form.id),
      ignored: [...d.ignored, form.id],
    });
    close();
  }
  async function run(kind) {
    wait(true);
    error("");
    const { source, email = "", token, remember } = form;
    try {
      if (kind === "mail" && source !== "Files" && remember !== false && inbox.secure) {
        if (demo) {
          if ((await api.save(real)) !== true)
            throw Error("Unable to open local workspace.");
          setDemo(false);
        }
        const r = await api.connectImap({ source, email: email.trim(), token });
        if (!r) return;
        if (r.error) return error(r.error);
        notice(
          "Connected " +
            r.email +
            " for hourly sync." +
            (r.count ? " " + r.count + " items found." : "") +
            (r.skipped ? " Some items were skipped." : ""),
        );
        show("");
        filterBy("");
        go(r.count ? "Bills" : "Connections");
        return;
      }
      if (kind === "cloud" && remember !== false && servicesState.secure) {
        if (demo) {
          if ((await api.save(real)) !== true)
            throw Error("Unable to open local workspace.");
          setDemo(false);
        }
        const r = await api.connectService({ source, email: email.trim(), token });
        if (!r) return;
        if (r.error) return error(r.error);
        notice(
          "Connected " +
            source +
            " (" +
            r.projects.length +
            " projects). Syncs hourly.",
        );
        show("");
        select(r.projects?.[0]?.id || "");
        go("Connections");
        return;
      }
      const r = await api[kind](
        kind === "scan"
          ? { fingerprints: real.storeFingerprints !== false }
          : { source, email: email.trim(), token },
      );
      if (!r) return;
      if (r.error) throw Error();
      const next = merge(
        real,
        r,
        kind === "scan" ? "Project folder" : source,
        email,
      );
      save(next, true);
      const h = next.history[0];
      notice(
        h.count +
          " " +
          h.type +
          " found." +
          (h.skipped ? " Some items were skipped." : ""),
      );
      show("");
      filterBy("");
      select(r.projects?.[0]?.id || "");
      go(r.projects ? "Map" : "Bills");
    } catch {
      error(
        kind === "mail" && source === "Gmail"
          ? "Could not connect to Gmail. Check that 2-Step Verification is enabled and you pasted a 16-character Google App Password (not your regular password). You can also import email files."
          : "Could not finish. Check the account, permissions and connection. You can also import email files.",
      );
    } finally {
      wait(false);
      set((v) => ({ ...v, token: "" }));
    }
  }
  const btn = (Icon, title, help, fn) => (
    <button type="button" className="option" onClick={fn}>
      <Icon />
      <span>
        <strong>{title}</strong>
        <small>{help}</small>
      </span>
      <ChevronRight />
    </button>
  );
  const field = (
    label,
    key,
    type = "text",
    required = false,
    placeholder = "",
    autoComplete = type === "email" ? "email" : "off",
    hint = "",
  ) => (
    <FormField
      label={label}
      fieldKey={key}
      required={required}
      hint={hint}
      error={fieldErrors[key]}
    >
      {(controlProps) => (
        <input
          {...controlProps}
          type={type}
          value={form[key] ?? ""}
          min={type === "number" ? 0 : undefined}
          step="any"
          maxLength={type === "password" ? 4096 : 140}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onChange={(e) => update({ [key]: e.target.value })}
        />
      )}
    </FormField>
  );
  const dropdown = (label, key, opts, required = false) => (
    <FormField
      label={label}
      fieldKey={key}
      required={required}
      error={fieldErrors[key]}
    >
      {(controlProps) => (
        <select
          {...controlProps}
          value={form[key]}
          onChange={(e) => update({ [key]: e.target.value, token: "" })}
        >
          {opts.map((x) => (
            <option key={x} value={x}>
              {x === "Files"
                ? "Email files (.eml or .mbox)"
                : x === "Google"
                  ? "Gmail via browser"
                  : x === "Gmail"
                    ? "Gmail with app password"
                    : x}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );

  async function action(act, key, targetLabel = "", announceBatch = true) {
    const label = targetLabel ? ` ${targetLabel}` : "";
    if (announceBatch && act !== "disconnect") {
      const verb =
        act === "sync"
          ? `Syncing${label}…`
          : act === "rescan"
            ? `Re-scanning last 90 days for${label}…`
            : act === "pause"
              ? `Updated pause state for${label}.`
              : act === "syncAll"
                ? "Syncing connected inboxes…"
                : "";
      if (verb) announce(verb, { politeness: "polite", key: "conn-status" });
    }
    const reply = await api.account({ action: act, key });
    if (reply?.error) {
      const errMsg = "Could not update the inbox. Please try again.";
      notice(errMsg);
      announce(errMsg, { politeness: "assertive", key: "conn-error" });
    } else if (act === "disconnect") close();
  }
  async function serviceAction(act, key, targetLabel = "", announceBatch = true) {
    const label = targetLabel ? ` ${targetLabel}` : "";
    if (announceBatch && act !== "disconnect") {
      const verb =
        act === "sync"
          ? `Syncing${label}…`
          : act === "pause"
            ? `Updated pause state for${label}.`
            : act === "syncAll"
              ? "Syncing connected services…"
              : "";
      if (verb) announce(verb, { politeness: "polite", key: "conn-status" });
    }
    const reply = await api.serviceAction({ action: act, key });
    if (reply?.error) {
      const errMsg = "Could not update the service. Please try again.";
      notice(errMsg);
      announce(errMsg, { politeness: "assertive", key: "conn-error" });
    } else if (act === "disconnect") close();
  }
  async function connect(provider, email = "") {
    if (demo) {
      if ((await api.save(real)) !== true)
        return notice("Unable to open local workspace.");
      setDemo(false);
    }
    go("Connections");
    close();
    const result = await api.connect({ source: provider, email });
    notice(
      result.error || "Connected " + result.email + ". Checking for activity.",
    );
  }
  const detected = found?.provider;
  const imapSource = (name) =>
    name === "Google" ? "Gmail" : cfg.hosts.includes(name) ? name : "";
  const detectedImap = detected ? imapSource(detected) : "";
  const openAppPassword = (source, email = "") => {
    if (demo) save(real, true);
    open("Scan email", { source, email: email.trim(), remember: inbox.secure });
  };
  const providerButtons = (
    <>
      <form onSubmit={findProvider} className="lookup" noValidate>
        <FormField
          label="Email address"
          fieldKey="lookupEmail"
          required
          error={lookupError}
        >
          {(controlProps) => (
            <input
              {...controlProps}
              ref={lookupInputRef}
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={address}
              onChange={(e) => {
                lookup.current++;
                enter(e.target.value);
                detect(null);
                if (lookupError) setLookupError("");
              }}
            />
          )}
        </FormField>
        <button
          className="primary"
          disabled={found?.checking || inbox.connecting}
        >
          {found?.checking ? "Checking…" : "Find provider"}
          <ArrowRight aria-hidden="true" />
        </button>
      </form>
      <small>Only the domain after @ is used for the mail lookup.</small>
      {found && !found.checking ? (
        <div className="result">
          <span className="resultBrand">
            {detected && <Logo name={detected} />}
            <span>
              {detected ? (
                <>
                  <strong>
                    {detected === "Zoho Europe" ? "Zoho Mail Europe" : detected}
                  </strong>
                  <small>{address}</small>
                </>
              ) : found.invalid ? (
                "Enter a valid email address."
              ) : (
                "Provider unclear. Choose a provider or import messages."
              )}
            </span>
          </span>
          {detected && inbox.enabled.includes(detected) ? (
            <div className="resultActions">
              <button
                className="primary"
                disabled={inbox.connecting || !inbox.secure}
                onClick={() => connect(detected, address)}
              >
                Continue with {detected === "Zoho Europe" ? "Zoho" : detected}
                <ArrowUpRight />
              </button>
              {detectedImap && (
                <button
                  type="button"
                  className="white"
                  onClick={() => openAppPassword(detectedImap, address)}
                >
                  Scan with App Password
                </button>
              )}
            </div>
          ) : detected && detectedImap ? (
            <>
              <small>
                Free inbox connection with an app password — supports hourly
                sync, no OAuth needed.
              </small>
              <div className="resultActions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => openAppPassword(detectedImap, address)}
                >
                  Connect {detectedImap} with App Password (free)
                  <ArrowRight />
                </button>
                <button
                  type="button"
                  className="white"
                  onClick={() => {
                    if (demo) {
                      save(real, true);
                    }
                    open("Scan email", { source: "Files", email: address });
                  }}
                >
                  Import emails
                </button>
              </div>
            </>
          ) : (
            detected && (
              <>
                <small>Browser sign in is unavailable in this build.</small>
                <button
                  className="white"
                  onClick={() => {
                    if (demo) {
                      save(real, true);
                    }
                    open("Scan email", { source: "Files", email: address });
                  }}
                >
                  Import emails
                </button>
              </>
            )
          )}
        </div>
      ) : null}
      {!detected && (
        <div className="providers">
          {inbox.enabled
            .filter(
              (name) =>
                (!address.trim() && name !== "Zoho Europe") ||
                (found && !found.checking && !found.invalid && address.trim()),
            )
            .map((name) => (
              <button
                key={name}
                type="button"
                className="white"
                disabled={inbox.connecting || !inbox.secure}
                onClick={() => {
                  if (name === "Zoho Europe" && !address)
                    return detect({ invalid: true });
                  connect(name, address);
                }}
              >
                <Logo name={name} plain />
                <span>
                  Continue with {name === "Zoho Europe" ? "Zoho" : name}
                </span>
              </button>
            ))}
          {!inbox.enabled.includes("Google") && (
            <button
              type="button"
              className="white"
              onClick={() => openAppPassword("Gmail", address)}
            >
              <Logo name="Gmail" plain />
              <span>Gmail with App Password (free)</span>
            </button>
          )}
        </div>
      )}
    </>
  );
  const accountPanel = (
    <div className="accountPanel">
      <div className="panelHead">
        <h2>Automatic billing sync</h2>
        {!demo && inbox.accounts.length > 0 && (
          <button
            type="button"
            className="white"
            disabled={inbox.accounts.every(
              (a) => a.paused || a.running || ["reconnect", "denied", "no_mail"].includes(a.issue),
            )}
            onClick={() => action("syncAll")}
          >
            <RefreshCcw aria-hidden="true" />
            Sync all
          </button>
        )}
      </div>
      <p>
        Find your email provider to connect your inbox. StackAtlas checks the
        past 90 days for signups, trials and payments, then syncs hourly while
        open.
      </p>
      {providerButtons}
      {!inbox.secure && (
        <p className="alertText">
          Secure storage is unavailable. Unlock your system keychain (Keychain
          Access on macOS, Credential Manager on Windows, or Secret Service on
          Linux) and restart StackAtlas. You can still import email files.
        </p>
      )}
      {inbox.connecting && (
        <div className="row">
          <LoaderCircle className="spin" aria-hidden="true" />
          Finish signing in in your browser.
          <button type="button" onClick={() => action("cancel")}>
            Cancel
          </button>
        </div>
      )}
      {!demo &&
        inbox.accounts.map((a) => (
          <div className="mailrow" key={a.id}>
            <Logo name={a.source} plain />
            <span>
              <strong>{a.email}</strong>
              <small>
                {a.source} ·{" "}
                {a.running
                  ? "Checking for activity…"
                  : a.paused
                    ? "Paused"
                    : a.issue === "reconnect"
                      ? "Session expired · Sign in again" +
                        (a.source === "Google"
                          ? " (Google preview access expires every 7 days)"
                          : "")
                      : a.issue === "denied"
                        ? "Permission denied · Allow read-only access"
                        : a.issue === "no_mail"
                          ? "Mailbox unavailable on this provider · Check provider or import files"
                          : a.issue === "rate_limited"
                            ? "Paused briefly (provider traffic limit)" +
                              (a.retryAfter
                                ? " · Retry after " +
                                  new Date(a.retryAfter).toLocaleTimeString()
                                : "")
                            : a.issue === "storage"
                              ? "Unable to save changes · Check device storage"
                              : a.issue
                                ? "Sync failed · Will retry automatically"
                                : a.more
                                  ? "More messages to check"
                                  : a.last
                                    ? "Last checked " +
                                      new Date(a.last).toLocaleString() +
                                      (a.lastFound === 0
                                        ? " · No matching mail"
                                        : "")
                                    : "Waiting to sync"}
                {a.skipped ? " · " + a.skipped + " skipped" : ""}
              </small>
            </span>
            <ConnectionRowActions
              target={a.email}
              actions={[
                ...(["reconnect", "denied"].includes(a.issue)
                  ? [
                      {
                        key: "reconnect",
                        label: "Reconnect",
                        ariaLabel: `Reconnect ${a.email}`,
                        disabled:
                          a.kind === "imap"
                            ? !inbox.secure
                            : inbox.connecting ||
                              !inbox.enabled.includes(a.source),
                        onClick: () =>
                          a.kind === "imap"
                            ? open("Scan email", {
                                source: a.source,
                                email: a.email,
                                remember: true,
                              })
                            : connect(a.source, a.email),
                      },
                    ]
                  : a.issue === "no_mail"
                    ? [
                        {
                          key: "import",
                          label: "Import files",
                          ariaLabel: `Import files for ${a.email}`,
                          onClick: () =>
                            open("Scan email", {
                              source: "Files",
                              email: a.email,
                            }),
                        },
                      ]
                    : [
                        {
                          key: "sync",
                          label: "Sync now",
                          ariaLabel: `Sync now for ${a.email}`,
                          disabled: a.running || a.paused,
                          onClick: () => action("sync", a.id, a.email),
                        },
                        ...(a.kind !== "imap"
                          ? [
                              {
                                key: "rescan",
                                label: "Re-scan 90d",
                                ariaLabel: `Re-scan 90d for ${a.email}`,
                                disabled: a.running || a.paused,
                                onClick: () => action("rescan", a.id, a.email),
                              },
                            ]
                          : []),
                      ]),
                {
                  key: "pause",
                  label: a.paused ? "Resume" : "Pause",
                  ariaLabel: `${a.paused ? "Resume" : "Pause"} ${a.email}`,
                  disabled: a.running,
                  onClick: () => action("pause", a.id, a.email),
                },
                {
                  key: "disconnect",
                  label: "Disconnect",
                  ariaLabel: `Disconnect ${a.email}`,
                  onClick: () => open("Disconnect inbox", a),
                },
              ]}
            />
          </div>
        ))}
      <small>
        Read access only. Your device protects the connection. Message bodies
        are discarded. Connect again to add another inbox.
      </small>
    </div>
  );
  async function startGitHub() {
    if (demo) {
      if ((await api.save(real)) !== true)
        return notice("Unable to open local workspace.");
      setDemo(false);
    }
    close();
    go("Connections");
    const res = await api.githubStart();
    if (res?.error) notice(res.error);
  }
  async function connectCloudService(source) {
    if (demo) {
      if ((await api.save(real)) !== true)
        return notice("Unable to open local workspace.");
      setDemo(false);
    }
    close();
    go("Connections");
    setCloudBusy(source);
    try {
      const r = await api.cloudConnect(source);
      if (r?.error) {
        notice(r.error);
        return;
      }
      if (r?.projects) {
        const next = merge(realRef.current, r, source, r.email || "");
        setReal(next);
        setDemo(false);
        api.save(next);
        select(r.projects[0]?.id || "");
        go("Map");
        notice("Imported " + r.projects.length + " projects from " + source + ".");
      }
    } finally {
      setCloudBusy("");
    }
  }
  const cloudOrder = [
    "GitHub",
    "Supabase",
    "Vercel",
    "Netlify",
    "Cloudflare",
    "OpenAI",
  ];
  const cloudTokenHints = {
    GitHub:
      "Create a read-only fine-grained or classic token (repo metadata read). Encrypted locally for hourly sync, or discarded immediately if unchecked.",
    Supabase:
      "Create a Personal Access Token to list your projects (read-only metadata). Encrypted locally for hourly sync, or discarded immediately if unchecked.",
    Vercel:
      "Create a read-only token for your account or team to list projects. Encrypted locally for hourly sync, or discarded immediately if unchecked.",
    Netlify:
      "Netlify uses a Personal Access Token instead of public desktop OAuth. Encrypted locally for hourly sync, or discarded immediately if unchecked.",
    Cloudflare:
      "Cloudflare uses a scoped API token (Zone: Read) instead of public desktop OAuth. Encrypted locally for hourly sync, or discarded immediately if unchecked.",
    OpenAI:
      "OpenAI uses an organization read-only admin key instead of public desktop OAuth. Encrypted locally for hourly sync, or discarded immediately if unchecked.",
  };
  const connectedServices = servicesState.accounts.filter(
    (s) => s.authType !== "folder",
  );
  const connectedFolders = servicesState.accounts.filter(
    (s) => s.authType === "folder",
  );
  const canSyncAnything =
    inbox.accounts.some(
      (a) =>
        !a.paused &&
        !a.running &&
        !["reconnect", "denied", "no_mail"].includes(a.issue),
    ) ||
    servicesState.accounts.some(
      (s) =>
        !s.paused &&
        !s.running &&
        !["reconnect", "denied", "missing"].includes(s.issue),
    );
  const servicesCard = (
    <div className="accountPanel githubPanel">
      <div className="panelHead">
        <h2 style={{ margin: 0 }}>Connect your services</h2>
        {!demo && connectedServices.length > 0 && (
          <button
            type="button"
            className="white"
            disabled={connectedServices.every(
              (s) => s.paused || s.running || ["reconnect", "denied"].includes(s.issue),
            )}
            onClick={() => serviceAction("syncAll")}
          >
            <RefreshCcw />
            Sync all
          </button>
        )}
      </div>
      <p>
        Connect your developer platforms to import projects and sync
        automatically every hour while StackAtlas is open. Read-only access;
        credentials stay encrypted on this device.
      </p>
      <div className="serviceGrid">
        {cloudOrder.map((name) => {
          const isGhOAuth = name === "GitHub" && cfg.github?.enabled;
          const isPkceOAuth =
            (name === "Supabase" || name === "Vercel") &&
            (cfg.cloudOAuth || []).includes(name);
          const oauthReady = isGhOAuth || isPkceOAuth;
          const isConnected = connectedServices.some(
            (s) => s.source === name,
          );
          const desc =
            name === "GitHub"
              ? isGhOAuth
                ? "1-click browser sign in · scans repo services"
                : "Import repos & services"
              : isPkceOAuth
                ? "1-click browser sign in"
                : "Guided read-only token";
          return (
            <div className="serviceCard" key={name}>
              <div className="serviceCardHead">
                <Logo name={name} />
                <span>
                  <strong>{name}</strong>
                  <small>{desc}</small>
                </span>
                {isConnected && (
                  <span className="connectedBadge">Connected</span>
                )}
              </div>
              {oauthReady ? (
                <button
                  type="button"
                  className="primary"
                  disabled={Boolean(cloudBusy) || gh.status !== "idle"}
                  onClick={() =>
                    name === "GitHub"
                      ? startGitHub()
                      : connectCloudService(name)
                  }
                >
                  Continue with {name}
                  <ArrowUpRight />
                </button>
              ) : (
                <button
                  type="button"
                  className="white"
                  aria-label={"Connect " + name}
                  onClick={() => {
                    if (demo) save(real, true);
                    open("Import cloud projects", {
                      source: name,
                      remember: servicesState.secure,
                    });
                  }}
                >
                  Connect
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!demo &&
        connectedServices.map((s) => (
          <div className="mailrow" key={s.id}>
            <Logo name={s.source} plain />
            <span>
              <strong>{s.source}</strong>
              <small>
                {s.email ? s.email + " · " : ""}
                {s.running
                  ? "Syncing…"
                  : s.paused
                    ? "Paused"
                    : s.issue === "reconnect" || s.issue === "denied"
                      ? "Session expired · Reconnect"
                      : s.issue === "rate_limited"
                        ? "Paused briefly (rate limit)" +
                          (s.retryAfter
                            ? " · Retry after " +
                              new Date(s.retryAfter).toLocaleTimeString()
                            : "")
                        : s.issue === "storage"
                          ? "Unable to save changes · Check device storage"
                          : s.issue
                            ? "Sync failed · Will retry automatically"
                            : s.last
                              ? "Last synced " +
                                new Date(s.last).toLocaleString() +
                                " · " +
                                (s.lastCount || 0) +
                                " projects"
                              : "Waiting to sync"}
                {s.skipped ? " · " + s.skipped + " skipped" : ""}
              </small>
            </span>
            <ConnectionRowActions
              target={s.email ? `${s.source} (${s.email})` : s.source}
              actions={[
                ["reconnect", "denied"].includes(s.issue)
                  ? {
                      key: "reconnect",
                      label: "Reconnect",
                      ariaLabel: `Reconnect ${s.email ? `${s.source} (${s.email})` : s.source}`,
                      onClick: () =>
                        s.authType === "github_device"
                          ? startGitHub()
                          : s.authType === "oauth"
                            ? connectCloudService(s.source)
                            : open("Import cloud projects", {
                                source: s.source,
                                email: s.email,
                                remember: true,
                              }),
                    }
                  : {
                      key: "sync",
                      label: "Sync now",
                      ariaLabel: `Sync now for ${s.email ? `${s.source} (${s.email})` : s.source}`,
                      disabled: s.running || s.paused,
                      onClick: () => serviceAction("sync", s.id, s.source),
                    },
                {
                  key: "pause",
                  label: s.paused ? "Resume" : "Pause",
                  ariaLabel: `${s.paused ? "Resume" : "Pause"} ${s.email ? `${s.source} (${s.email})` : s.source}`,
                  disabled: s.running,
                  onClick: () => serviceAction("pause", s.id, s.source),
                },
                {
                  key: "disconnect",
                  label: "Disconnect",
                  ariaLabel: `Disconnect ${s.email ? `${s.source} (${s.email})` : s.source}`,
                  onClick: () => open("Disconnect service", s),
                },
              ]}
            />
          </div>
        ))}
      {cfg.github?.enabled && ghNeedsInstall && (
        <div className="result" style={{ marginTop: 14 }}>
          <span>
            <strong>Private repos not yet authorized</strong>
            <small>
              Only public repositories were imported. Allow read-only access on
              GitHub, then click Continue with GitHub again.
            </small>
          </span>
          <button
            type="button"
            className="primary"
            onClick={() => api.guide("GitHubInstall")}
          >
            Allow private repos on GitHub
            <ArrowUpRight />
          </button>
        </div>
      )}
      {cfg.github?.enabled && !ghNeedsInstall && (
        <div className="resultActions" style={{ marginTop: 12 }}>
          <small>Missing a private repository or organization?</small>
          <button
            type="button"
            className="white"
            onClick={() => api.guide("GitHubInstall")}
          >
            Include private repos
            <ArrowUpRight />
          </button>
        </div>
      )}
      {gh.status === "pending" && (
        <div className="deviceBox">
          <code className="deviceCode">{gh.userCode}</code>
          <small>
            Code copied to clipboard. Paste it on GitHub and click Authorize.
          </small>
          <div className="resultActions">
            <button
              type="button"
              className="white"
              onClick={() => {
                api.githubCopy(gh.userCode);
                notice("Code copied to clipboard.");
              }}
            >
              Copy code
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => api.guide("GitHubDevice")}
            >
              Open GitHub
              <ArrowUpRight />
            </button>
            <button type="button" onClick={() => api.githubCancel()}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {gh.status === "scanning" && (
        <div className="row">
          <LoaderCircle className="spin" aria-hidden="true" />
          Importing repositories and detecting services from GitHub…
        </div>
      )}
      {cloudBusy && (
        <div className="row">
          <LoaderCircle className="spin" aria-hidden="true" />
          Finish signing in to {cloudBusy} in your browser.
          <button type="button" onClick={() => api.cloudCancel()}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
  const detectedBillProviders = unique(
    d.bills.map((b) => b.provider).filter(Boolean),
  );
  const addOptions = (
    <>
      {cfg.github?.enabled &&
        btn(
          Cloud,
          "Connect GitHub",
          "Sign in in your browser to import repos and services",
          startGitHub,
        )}
      {page !== "Connections" &&
        btn(
          RefreshCcw,
          "Connect an inbox",
          "Automatically check for new bills",
          () => goWithFocus("Connections"),
        )}
      {btn(
        FolderOpen,
        "Scan a folder",
        "Find apps and shared keys on this computer",
        () => run("scan"),
      )}
      {btn(Mail, "Scan email", "Import account and billing messages", () =>
        open("Scan email", { source: "Files" }),
      )}
      {btn(Cloud, "Import cloud projects", cfg.clouds.join(", "), () =>
        open("Import cloud projects", { source: "GitHub" }),
      )}
      {btn(Plus, "Create project", "Enter a name and choose services", () =>
        project(),
      )}
    </>
  );
  const renderBillRow = (b) => (
    <button key={b.id} className="row" onClick={() => bill(b)}>
      <Logo name={b.provider} />
      <span>
        <strong>{b.provider}</strong>
        <small className="typeTag">{types[activity(b)]}</small>
        <small>{[b.email, b.date].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="badges">
        {!b.approved && isRepeatReceipt(b, d.bills) && (
          <em className="repeat">Repeat receipt</em>
        )}
        {!b.approved ? (
          <em>Review</em>
        ) : nonbill(b) ? (
          "Saved"
        ) : b.period === "month" ? (
          "Monthly"
        ) : b.period === "year" ? (
          "Yearly"
        ) : (
          "One time"
        )}
      </span>
      <b>
        {nonbill(b)
          ? "No charge recorded"
          : b.amount == null
            ? "Check amount"
            : money(b.amount, b.currency)}
      </b>
      <ChevronRight />
    </button>
  );
  const groupedIds = new Set(
    grouped ? groups.flatMap((g) => g.bills.map((b) => b.id)) : [],
  );
  const review = grouped ? (
    <>
      {groups.map((g) => (
        <div className="renewalGroup" key={g.key}>
          <div className="groupHead">
            <strong>{g.provider}</strong>
            <small>
              {g.email || "No inbox"} · {g.bills.length} receipts ·{" "}
              {g.approved} saved
              {g.pending ? " · " + g.pending + " to review" : ""}
            </small>
          </div>
          {g.bills.map(renderBillRow)}
        </div>
      ))}
      {visible
        .filter((b) => !groupedIds.has(b.id))
        .toSorted((a, b) => Number(a.approved) - Number(b.approved))
        .map(renderBillRow)}
    </>
  ) : (
    <>
      {visible
        .toSorted((a, b) => Number(a.approved) - Number(b.approved))
        .map(renderBillRow)}
    </>
  );
  function submit(e) {
    e.preventDefault();
    if (modal === "Scan email" || modal === "Import cloud projects") {
      const nextErrors = {};
      const emailRequired =
        modal === "Import cloud projects" || form.source !== "Files";
      const tokenRequired =
        modal === "Import cloud projects" || form.source !== "Files";
      const trimmedEmail = String(form.email || "").trim();
      if (emailRequired && !trimmedEmail) {
        nextErrors.email = "Enter an email address.";
      } else if (
        trimmedEmail &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
      ) {
        nextErrors.email = "Enter a valid email address.";
      }
      if (tokenRequired && !String(form.token || "").trim()) {
        nextErrors.token =
          modal === "Scan email"
            ? "Enter your app password."
            : "Enter your access token.";
      }
      if (Object.keys(nextErrors).length) return error("", nextErrors);
      return run(modal === "Scan email" ? "mail" : "cloud");
    }
    if (modal === "Budget") {
      const raw = String(form.budget ?? "").trim();
      if (raw !== "" && (!Number.isFinite(Number(raw)) || Number(raw) < 0)) {
        return error("", { budget: "Enter a valid budget amount." });
      }
      save({ ...d, budget: Number(form.budget) || 0, currency: form.currency });
    }
    if (modal === "Merge project") {
      if (!form.targetId || form.targetId === form.sourceId)
        return error("", {
          targetId: "Choose another project to merge into.",
        });
      const next = mergeProjects(d, form.targetId, form.sourceId);
      save(next);
      select(form.targetId);
      notice("Merged projects and updated linked bills.");
    }
    if (["Edit project", "New project"].includes(modal)) {
      const nextErrors = {};
      if (!String(form.name || "").trim())
        nextErrors.name = "Enter a project name.";
      const trimmedEmail = String(form.email || "").trim();
      if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        nextErrors.email = "Enter a valid email address.";
      }
      if (Object.keys(nextErrors).length) return error("", nextErrors);
      save({
        ...d,
        projects: [
          ...ps.filter((x) => x.id !== form.id),
          { ...form, name: form.name.trim() },
        ],
      });
      pick(form);
      return;
    }
    if (["Review activity", "Add bill"].includes(modal)) {
      const nextErrors = {};
      if (!String(form.provider || "").trim())
        nextErrors.provider = "Choose or enter a service.";
      if (
        !nonbill(form) &&
        (String(form.amount ?? "").trim() === "" ||
          !Number.isFinite(Number(form.amount)) ||
          Number(form.amount) < 0)
      ) {
        nextErrors.amount = "Enter a valid amount.";
      }
      if (form.kind === "subscription" && form.period === "once") {
        nextErrors.period =
          "Choose monthly or yearly, or change the activity type.";
      }
      if (Object.keys(nextErrors).length) return error("", nextErrors);
      filterBy("");
      save({
        ...d,
        bills: [
          {
            ...form,
            provider: form.provider.trim(),
            amount: nonbill(form) ? undefined : Number(form.amount),
            period: nonbill(form) ? "once" : form.period,
            kind: nonbill(form)
              ? form.kind
              : form.period === "once"
                ? "purchase"
                : "subscription",
            approved: true,
          },
          ...d.bills.filter((b) => b.id !== form.id),
        ],
      });
    }
    close();
  }
  const serviceInput = (
    <FormField
      label="Service"
      fieldKey="provider"
      required
      error={fieldErrors.provider}
    >
      {(controlProps) => (
        <input
          {...controlProps}
          list="names"
          value={form.provider || ""}
          placeholder="Type a service name"
          autoComplete="off"
          onChange={(e) => update({ provider: e.target.value })}
        />
      )}
    </FormField>
  );
  const files = form.source === "Files";
  const submitBtn = (label) => (
    <button className="primary wide">
      {label}
      <ArrowRight />
    </button>
  );
  const budgetBtn = () =>
    open("Budget", { currency: d.currency, budget: d.budget });
  const addCustomService = () => {
    const name = customService.trim();
    if (
      name &&
      !form.links.some((l) => l.name.toLowerCase() === name.toLowerCase())
    ) {
      update({
        links: [...form.links, { name, manual: true }],
      });
    }
    setCustomService("");
    scheduleFocus(() => customServiceRef.current);
  };
  return (
    <>
      <a
        className="skipLink"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Skip to main content
      </a>
      <datalist id="names">
        {cfg.names.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </datalist>
      <header className="topBar">
        <div className="brand">
          <img src="docs/mark.svg" alt="" />
          StackAtlas
        </div>
        <nav aria-label="Primary">
          {Object.entries(pages).map(([name, Icon]) => (
            <button
              key={name}
              type="button"
              className={page === name ? "active" : ""}
              aria-current={page === name ? "page" : undefined}
              onClick={() => go(name)}
            >
              <Icon aria-hidden="true" />
              {name}
              {name === "Bills" && pending.length > 0 && (
                <em>{pending.length}</em>
              )}
            </button>
          ))}
        </nav>
        <div className="grow" />
        <button
          type="button"
          className="white navHelp"
          onClick={() => open("How StackAtlas works")}
        >
          <CircleHelp aria-hidden="true" />
          How it works
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => (demo ? start() : open("Add to workspace"))}
        >
          <Plus aria-hidden="true" />
          {demo ? "Get started" : "Add"}
        </button>
      </header>
      <div className="shell">
        <aside aria-label="Projects and budget">
          <div className="sideTitle">
            <h2 className="sideHeading">My projects</h2>
            <button
              type="button"
              aria-label="New project"
              onClick={() => (demo ? start() : project())}
            >
              <Plus aria-hidden="true" />
            </button>
          </div>
          {ps.length > 0 && (
            <div className="sideSearch">
              <Search size={14} aria-hidden="true" />
              <input
                ref={sideSearchRef}
                type="search"
                aria-label="Search projects"
                placeholder="Search projects…"
                value={projectQuery}
                onChange={(e) => setProjectQuery(e.target.value)}
              />
              {projectQuery && (
                <button
                  type="button"
                  aria-label="Clear project search"
                  onClick={() => {
                    setProjectQuery("");
                    sideSearchRef.current?.focus();
                  }}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <div className="projects">
            {filteredProjects.map((x) => (
              <button
                key={x.id}
                type="button"
                className={
                  "project " + (page === "Map" && p === x ? "current" : "")
                }
                aria-current={page === "Map" && p === x ? "true" : undefined}
                onClick={() => pick(x)}
              >
                <ProjectIcon i={ps.indexOf(x)} p={x} />
                <span>
                  <strong>{x.name}</strong>
                  <small>{services(x, d).length} services</small>
                </span>
                <b>{projectCost(x)}</b>
              </button>
            ))}
            {ps.length > 0 && !filteredProjects.length && (
              <p className="searchEmpty">No matching projects.</p>
            )}
            {!ps.length && <p>Scan a folder or add your first project.</p>}
          </div>
          <div className="budget">
            <button
              type="button"
              className="budgetTrigger"
              onClick={budgetBtn}
            >
              <div className="budgetTop">
                <span>
                  <Wallet aria-hidden="true" />
                  Monthly budget
                </span>
                <Settings2 aria-hidden="true" />
              </div>
              <strong>{money(monthly)}</strong>
              <small>
                {d.budget ? " of " + money(d.budget) : " · Set a limit"}
              </small>
            </button>
            <progress
              aria-label="Monthly budget progress"
              value={monthly}
              max={d.budget || monthly || 1}
            />
            <small>
              {d.budget
                ? money(Math.abs(d.budget - monthly)) +
                  (monthly > d.budget ? " over budget" : " left")
                : "Based on reviewed bills"}
            </small>
          </div>
          <button
            type="button"
            className="local"
            onClick={() => open("Your workspace")}
          >
            <ShieldCheck aria-hidden="true" />
            {demo ? "Example workspace" : "Stored on this device"}
            <ChevronDown aria-hidden="true" />
          </button>
        </aside>
        <main id="main-content" ref={mainRef} tabIndex={-1}>
          {demo && (
            <div className="demo">
              <Info aria-hidden="true" />
              You’re exploring sample data.{" "}
              <button
                type="button"
                onClick={() => open("How StackAtlas works")}
              >
                How it works
              </button>
              <button type="button" onClick={start}>
                Use my projects <ArrowRight aria-hidden="true" />
              </button>
            </div>
          )}
          {page === "Map" && p ? (
            <MapView
              key={p.id + services(p, d).join()}
              {...{ p, d, i, money, inspect }}
              headingRef={viewHeadingRef}
              pendingCount={pending.length}
              openBills={() => goWithFocus("Bills")}
              edit={() => project(p)}
              add={() => bill(null, null, p.id)}
            />
          ) : (
            <div className="content">
              {page === "Map" && (
                <>
                  <header>
                    <h1 ref={viewHeadingRef} tabIndex={-1}>
                      Map your first project
                    </h1>
                    <button
                      type="button"
                      className="white"
                      onClick={() => open("How StackAtlas works")}
                    >
                      <CircleHelp aria-hidden="true" />
                      How it works
                    </button>
                  </header>
                  <p>
                    StackAtlas maps which apps depend on each subscription and
                    what you could save before cancelling anything.
                  </p>
                  <div className="onboardStrip">
                    <div>
                      <span className="stepNum">1</span>
                      <strong>Import projects</strong>
                      <small>Connect GitHub or scan a local folder.</small>
                    </div>
                    <div>
                      <span className="stepNum">2</span>
                      <strong>Connect billing emails</strong>
                      <small>Zoho sync, Gmail App Password, or exports.</small>
                    </div>
                    <div>
                      <span className="stepNum">3</span>
                      <strong>Review bills &amp; check your Map</strong>
                      <small>Link subscriptions to see shared services.</small>
                    </div>
                  </div>
                  {d.bills.length > 0 && (
                    <div className="accountPanel detectedServices">
                      <h2>Services found in your emails</h2>
                      <div className="chips">
                        {detectedBillProviders.map((provider) => (
                          <span className="serviceChip" key={provider}>
                            <Logo name={provider} plain />
                            {provider}
                          </span>
                        ))}
                      </div>
                      <p>
                        Connect GitHub or scan a project folder below to map
                        which apps use these services.
                      </p>
                      <button
                        type="button"
                        className="white"
                        onClick={() => goWithFocus("Bills")}
                      >
                        Review {d.bills.length} items in Bills
                        <ArrowRight aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {addOptions}
                </>
              )}
              {page === "Projects" && (
                <>
                  <header>
                    <h1 ref={viewHeadingRef} tabIndex={-1}>
                      Projects
                    </h1>
                    <button
                      type="button"
                      className="white"
                      onClick={() => (demo ? start() : project())}
                    >
                      <Plus aria-hidden="true" />
                      New project
                    </button>
                  </header>
                  <p>
                    Monthly totals divide shared bills equally across linked
                    projects.
                  </p>
                  {duplicateGroups.length > 0 && (
                    <div className="result">
                      <span>
                        <strong>Possible duplicate projects found</strong>
                        <small>
                          {duplicateGroups
                            .map((g) => g.map((x) => x.name).join(" / "))
                            .join(" · ")}
                        </small>
                      </span>
                      <button
                        type="button"
                        className="white"
                        onClick={() =>
                          open("Merge project", {
                            sourceId: duplicateGroups[0][1].id,
                            targetId: duplicateGroups[0][0].id,
                          })
                        }
                      >
                        Merge duplicates
                      </button>
                    </div>
                  )}
                  {ps.length > 0 && (
                    <div className="projectsSearch">
                      <Search size={15} aria-hidden="true" />
                      <input
                        ref={projectsSearchRef}
                        type="search"
                        aria-label="Filter projects"
                        placeholder="Search by project, service, or account…"
                        value={projectQuery}
                        onChange={(e) => setProjectQuery(e.target.value)}
                      />
                      {projectQuery && (
                        <small>
                          Showing {filteredProjects.length} of {ps.length}
                        </small>
                      )}
                      {projectQuery && (
                        <button
                          type="button"
                          className="white"
                          onClick={() => {
                            setProjectQuery("");
                            projectsSearchRef.current?.focus();
                          }}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  )}
                  {filteredProjects.map((x) => (
                    <button
                      type="button"
                      className="row"
                      key={x.id}
                      onClick={() => pick(x)}
                    >
                      <ProjectIcon i={ps.indexOf(x)} p={x} />
                      <span>
                        <strong>{x.name}</strong>
                        <small>
                          {x.email || "No email assigned"} ·{" "}
                          {services(x, d).length} services
                        </small>
                      </span>
                      <b>{projectCost(x)}</b>
                      <ChevronRight aria-hidden="true" />
                    </button>
                  ))}
                  {ps.length > 0 && !filteredProjects.length && (
                    <p>No projects match “{projectQuery}”.</p>
                  )}
                </>
              )}
              {page === "Bills" && (
                <>
                  <header>
                    <h1 ref={viewHeadingRef} tabIndex={-1}>
                      Bills and activity
                    </h1>
                    <button
                      type="button"
                      className="white"
                      onClick={() => bill()}
                    >
                      <Plus aria-hidden="true" />
                      Add bill
                    </button>
                  </header>
                  <p>
                    {money(monthly)} monthly in {d.currency}. Only reviewed
                    recurring bills in this currency count. Yearly bills are
                    divided by 12.
                  </p>
                  <ToggleChipGroup
                    label="Filter activity by category"
                    className="chips categories"
                    items={Object.entries({ all: "All activity", ...types }).map(
                      ([key, label]) => {
                        const code = key === "all" ? "" : key;
                        return {
                          key,
                          pressed: category === code,
                          onClick: () => choose(code),
                          content: (
                            <>
                              {label} ·{" "}
                              {
                                inScope.filter(
                                  (b) => !code || activity(b) === code,
                                ).length
                              }
                            </>
                          ),
                        };
                      },
                    )}
                  />
                  {emails.length > 0 && (
                    <ToggleChipGroup
                      label="Filter activity by inbox"
                      className="chips"
                      items={[
                        {
                          key: "all-inboxes",
                          pressed: !filter,
                          onClick: () => filterBy(""),
                          content: "All inboxes",
                        },
                        ...emails.map((email) => ({
                          key: email,
                          pressed: filter === email,
                          onClick: () => filterBy(email),
                          content: (
                            <>
                              <Mail aria-hidden="true" />
                              {email} ·{" "}
                              {money(
                                total({
                                  ...d,
                                  bills: d.bills.filter(
                                    (b) => b.email === email,
                                  ),
                                }),
                              )}
                            </>
                          ),
                        })),
                        ...(groups.length > 0
                          ? [
                              {
                                key: "group-renewals",
                                pressed: grouped,
                                onClick: () => setGrouped(!grouped),
                                content: `Group renewals · ${groups.length}`,
                              },
                            ]
                          : []),
                      ]}
                    />
                  )}
                  {!emails.length && groups.length > 0 && (
                    <ToggleChipGroup
                      label="Renewal grouping"
                      className="chips"
                      items={[
                        {
                          key: "group-renewals",
                          pressed: grouped,
                          onClick: () => setGrouped(!grouped),
                          content: `Group renewals · ${groups.length}`,
                        },
                      ]}
                    />
                  )}
                  {btn(
                    Mail,
                    "Connect another inbox",
                    "Keep billing emails together automatically",
                    () => goWithFocus("Connections"),
                  )}
                  {visible.some((b) => !b.approved) && (
                    <p>
                      Review {visible.filter((b) => !b.approved).length} items.
                      Only confirmed recurring charges affect your budget.
                    </p>
                  )}
                  {!visible.length && <p>No matching activity yet.</p>}
                  {review}
                </>
              )}
              {page === "Connections" && (
                <>
                  <header>
                    <h1 ref={viewHeadingRef} tabIndex={-1}>
                      Connections
                    </h1>
                    {!demo &&
                      (inbox.accounts.length > 0 ||
                        servicesState.accounts.length > 0) && (
                        <button
                          type="button"
                          className="primary"
                          disabled={!canSyncAnything}
                          onClick={() => {
                            Promise.all([
                              action("syncAll", undefined, "", false),
                              serviceAction("syncAll", undefined, "", false),
                            ]);
                            notice(
                              "Syncing all connected inboxes, services, and folders…",
                            );
                          }}
                        >
                          <RefreshCcw aria-hidden="true" />
                          Sync everything
                        </button>
                      )}
                  </header>
                  {accountPanel}
                  {servicesCard}
                  {!demo && connectedFolders.length > 0 && (
                    <div className="accountPanel foldersPanel">
                      <div className="panelHead">
                        <h2>Synced project folders</h2>
                        <button
                          type="button"
                          className="white"
                          onClick={() => run("scan")}
                        >
                          <FolderOpen aria-hidden="true" />
                          Add folder
                        </button>
                      </div>
                      {connectedFolders.map((f) => {
                        const folderTarget = f.label || f.folderPath;
                        return (
                          <div className="mailrow" key={f.id}>
                            <FolderOpen aria-hidden="true" />
                            <span>
                              <strong>{folderTarget}</strong>
                              <small>
                                {f.folderPath ? f.folderPath + " · " : ""}
                                {f.running
                                  ? "Syncing…"
                                  : f.paused
                                    ? "Paused"
                                    : f.issue === "missing"
                                      ? "Folder moved or removed"
                                      : f.issue === "storage"
                                        ? "Unable to save changes · Check device storage"
                                        : f.issue
                                          ? "Sync failed · Will retry automatically"
                                          : f.last
                                            ? "Last synced " +
                                              new Date(f.last).toLocaleString() +
                                              " · " +
                                              (f.lastCount || 0) +
                                              " projects"
                                            : "Waiting to sync"}
                                {f.skipped
                                  ? " · " + f.skipped + " skipped"
                                  : ""}
                              </small>
                            </span>
                            <ConnectionRowActions
                              target={folderTarget}
                              actions={[
                                {
                                  key: "sync",
                                  label: "Sync now",
                                  ariaLabel: `Sync now for ${folderTarget}`,
                                  disabled:
                                    f.running ||
                                    f.paused ||
                                    f.issue === "missing",
                                  onClick: () =>
                                    serviceAction("sync", f.id, folderTarget),
                                },
                                {
                                  key: "pause",
                                  label: f.paused ? "Resume" : "Pause",
                                  ariaLabel: `${f.paused ? "Resume" : "Pause"} ${folderTarget}`,
                                  disabled: f.running,
                                  onClick: () =>
                                    serviceAction("pause", f.id, folderTarget),
                                },
                                {
                                  key: "disconnect",
                                  label: "Disconnect",
                                  ariaLabel: `Disconnect ${folderTarget}`,
                                  onClick: () => open("Disconnect service", f),
                                },
                              ]}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <h2 className="sectionHeading">One time imports</h2>
                  {demo
                    ? btn(
                        ScanLine,
                        "Use my projects",
                        "Start with your own inbox or project folder",
                        start,
                      )
                    : addOptions}
                  <h2 className="sectionHeading">Scan history</h2>
                  {!d.history.length && <p>No scans yet.</p>}
                  {d.history.map((h, k) => (
                    <div className="row" key={k}>
                      <span>
                        {h.source} · {h.email}
                        <small>{h.date}</small>
                      </span>
                      {h.count} {h.type}
                      {!!h.skipped && " · Some items skipped"}
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </main>
      </div>
      {modal && (
        <Dialog title={modal} close={close} key={modal}>
          {busy ? (
            <p>
              <LoaderCircle className="spin" aria-hidden="true" /> Scanning…
              Keep StackAtlas open.
            </p>
          ) : (
            <>
              {err && <p className="alertText">{err}</p>}
              {modal === "Add to workspace" && addOptions}
              {modal === "How StackAtlas works" && (
                <>
                  <p>
                    StackAtlas helps you see which apps depend on each
                    subscription, and what you could actually save before
                    cancelling anything.
                  </p>
                  <div className="guideSteps">
                    <div className="guideStep">
                      <span className="stepNum">1</span>
                      <span>
                        <strong>Import your projects</strong>
                        <small>
                          Connect GitHub in 1 click, scan a local project
                          folder, or import from cloud platforms. StackAtlas
                          reads manifests (<code>package.json</code>,{" "}
                          <code>vercel.json</code>,{" "}
                          <code>requirements.txt</code>, etc.) to detect which
                          services each project uses.
                        </small>
                      </span>
                    </div>
                    <div className="guideStep">
                      <span className="stepNum">2</span>
                      <span>
                        <strong>Bring in your billing emails</strong>
                        <small>
                          Connect Zoho Mail Europe for automatic sync, scan
                          Gmail for free with an App Password, or import{" "}
                          <code>.eml</code>/<code>.mbox</code> exports.
                          StackAtlas separates signups, free trials, one-time
                          credit purchases, notices, and paid subscriptions.
                        </small>
                      </span>
                    </div>
                    <div className="guideStep">
                      <span className="stepNum">3</span>
                      <span>
                        <strong>Review before cancelling</strong>
                        <small>
                          Confirm recurring bills in <strong>Bills</strong> and
                          link them to your projects. Click any service on the{" "}
                          <strong>Map</strong> to inspect shared apps, or click
                          the center project to preview{" "}
                          <em>What if I close this project?</em>
                        </small>
                      </span>
                    </div>
                  </div>
                  <h3>Reading the Map</h3>
                  <ul className="guideLegend">
                    <li>
                      <strong>Solid line:</strong> Service linked to this
                      project.
                    </li>
                    <li>
                      <strong>Dashed green line:</strong> Service also appears
                      in another project — click it to check whether credentials
                      match or are unconfirmed.
                    </li>
                    <li>
                      <strong>Cost unknown:</strong> No approved recurring bill
                      in your display currency is linked yet.
                    </li>
                  </ul>
                  <div className="privacySummary">
                    <small>
                      100% local on your device · Read-only access · Never
                      cancels services, revokes keys, or uploads raw API keys or
                      email bodies · No StackAtlas account or telemetry.
                    </small>
                  </div>
                  <div className="resultActions" style={{ marginTop: 14 }}>
                    <button
                      type="button"
                      className="primary"
                      onClick={() => goWithFocus("Connections")}
                    >
                      Go to Connections
                      <ArrowRight aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="white"
                      onClick={() => {
                        setDemo(!demo);
                        go("Map");
                        select("");
                        close();
                      }}
                    >
                      {demo ? "Use my projects" : "Explore sample data"}
                    </button>
                  </div>
                </>
              )}
              {modal === "Your workspace" && (
                <>
                  <p>
                    {demo
                      ? "The sample is fictional. Changes here are temporary."
                      : "Project names, email addresses, bill details and fingerprints stay in local app storage. Manage or remove local records below."}
                  </p>
                  {btn(
                    BookOpen,
                    "How StackAtlas works",
                    "Quick guide to the map, bills and privacy",
                    () => open("How StackAtlas works"),
                  )}
                  {!demo && (
                    <div className="privacySummary">
                      <small>
                        Stored locally: {d.projects.length} projects ·{" "}
                        {d.bills.length} activity items · {d.history.length}{" "}
                        scan history entries · {fingerprintCount} credential
                        fingerprints
                      </small>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={d.storeFingerprints !== false}
                          onChange={(e) =>
                            save({
                              ...d,
                              storeFingerprints: e.target.checked,
                            })
                          }
                        />
                        Save local credential fingerprints during folder scans
                      </label>
                    </div>
                  )}
                  {btn(
                    Layers,
                    demo ? "Open my workspace" : "Explore sample data",
                    "Switch without mixing your data",
                    () => {
                      setDemo(!demo);
                      go("Map");
                      select("");
                      close();
                    },
                  )}
                  {!demo && fingerprintCount > 0 &&
                    btn(
                      ShieldCheck,
                      "Remove credential fingerprints",
                      "Clear saved matching hashes while keeping service links",
                      () => {
                        save(stripFingerprints(d));
                        notice("Removed saved credential fingerprints.");
                      },
                    )}
                  {!demo && d.history.length > 0 &&
                    btn(
                      FileText,
                      "Clear scan history",
                      "Keep projects and reviewed bills",
                      () => {
                        save({ ...d, history: [] });
                        notice("Cleared scan history.");
                      },
                    )}
                  {!demo &&
                    btn(
                      Trash2,
                      "Clear local records",
                      "Leaves original projects and emails alone",
                      () => open("Clear workspace"),
                    )}
                </>
              )}
              {modal === "Remove bill" && (
                <>
                  <p>
                    Remove this bill from your workspace? This will not cancel
                    your subscription.
                  </p>
                  <button className="danger" onClick={dropBill}>
                    Remove bill
                  </button>
                </>
              )}
              {modal === "Disconnect inbox" && (
                <>
                  <p>
                    Stop checking {form.email} and remove the saved connection
                    from this device? Imported bills stay in your workspace. You
                    can also revoke access in your provider’s account settings.
                  </p>
                  <button
                    className="danger"
                    onClick={() => action("disconnect", form.id)}
                  >
                    Disconnect inbox
                  </button>
                </>
              )}
              {modal === "Disconnect service" && (
                <>
                  <p>
                    {form.authType === "folder"
                      ? `Stop syncing folder "${form.label || form.folderPath}"? Imported projects stay in your workspace.`
                      : `Stop syncing ${form.source}${form.email ? " (" + form.email + ")" : ""} and remove the saved connection from this device? Imported projects stay in your workspace.`}
                  </p>
                  <button
                    className="danger"
                    onClick={() => serviceAction("disconnect", form.id)}
                  >
                    {form.authType === "folder"
                      ? "Remove folder sync"
                      : "Disconnect service"}
                  </button>
                </>
              )}
              {modal === "Clear workspace" && (
                <>
                  <p>
                    Disconnect inboxes and erase all projects, bills and history
                    in StackAtlas? This cannot be undone.
                  </p>
                  <button
                    className="danger"
                    onClick={async () => {
                      if ((await api.clear(empty())) !== true)
                        return error("Could not clear your workspace.");
                      setReal(empty());
                      close();
                      go("Map");
                    }}
                  >
                    Erase local records
                  </button>
                </>
              )}
              {form.inspect && form.name && (() => {
                const sa = serviceAccounts(p, form.name, d);
                const manualLinkAccount =
                  p.links.find((l) => l.name === form.name && l.account)
                    ?.account || "";
                const knownAccounts = unique(
                  [
                    ...(inbox?.accounts || []).map((a) => a.email),
                    ...d.bills.map((b) => b.email),
                    ...ps.map((q) => q.email),
                    ...ps.flatMap((q) => q.links.map((l) => l.account)),
                  ].filter(Boolean),
                );
                return (
                  <>
                    <p className="modalEntityTitle">{form.name}</p>
                    <p>
                      Projects connected to {form.name}. Shared services can use
                      separate accounts.
                    </p>
                    <div className="accountEditor">
                      <h3>Orchestrated by account</h3>
                      <small>
                        {sa.accounts.length
                          ? sa.accounts.join(", ")
                          : sa.hint
                            ? sa.hint + " (suggested from bill)"
                            : "Not assigned yet"}
                      </small>
                      {knownAccounts.length > 0 && (
                        <ToggleChipGroup
                          label="Known accounts"
                          className="chips"
                          items={knownAccounts.map((acct) => ({
                            key: acct,
                            pressed: sa.accounts.includes(acct),
                            onClick: () =>
                              save(setServiceAccount(d, p.id, form.name, acct)),
                            content: acct,
                          }))}
                        />
                      )}
                      <form
                        className="customService"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = serviceAcctInput.trim();
                          if (!val) return;
                          save(setServiceAccount(d, p.id, form.name, val));
                          setServiceAcctInput("");
                        }}
                      >
                        <FormField
                          label="Service account"
                          hideLabel
                          fieldKey="serviceAccount"
                          hint="Format: email@company.com or @org"
                        >
                          {(controlProps) => (
                            <input
                              {...controlProps}
                              ref={serviceAcctRef}
                              placeholder="email@company.com or @org"
                              value={serviceAcctInput}
                              onChange={(e) =>
                                setServiceAcctInput(e.target.value)
                              }
                            />
                          )}
                        </FormField>
                        <button type="submit" className="white">
                          Save
                        </button>
                        {manualLinkAccount && (
                          <button
                            type="button"
                            className="white"
                            onClick={() => {
                              save(setServiceAccount(d, p.id, form.name, ""));
                              setServiceAcctInput("");
                              serviceAcctRef.current?.focus();
                            }}
                          >
                            Clear
                          </button>
                        )}
                      </form>
                    </div>
                    {ps
                      .filter((q) => services(q, d).includes(form.name))
                      .map((q) => {
                        const match = p.links.some(
                          (a) =>
                            a.name === form.name &&
                            a.tag &&
                            q.links.some((l) => l.tag === a.tag),
                        );
                        const qAccts = serviceAccounts(q, form.name, d).accounts;
                        return (
                          <button
                            className="row"
                            key={q.id}
                            onClick={() => pick(q)}
                          >
                            <ProjectIcon i={ps.indexOf(q)} p={q} />
                            <span>
                              {q.name}
                              <small>
                                {q === p
                                  ? "Selected project"
                                  : match
                                    ? "Matching credential detected"
                                    : "Same service · key unconfirmed"}
                                {qAccts.length
                                  ? " · " + qAccts.join(", ")
                                  : ""}
                              </small>
                            </span>
                            <ChevronRight />
                          </button>
                        );
                      })}
                    <h3>Before cancelling</h3>
                    <p>
                      Check each linked app. A local match cannot confirm live
                      use. Other projects may be missing.
                    </p>
                    {d.bills
                      .filter((b) => b.provider === form.name)
                      .map((b) => (
                        <button
                          className="row"
                          key={b.id}
                          onClick={() => bill(b)}
                        >
                          <Mail />
                          <span>
                            {b.email || "Bill"}
                            <small>
                              {b.approved ? b.period : "Review required"}
                              {b.projectIds.includes(p.id)
                                ? " · Linked here"
                                : " · Not linked here"}
                              {b.amount == null ? " · Amount unknown" : ""}
                            </small>
                          </span>
                          {b.amount != null && money(b.amount, b.currency)}
                          <ChevronRight />
                        </button>
                      ))}
                    {btn(Plus, "Add bill", "Link a cost to this service", () =>
                      bill(null, form.name, p.id),
                    )}
                  </>
                );
              })()}
              {form.inspect && !form.name && (
                <>
                  <p className="modalEntityTitle">{p.name}</p>
                  <p>{p.email || "No project email assigned"}</p>
                  <h3>Billing inboxes</h3>
                  {unique(
                    d.bills
                      .filter((b) => b.projectIds.includes(p.id) && b.email)
                      .map((b) => b.email),
                  ).join(", ") || "No billing emails linked."}
                  <h3>What if I close this project?</h3>
                  <p>
                    {money(total(d, p, undefined, true))} per month in bills
                    linked only to this project. Check the subscriptions before
                    counting this as savings.
                  </p>
                  <p>Also connected elsewhere</p>
                  {services(p, d)
                    .filter((n) =>
                      ps.some((q) => q !== p && services(q, d).includes(n)),
                    )
                    .join(", ") || "No other matches found."}
                  {btn(
                    PenLine,
                    "Edit project",
                    "Manage services and email",
                    () => project(p),
                  )}
                  {ps.length > 1 &&
                    btn(
                      Link2,
                      "Merge into another project",
                      "Combine duplicate entries and move linked bills",
                      () =>
                        open("Merge project", {
                          sourceId: p.id,
                          targetId: ps.find((q) => q.id !== p.id).id,
                        }),
                    )}
                  {btn(
                    Trash2,
                    "Remove from map",
                    "Your files and bills will stay in place",
                    () => open("Remove project"),
                  )}
                </>
              )}
              {modal === "Remove project" && (
                <>
                  <p>
                    Remove {p.name} and unlink its bills? This does not cancel
                    any services.
                  </p>
                  <button
                    className="danger"
                    onClick={() => {
                      save({
                        ...d,
                        projects: ps.filter((q) => q !== p),
                        bills: d.bills.map((b) => ({
                          ...b,
                          projectIds: b.projectIds.filter((x) => x !== p.id),
                        })),
                      });
                      close();
                    }}
                  >
                    Remove from map
                  </button>
                </>
              )}
              <form ref={modalFormRef} onSubmit={submit} noValidate>
                {modal === "Budget" && (
                  <>
                    {field("Monthly budget", "budget", "number")}
                    {dropdown("Display currency", "currency", currencies)}
                    <p>
                      Alerts are visual only. Other currencies are excluded.
                      Provider spending limits stay unchanged.
                    </p>
                    {submitBtn("Save budget")}
                  </>
                )}
                {modal === "Merge project" && (
                  <>
                    <p>
                      Combine{" "}
                      <strong>
                        {ps.find((q) => q.id === form.sourceId)?.name}
                      </strong>{" "}
                      into another project. Linked services and bills move to
                      the destination project.
                    </p>
                    <FormField
                      label="Keep this project"
                      fieldKey="targetId"
                      required
                      error={fieldErrors.targetId}
                    >
                      {(controlProps) => (
                        <select
                          {...controlProps}
                          value={form.targetId || ""}
                          onChange={(e) => update({ targetId: e.target.value })}
                        >
                          {ps
                            .filter((q) => q.id !== form.sourceId)
                            .map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.name}
                              </option>
                            ))}
                        </select>
                      )}
                    </FormField>
                    {submitBtn("Merge projects")}
                  </>
                )}
                {["New project", "Edit project"].includes(modal) && (
                  <>
                    {field(
                      "Project name",
                      "name",
                      "text",
                      true,
                      "My first app",
                    )}
                    {field("Main email (optional)", "email", "email")}
                    <FieldGroup legend="Project icon" className="iconPicker">
                      <div className="iconPickerTop">
                        <ProjectIcon
                          i={Math.max(
                            0,
                            ps.findIndex((q) => q.id === form.id),
                          )}
                          p={form}
                          big
                        />
                        <div className="resultActions">
                          <input
                            ref={iconFileRef}
                            type="file"
                            hidden
                            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              error("");
                              if (
                                file.type === "image/svg+xml" ||
                                /\.svg$/i.test(file.name) ||
                                /icon/i.test(file.type) ||
                                /\.ico$/i.test(file.name)
                              ) {
                                if (file.size > 49152) {
                                  return error("", {
                                    icon: "Icon file must be 48 KB or smaller.",
                                  });
                                }
                                const reader = new FileReader();
                                reader.onload = () => {
                                  const dataUrl = String(reader.result || "");
                                  if (!SAFE_ICON_RE.test(dataUrl)) {
                                    return error("", {
                                      icon: "Unsupported icon format.",
                                    });
                                  }
                                  update({ icon: dataUrl, iconManual: true });
                                };
                                reader.onerror = () =>
                                  error("", {
                                    icon: "Could not read icon file.",
                                  });
                                reader.readAsDataURL(file);
                                return;
                              }
                              const reader = new FileReader();
                              reader.onload = () => {
                                const img = new Image();
                                img.onload = () => {
                                  const canvas =
                                    document.createElement("canvas");
                                  canvas.width = 128;
                                  canvas.height = 128;
                                  const ctx = canvas.getContext("2d");
                                  const scale = Math.min(
                                    128 / img.width,
                                    128 / img.height,
                                  );
                                  const w = img.width * scale;
                                  const h = img.height * scale;
                                  ctx.drawImage(
                                    img,
                                    (128 - w) / 2,
                                    (128 - h) / 2,
                                    w,
                                    h,
                                  );
                                  update({
                                    icon: canvas.toDataURL("image/png"),
                                    iconManual: true,
                                  });
                                };
                                img.onerror = () =>
                                  error("", {
                                    icon: "Could not decode that image file.",
                                  });
                                img.src = String(reader.result || "");
                              };
                              reader.onerror = () =>
                                error("", {
                                  icon: "Could not read icon file.",
                                });
                              reader.readAsDataURL(file);
                            }}
                          />
                          <button
                            type="button"
                            className="white"
                            data-field="icon"
                            aria-describedby={uploadHintId}
                            onClick={() => iconFileRef.current?.click()}
                          >
                            <Upload size={14} aria-hidden="true" />
                            Upload icon
                          </button>
                          {form.icon && (
                            <button
                              type="button"
                              className="white"
                              onClick={() =>
                                update({ icon: "", iconManual: false })
                              }
                            >
                              Remove image
                            </button>
                          )}
                        </div>
                      </div>
                      <small id={uploadHintId} className="fieldHint">
                        PNG, JPEG, WebP, SVG, or ICO. SVG and ICO files must be
                        48 KB or smaller.
                      </small>
                      {fieldErrors.icon && (
                        <small className="fieldError">{fieldErrors.icon}</small>
                      )}
                      <ToggleChipGroup
                        label="Project icon presets"
                        className="iconPresets"
                        items={Object.entries(iconPresets).map(([key, Icon]) => ({
                          key,
                          ariaLabel: "Icon " + key,
                          pressed: !form.icon && form.iconPreset === key,
                          onClick: () =>
                            update({
                              icon: "",
                              iconManual: false,
                              iconPreset: key,
                            }),
                          content: <Icon size={16} aria-hidden="true" />,
                        }))}
                      />
                      <ColorSwatchPicker
                        label="Project icon colors"
                        selectedHex={form.iconColor}
                        disabled={Boolean(form.icon)}
                        onSelect={(hex) =>
                          update({
                            icon: "",
                            iconManual: false,
                            iconColor: hex,
                          })
                        }
                      />
                    </FieldGroup>
                    <FieldGroup legend="Services">
                      <div className="chips" ref={serviceChipsRef}>
                        {unique(form.links.map((l) => l.name)).map((n, idx, arr) => (
                          <RemovableChip
                            key={n}
                            label={n}
                            onRemove={() => {
                              update({
                                links: form.links.filter((l) => l.name !== n),
                              });
                              scheduleFocus(() => {
                                const buttons =
                                  serviceChipsRef.current?.querySelectorAll(
                                    "button",
                                  );
                                if (buttons && buttons.length > 0) {
                                  const nextIdx = Math.min(
                                    idx,
                                    buttons.length - 1,
                                  );
                                  return buttons[nextIdx];
                                }
                                return linkServiceRef.current;
                              });
                            }}
                          />
                        ))}
                      </div>
                      <select
                        ref={linkServiceRef}
                        aria-label="Link service"
                        value=""
                        onChange={(e) =>
                          update({
                            links: [
                              ...form.links,
                              { name: e.target.value, manual: true },
                            ],
                          })
                        }
                      >
                        <option value="" disabled>
                          Choose a service
                        </option>
                        {cfg.names
                          .filter((n) => !form.links.some((l) => l.name === n))
                          .sort()
                          .map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                      </select>
                      <div className="customService">
                        <FormField
                          label="Add another service"
                          hideLabel
                          fieldKey="customService"
                        >
                          {(controlProps) => (
                            <input
                              {...controlProps}
                              ref={customServiceRef}
                              type="text"
                              maxLength={80}
                              placeholder="Add another service"
                              autoComplete="off"
                              value={customService}
                              onChange={(e) => setCustomService(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  addCustomService();
                                }
                              }}
                            />
                          )}
                        </FormField>
                        <button
                          type="button"
                          className="white"
                          disabled={!customService.trim()}
                          onClick={addCustomService}
                        >
                          Add
                        </button>
                      </div>
                    </FieldGroup>
                    <p>
                      Services linked through bills can be changed in Bills.
                    </p>
                    {submitBtn("Save project")}
                  </>
                )}
                {["Review activity", "Add bill"].includes(modal) && (
                  <>
                    <FormField
                      label="Activity type"
                      fieldKey="kind"
                      error={fieldErrors.kind}
                    >
                      {(controlProps) => (
                        <select
                          {...controlProps}
                          value={activity(form)}
                          onChange={(e) => {
                            const kind = e.target.value;
                            update({
                              kind,
                              period:
                                kind === "subscription" ? "month" : "once",
                            });
                          }}
                        >
                          {Object.entries(types).map(([k, v]) => (
                            <option value={k} key={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      )}
                    </FormField>
                    {nonbill(form) && (
                      <p>
                        {form.kind === "signup"
                          ? "A welcome message suggests an account exists."
                          : form.kind === "trial"
                            ? "A trial may renew later. Check its terms in your original email."
                            : "This is a service notice."}{" "}
                        Saving this item will not change your budget.
                      </p>
                    )}
                    {!nonbill(form) && form.approved === false && (
                      <p>
                        Check the amount, currency and frequency against your
                        receipt. Ignore repeat messages for the same plan.
                      </p>
                    )}
                    {hasDuplicatePlanWarning && (
                      <p className="alertText">
                        A recurring plan for {form.provider} is already linked
                        to this inbox. If this is another receipt for that plan,
                        choose Ignore message to avoid counting it twice.
                      </p>
                    )}
                    {serviceInput}
                    {field("Billing email", "email", "email")}
                    {!nonbill(form) && (
                      <>
                        <div className="pair">
                          {field("Amount", "amount", "number", true)}
                          {dropdown(
                            "Currency",
                            "currency",
                            unique(
                              [form.currency, ...currencies].filter(Boolean),
                            ),
                          )}
                        </div>
                        {form.currency && form.currency !== d.currency && (
                          <p>
                            Bills in {form.currency} are excluded from your{" "}
                            {d.currency} monthly budget.
                          </p>
                        )}
                        <FormField
                          label="How often?"
                          fieldKey="period"
                          error={fieldErrors.period}
                        >
                          {(controlProps) => (
                            <select
                              {...controlProps}
                              value={form.period}
                              onChange={(e) =>
                                update({
                                  period: e.target.value,
                                  kind:
                                    e.target.value === "once"
                                      ? "purchase"
                                      : "subscription",
                                })
                              }
                            >
                              {form.kind === "subscription" &&
                              form.period === "once" ? (
                                <option value="once" disabled>
                                  Choose frequency
                                </option>
                              ) : (
                                <option value="once">One time</option>
                              )}
                              <option value="month">Monthly</option>
                              <option value="year">Yearly</option>
                            </select>
                          )}
                        </FormField>
                      </>
                    )}
                    <FieldGroup legend="Linked projects">
                      {!ps.length && <p>You can link projects later.</p>}
                      {ps.map((q) => (
                        <label className="check" key={q.id}>
                          <input
                            type="checkbox"
                            checked={form.projectIds.includes(q.id)}
                            onChange={(e) =>
                              update({
                                projectIds: e.target.checked
                                  ? [...form.projectIds, q.id]
                                  : form.projectIds.filter((x) => x !== q.id),
                              })
                            }
                          />
                          {q.name}
                          {suggest(form, ps).includes(q) && (
                            <small>
                              {q.email && q.email === form.email
                                ? "Service and email match"
                                : "Service match"}
                            </small>
                          )}
                        </label>
                      ))}
                    </FieldGroup>
                    {submitBtn(nonbill(form) ? "Save activity" : "Save bill")}
                    {modal === "Review activity" && (
                      <button
                        type="button"
                        className="danger"
                        onClick={() =>
                          form.approved ? open("Remove bill", form) : dropBill()
                        }
                      >
                        {form.approved ? "Remove record" : "Ignore message"}
                      </button>
                    )}
                  </>
                )}
                {modal === "Scan email" && (
                  <>
                    {btn(
                      RefreshCcw,
                      "Connect an inbox",
                      "Automatic sync with browser sign in",
                      () => goWithFocus("Connections"),
                    )}
                    {dropdown("Email source", "source", [
                      "Files",

                      ...cfg.hosts,
                    ])}
                    {files ? (
                      <p>
                        Choose exported messages from any provider, including
                        Gmail and Outlook. Leave the address blank to use each
                        recipient. Files up to 80 MB. Only recognized account
                        and billing messages are listed.
                      </p>
                    ) : (
                      <div className="guideBox">
                        {form.source === "Gmail" ? (
                          <>
                            <div className="guideTitle">
                              <Logo name="Gmail" plain />
                              <strong>
                                Connect Gmail free with an App Password
                              </strong>
                            </div>
                            <ol>
                              <li>
                                Make sure <strong>2-Step Verification</strong> is
                                turned on in your Google Account.
                              </li>
                              <li>
                                Click <strong>Open Google App Passwords</strong>,
                                create an app password named{" "}
                                <code>StackAtlas</code>, and copy the 16-letter
                                code.
                              </li>
                              <li>
                                Paste it below (spaces are ignored). When
                                saved, it stays encrypted in your device
                                keychain for automatic hourly sync; otherwise it
                                is discarded right after the scan.
                              </li>
                            </ol>
                          </>
                        ) : (
                          <>
                            <div className="guideTitle">
                              <Logo name={form.source} plain />
                              <strong>
                                Use an app-specific password for {form.source}
                              </strong>
                            </div>
                            <ol>
                              <li>
                                Generate an app password in your {form.source}{" "}
                                security settings (never enter your normal
                                password).
                              </li>
                              <li>
                                Paste it below. StackAtlas opens the inbox in
                                read-only mode, checks the latest 1,000 headers
                                (up to 100 matching messages), and encrypts it
                                locally only if you keep hourly sync checked.
                              </li>
                            </ol>
                          </>
                        )}
                        <button
                          type="button"
                          className="white"
                          onClick={async () => {
                            const res = await api.guide(form.source);
                            if (res?.error)
                              notice(
                                "Could not open the provider guide in your browser.",
                              );
                          }}
                        >
                          {form.source === "Gmail"
                            ? "Open Google App Passwords"
                            : "Open " + form.source + " App Passwords"}
                          <ArrowUpRight />
                        </button>
                      </div>
                    )}
                    {field(
                      files ? "Override recipient (optional)" : "Email address",
                      "email",
                      "email",
                      !files,
                    )}
                    {!files && field("App password", "token", "password", true)}
                    {!files && inbox.secure && (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={form.remember !== false}
                          onChange={(e) =>
                            update({ remember: e.target.checked })
                          }
                        />
                        Save encrypted on this device for automatic hourly sync
                      </label>
                    )}
                    <p>
                      {!files && form.remember !== false && inbox.secure
                        ? "Encrypted locally in your device keychain. Disconnect anytime in Connections. Message bodies are never stored."
                        : "We keep bill details locally. Message bodies and passwords are discarded."}
                    </p>
                    {submitBtn(
                      files
                        ? "Choose files"
                        : form.remember !== false && inbox.secure
                          ? "Connect & sync inbox"
                          : "Scan inbox once",
                    )}
                  </>
                )}
                {modal === "Import cloud projects" && (
                  <>
                    <div className="guideBox">
                      <div className="guideTitle">
                        <Logo name={form.source || "GitHub"} plain />
                        <strong>Import from {form.source || "GitHub"}</strong>
                      </div>
                      <p style={{ margin: "6px 0 10px", fontSize: 13 }}>
                        {cloudTokenHints[form.source || "GitHub"] ||
                          "Import the first page of project names with a read-only token. Discarded immediately after import."}
                      </p>
                      <button
                        type="button"
                        className="white"
                        onClick={async () => {
                          const src = form.source || "GitHub";
                          const res = await api.guide(src + "Token");
                          if (res?.error)
                            notice(
                              "Could not open the provider token page in your browser.",
                            );
                        }}
                      >
                        Open {form.source || "GitHub"} tokens
                        <ArrowUpRight />
                      </button>
                    </div>
                    {dropdown("Provider", "source", cfg.clouds)}
                    {field("Account email", "email", "email", true)}
                    {field(
                      form.source === "OpenAI"
                        ? "Organization admin key"
                        : "Access token",
                      "token",
                      "password",
                      true,
                    )}
                    {servicesState.secure && (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={form.remember !== false}
                          onChange={(e) =>
                            update({ remember: e.target.checked })
                          }
                        />
                        Save encrypted on this device for automatic hourly sync
                      </label>
                    )}
                    {submitBtn(
                      form.remember !== false && servicesState.secure
                        ? "Connect & sync"
                        : "Import projects",
                    )}
                  </>
                )}
              </form>
            </>
          )}
        </Dialog>
      )}
      {msg && <div className="notice">{msg}</div>}
    </>
  );
}
api
  .load()
  .then((cfg) =>
    createRoot(document.getElementById("root")).render(
      cfg.error ? (
        <p role="alert">
          Unable to read your workspace. Check local file permissions.
        </p>
      ) : (
        <LiveAnnouncerProvider>
          <App cfg={cfg} />
        </LiveAnnouncerProvider>
      ),
    ),
  );
