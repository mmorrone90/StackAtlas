import React, { useState, useEffect, useRef } from "react";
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
const api = window.atlas;
const pages = {
  Map: Network,
  Projects: Boxes,
  Bills: ReceiptText,
  Connections: Plug,
};
const colors = ["#08604c", "#7962ae", "#c46b42", "#386a9d", "#ae5271"];
const iconColors = [
  "#08604c",
  "#7962ae",
  "#c46b42",
  "#386a9d",
  "#ae5271",
  "#2563eb",
  "#b45309",
  "#374151",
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
function Dialog({ title, close, children }) {
  const dialog = useRef();
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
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
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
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
        <span>
          <Network /> Project map
        </span>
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
                stroke={shared ? "#519f85" : "#a5bdb1"}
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
                {shared && <Link2 size={14} />}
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
          <button onClick={() => setZoom(1)} title="Reset zoom">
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
  const [address, enter] = useState(""),
    [found, detect] = useState(null),
    [category, choose] = useState("");
  const lookup = useRef(0);
  async function findProvider(e) {
    e.preventDefault();
    const n = ++lookup.current;
    detect({ checking: true });
    const result = await api.detect(address.trim());
    if (n === lookup.current) detect(result);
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
    [err, error] = useState("");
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
  const update = (patch) => set({ ...form, ...patch });
  function open(name, obj = {}) {
    error("");
    set(obj);
    show(name);
  }
  function close() {
    if (!busy) {
      show("");
      set({});
    }
  }
  function notice(s) {
    tell(s);
    clearTimeout(window.note);
    window.note = setTimeout(() => tell(""), 5200);
  }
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
    close();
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
  ) => (
    <label>
      {label}
      <input
        required={required}
        type={type}
        value={form[key] ?? ""}
        min={type === "number" ? 0 : undefined}
        step="any"
        maxLength={type === "password" ? 4096 : 140}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </label>
  );
  const dropdown = (label, key, opts) => (
    <label>
      {label}
      <select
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
    </label>
  );

  async function action(action, key) {
    const reply = await api.account({ action, key });
    if (reply?.error) notice("Could not update the inbox. Please try again.");
    else if (action === "disconnect") close();
  }
  async function serviceAction(action, key) {
    const reply = await api.serviceAction({ action, key });
    if (reply?.error) notice("Could not update the service. Please try again.");
    else if (action === "disconnect") close();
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
      <form onSubmit={findProvider} className="lookup">
        <label>
          Email address
          <input
            required
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={address}
            onChange={(e) => {
              lookup.current++;
              enter(e.target.value);
              detect(null);
            }}
          />
        </label>
        <button
          className="primary"
          disabled={found?.checking || inbox.connecting}
        >
          {found?.checking ? "Checking…" : "Find provider"}
          <ArrowRight />
        </button>
      </form>
      <small>Only the domain after @ is used for the mail lookup.</small>
      {found && !found.checking ? (
        <div className="result" role="status">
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
        <h3>Automatic billing sync</h3>
        {!demo && inbox.accounts.length > 0 && (
          <button
            type="button"
            className="white"
            disabled={inbox.accounts.every(
              (a) => a.paused || a.running || ["reconnect", "denied", "no_mail"].includes(a.issue),
            )}
            onClick={() => action("syncAll")}
          >
            <RefreshCcw />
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
        <p role="alert">
          Secure storage is unavailable. Unlock your system keychain (Keychain
          Access on macOS, Credential Manager on Windows, or Secret Service on
          Linux) and restart StackAtlas. You can still import email files.
        </p>
      )}
      {inbox.connecting && (
        <div className="row" role="status">
          <LoaderCircle className="spin" />
          Finish signing in in your browser.
          <button onClick={() => action("cancel")}>Cancel</button>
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
            {["reconnect", "denied"].includes(a.issue) ? (
              <button
                disabled={
                  a.kind === "imap"
                    ? !inbox.secure
                    : inbox.connecting || !inbox.enabled.includes(a.source)
                }
                onClick={() =>
                  a.kind === "imap"
                    ? open("Scan email", {
                        source: a.source,
                        email: a.email,
                        remember: true,
                      })
                    : connect(a.source, a.email)
                }
              >
                Reconnect
              </button>
            ) : a.issue === "no_mail" ? (
              <button
                onClick={() =>
                  open("Scan email", { source: "Files", email: a.email })
                }
              >
                Import files
              </button>
            ) : (
              <>
                <button
                  disabled={a.running || a.paused}
                  onClick={() => action("sync", a.id)}
                >
                  Sync now
                </button>
                {a.kind !== "imap" && (
                  <button
                    disabled={a.running || a.paused}
                    onClick={() => action("rescan", a.id)}
                  >
                    Re-scan 90d
                  </button>
                )}
              </>
            )}
            <button disabled={a.running} onClick={() => action("pause", a.id)}>
              {a.paused ? "Resume" : "Pause"}
            </button>
            <button onClick={() => open("Disconnect inbox", a)}>
              Disconnect
            </button>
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
        <h3 style={{ margin: 0 }}>Connect your services</h3>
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
            {["reconnect", "denied"].includes(s.issue) ? (
              <button
                onClick={() =>
                  s.authType === "github_device"
                    ? startGitHub()
                    : s.authType === "oauth"
                      ? connectCloudService(s.source)
                      : open("Import cloud projects", {
                          source: s.source,
                          email: s.email,
                          remember: true,
                        })
                }
              >
                Reconnect
              </button>
            ) : (
              <button
                disabled={s.running || s.paused}
                onClick={() => serviceAction("sync", s.id)}
              >
                Sync now
              </button>
            )}
            <button
              disabled={s.running}
              onClick={() => serviceAction("pause", s.id)}
            >
              {s.paused ? "Resume" : "Pause"}
            </button>
            <button onClick={() => open("Disconnect service", s)}>
              Disconnect
            </button>
          </div>
        ))}
      {cfg.github?.enabled && ghNeedsInstall && (
        <div className="result" role="status" style={{ marginTop: 14 }}>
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
        <div className="deviceBox" role="status">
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
        <div className="row" role="status">
          <LoaderCircle className="spin" />
          Importing repositories and detecting services from GitHub…
        </div>
      )}
      {cloudBusy && (
        <div className="row" role="status">
          <LoaderCircle className="spin" />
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
          () => {
            close();
            go("Connections");
          },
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
    if (modal === "Scan email" || modal === "Import cloud projects")
      return run(modal === "Scan email" ? "mail" : "cloud");
    if (modal === "Budget") {
      save({ ...d, budget: Number(form.budget), currency: form.currency });
    }
    if (modal === "Merge project") {
      if (!form.targetId || form.targetId === form.sourceId)
        return error("Choose another project to merge into.");
      const next = mergeProjects(d, form.targetId, form.sourceId);
      save(next);
      select(form.targetId);
      notice("Merged projects and updated linked bills.");
    }
    if (["Edit project", "New project"].includes(modal)) {
      if (!form.name.trim()) return error("Enter a name.");
      save({
        ...d,
        projects: [
          ...ps.filter((x) => x.id !== form.id),
          { ...form, name: form.name.trim() },
        ],
      });
      pick(form);
    }
    if (["Review activity", "Add bill"].includes(modal)) {
      if (!nonbill(form) && !Number.isFinite(Number(form.amount)))
        return error("Enter a valid amount.");
      if (form.kind === "subscription" && form.period === "once")
        return error("Choose monthly or yearly, or change the activity type.");
      if (!form.provider.trim()) return error("Choose or enter a service.");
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
    <label>
      Service
      <input
        list="names"
        required
        value={form.provider || ""}
        placeholder="Type a service name"
        onChange={(e) => update({ provider: e.target.value })}
      />
    </label>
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
  return (
    <>
      <datalist id="names">
        {cfg.names.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </datalist>
      <nav>
        <div className="brand">
          <img src="docs/mark.svg" />
          StackAtlas
        </div>
        {Object.entries(pages).map(([name, Icon]) => (
          <button
            key={name}
            className={page === name ? "active" : ""}
            onClick={() => go(name)}
          >
            <Icon />
            {name}
            {name === "Bills" && pending.length > 0 && (
              <em>{pending.length}</em>
            )}
          </button>
        ))}
        <div className="grow" />
        <button
          className="white navHelp"
          aria-label="How StackAtlas works"
          title="How it works"
          onClick={() => open("How StackAtlas works")}
        >
          <CircleHelp />
          How it works
        </button>
        <button
          className="primary"
          onClick={() => (demo ? start() : open("Add to workspace"))}
        >
          <Plus />
          {demo ? "Get started" : "Add"}
        </button>
      </nav>
      <main>
        <aside>
          <div className="sideTitle">
            <h3>My projects</h3>
            <button
              aria-label="New project"
              onClick={() => (demo ? start() : project())}
            >
              <Plus />
            </button>
          </div>
          {ps.length > 0 && (
            <div className="sideSearch">
              <Search size={14} aria-hidden="true" />
              <input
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
                  onClick={() => setProjectQuery("")}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}
          <div className="projects">
            {filteredProjects.map((x) => (
              <button
                key={x.id}
                className={
                  "project " + (page === "Map" && p === x ? "current" : "")
                }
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
          <button className="budget" onClick={budgetBtn}>
            <header>
              <span>
                <Wallet />
                Monthly budget
              </span>
              <Settings2 />
            </header>
            <strong>{money(monthly)}</strong>
            <small>
              {d.budget ? " of " + money(d.budget) : " · Set a limit"}
            </small>
            <progress value={monthly} max={d.budget || monthly || 1} />
            <small>
              {d.budget
                ? money(Math.abs(d.budget - monthly)) +
                  (monthly > d.budget ? " over budget" : " left")
                : "Based on reviewed bills"}
            </small>
          </button>
          <button className="local" onClick={() => open("Your workspace")}>
            <ShieldCheck />
            {demo ? "Example workspace" : "Stored on this device"}
            <ChevronDown />
          </button>
        </aside>
        <article>
          {demo && (
            <div className="demo">
              <Info />
              You’re exploring sample data.{" "}
              <button onClick={() => open("How StackAtlas works")}>
                How it works
              </button>
              <button onClick={start}>
                Use my projects <ArrowRight />
              </button>
            </div>
          )}
          {page === "Map" && p ? (
            <MapView
              key={p.id + services(p, d).join()}
              {...{ p, d, i, money, inspect }}
              pendingCount={pending.length}
              openBills={() => go("Bills")}
              edit={() => project(p)}
              add={() => bill(null, null, p.id)}
            />
          ) : (
            <div className="content">
              {page === "Map" && (
                <>
                  <header>
                    <h1>Map your first project</h1>
                    <button
                      type="button"
                      className="white"
                      onClick={() => open("How StackAtlas works")}
                    >
                      <CircleHelp />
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
                      <h3>Services found in your emails</h3>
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
                        onClick={() => go("Bills")}
                      >
                        Review {d.bills.length} items in Bills
                        <ArrowRight />
                      </button>
                    </div>
                  )}
                  {addOptions}
                </>
              )}
              {page === "Projects" && (
                <>
                  <header>
                    <h1>Projects</h1>
                    <button
                      className="white"
                      onClick={() => (demo ? start() : project())}
                    >
                      <Plus />
                      New project
                    </button>
                  </header>
                  <p>
                    Monthly totals divide shared bills equally across linked
                    projects.
                  </p>
                  {duplicateGroups.length > 0 && (
                    <div className="result" role="status">
                      <span>
                        <strong>Possible duplicate projects found</strong>
                        <small>
                          {duplicateGroups
                            .map((g) => g.map((x) => x.name).join(" / "))
                            .join(" · ")}
                        </small>
                      </span>
                      <button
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
                          onClick={() => setProjectQuery("")}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  )}
                  {filteredProjects.map((x) => (
                    <button className="row" key={x.id} onClick={() => pick(x)}>
                      <ProjectIcon i={ps.indexOf(x)} p={x} />
                      <span>
                        <strong>{x.name}</strong>
                        <small>
                          {x.email || "No email assigned"} ·{" "}
                          {services(x, d).length} services
                        </small>
                      </span>
                      <b>{projectCost(x)}</b>
                      <ChevronRight />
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
                    <h1>Bills and activity</h1>
                    <button className="white" onClick={() => bill()}>
                      <Plus />
                      Add bill
                    </button>
                  </header>
                  <p>
                    {money(monthly)} monthly in {d.currency}. Only reviewed
                    recurring bills in this currency count. Yearly bills are
                    divided by 12.
                  </p>
                  <div className="chips categories">
                    {Object.entries({ all: "All activity", ...types }).map(
                      ([key, label]) => {
                        const code = key === "all" ? "" : key;
                        return (
                          <button
                            key={key}
                            className={category === code ? "active" : "white"}
                            onClick={() => choose(code)}
                          >
                            {label} ·{" "}
                            {
                              inScope.filter(
                                (b) => !code || activity(b) === code,
                              ).length
                            }
                          </button>
                        );
                      },
                    )}
                  </div>
                  {emails.length > 0 && (
                    <div className="chips">
                      <button
                        className={!filter ? "active" : "white"}
                        onClick={() => filterBy("")}
                      >
                        All inboxes
                      </button>
                      {emails.map((email) => (
                        <button
                          key={email}
                          onClick={() => filterBy(email)}
                          className={filter === email ? "active" : "white"}
                        >
                          <Mail />
                          {email} ·{" "}
                          {money(
                            total({
                              ...d,
                              bills: d.bills.filter((b) => b.email === email),
                            }),
                          )}
                        </button>
                      ))}
                      {groups.length > 0 && (
                        <button
                          className={grouped ? "active" : "white"}
                          onClick={() => setGrouped(!grouped)}
                        >
                          Group renewals · {groups.length}
                        </button>
                      )}
                    </div>
                  )}
                  {!emails.length && groups.length > 0 && (
                    <div className="chips">
                      <button
                        className={grouped ? "active" : "white"}
                        onClick={() => setGrouped(!grouped)}
                      >
                        Group renewals · {groups.length}
                      </button>
                    </div>
                  )}
                  {btn(
                    Mail,
                    "Connect another inbox",
                    "Keep billing emails together automatically",
                    () => go("Connections"),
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
                    <h1>Connections</h1>
                    {!demo &&
                      (inbox.accounts.length > 0 ||
                        servicesState.accounts.length > 0) && (
                        <button
                          type="button"
                          className="primary"
                          disabled={!canSyncAnything}
                          onClick={() => {
                            Promise.all([
                              action("syncAll"),
                              serviceAction("syncAll"),
                            ]);
                            notice(
                              "Syncing all connected inboxes, services, and folders…",
                            );
                          }}
                        >
                          <RefreshCcw />
                          Sync everything
                        </button>
                      )}
                  </header>
                  {accountPanel}
                  {servicesCard}
                  {!demo && connectedFolders.length > 0 && (
                    <div className="accountPanel foldersPanel">
                      <div className="panelHead">
                        <h3>Synced project folders</h3>
                        <button
                          type="button"
                          className="white"
                          onClick={() => run("scan")}
                        >
                          <FolderOpen />
                          Add folder
                        </button>
                      </div>
                      {connectedFolders.map((f) => (
                        <div className="mailrow" key={f.id}>
                          <FolderOpen />
                          <span>
                            <strong>{f.label || f.folderPath}</strong>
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
                              {f.skipped ? " · " + f.skipped + " skipped" : ""}
                            </small>
                          </span>
                          <button
                            disabled={
                              f.running || f.paused || f.issue === "missing"
                            }
                            onClick={() => serviceAction("sync", f.id)}
                          >
                            Sync now
                          </button>
                          <button
                            disabled={f.running}
                            onClick={() => serviceAction("pause", f.id)}
                          >
                            {f.paused ? "Resume" : "Pause"}
                          </button>
                          <button onClick={() => open("Disconnect service", f)}>
                            Disconnect
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <h3>One time imports</h3>
                  {demo
                    ? btn(
                        ScanLine,
                        "Use my projects",
                        "Start with your own inbox or project folder",
                        start,
                      )
                    : addOptions}
                  <h3>Scan history</h3>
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
        </article>
      </main>
      {modal && (
        <Dialog title={modal} close={close} key={modal}>
          {busy ? (
            <p role="status">
              <LoaderCircle className="spin" /> Scanning… Keep StackAtlas open.
            </p>
          ) : (
            <>
              {err && <p role="alert">{err}</p>}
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
                      onClick={() => {
                        close();
                        go("Connections");
                      }}
                    >
                      Go to Connections
                      <ArrowRight />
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
                    <h1>{form.name}</h1>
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
                        <div className="chips">
                          {knownAccounts.map((acct) => (
                            <button
                              type="button"
                              key={acct}
                              className={
                                sa.accounts.includes(acct) ? "active" : "white"
                              }
                              onClick={() =>
                                save(setServiceAccount(d, p.id, form.name, acct))
                              }
                            >
                              {acct}
                            </button>
                          ))}
                        </div>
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
                        <input
                          aria-label="Service account"
                          placeholder="email@company.com or @org"
                          value={serviceAcctInput}
                          onChange={(e) => setServiceAcctInput(e.target.value)}
                        />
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
                  <h1>{p.name}</h1>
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
              <form onSubmit={submit}>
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
                    <label>
                      Keep this project
                      <select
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
                    </label>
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
                    <div className="iconPicker">
                      <label style={{ margin: 0 }}>Project icon</label>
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
                                  return error(
                                    "Icon file must be 48 KB or smaller.",
                                  );
                                }
                                const reader = new FileReader();
                                reader.onload = () => {
                                  const dataUrl = String(reader.result || "");
                                  if (!SAFE_ICON_RE.test(dataUrl)) {
                                    return error("Unsupported icon format.");
                                  }
                                  update({ icon: dataUrl, iconManual: true });
                                };
                                reader.onerror = () =>
                                  error("Could not read icon file.");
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
                                  error("Could not decode that image file.");
                                img.src = String(reader.result || "");
                              };
                              reader.onerror = () =>
                                error("Could not read icon file.");
                              reader.readAsDataURL(file);
                            }}
                          />
                          <button
                            type="button"
                            className="white"
                            onClick={() => iconFileRef.current?.click()}
                          >
                            <Upload size={14} />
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
                      <div className="iconPresets">
                        {Object.entries(iconPresets).map(([key, Icon]) => (
                          <button
                            type="button"
                            key={key}
                            aria-label={"Icon " + key}
                            className={
                              !form.icon && form.iconPreset === key
                                ? "active"
                                : "white"
                            }
                            onClick={() =>
                              update({
                                icon: "",
                                iconManual: false,
                                iconPreset: key,
                              })
                            }
                          >
                            <Icon size={16} />
                          </button>
                        ))}
                      </div>
                      <div className="colorSwatches">
                        {iconColors.map((hex) => (
                          <button
                            type="button"
                            key={hex}
                            aria-label={"Color " + hex}
                            className={
                              "swatch" +
                              (!form.icon && form.iconColor === hex
                                ? " picked"
                                : "")
                            }
                            style={{ background: hex }}
                            onClick={() =>
                              update({
                                icon: "",
                                iconManual: false,
                                iconColor: hex,
                              })
                            }
                          />
                        ))}
                      </div>
                    </div>
                    <label>Services</label>
                    <div className="chips">
                      {unique(form.links.map((l) => l.name)).map((n) => (
                        <button
                          type="button"
                          className="white"
                          key={n}
                          onClick={() =>
                            update({
                              links: form.links.filter((l) => l.name !== n),
                            })
                          }
                        >
                          {n}
                          <X />
                        </button>
                      ))}
                    </div>
                    <select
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
                      <input
                        type="text"
                        maxLength={80}
                        placeholder="Add another service"
                        value={customService}
                        onChange={(e) => setCustomService(e.target.value)}
                      />
                      <button
                        type="button"
                        className="white"
                        disabled={!customService.trim()}
                        onClick={() => {
                          const name = customService.trim();
                          if (
                            name &&
                            !form.links.some(
                              (l) => l.name.toLowerCase() === name.toLowerCase(),
                            )
                          )
                            update({
                              links: [...form.links, { name, manual: true }],
                            });
                          setCustomService("");
                        }}
                      >
                        Add
                      </button>
                    </div>
                    <p>
                      Services linked through bills can be changed in Bills.
                    </p>
                    {submitBtn("Save project")}
                  </>
                )}
                {["Review activity", "Add bill"].includes(modal) && (
                  <>
                    <label>
                      Activity type
                      <select
                        value={activity(form)}
                        onChange={(e) => {
                          const kind = e.target.value;
                          update({
                            kind,
                            period: kind === "subscription" ? "month" : "once",
                          });
                        }}
                      >
                        {Object.entries(types).map(([k, v]) => (
                          <option value={k} key={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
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
                    {!nonbill(form) &&
                      !form.approved &&
                      form.email &&
                      d.bills.some(
                        (b) =>
                          b.approved &&
                          b.provider === form.provider &&
                          b.email === form.email &&
                          b.period !== "once",
                      ) && (
                        <p role="alert">
                          A recurring plan for {form.provider} is already linked
                          to this inbox. If this is another receipt for that
                          plan, choose Ignore message to avoid counting it
                          twice.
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
                        <label>
                          How often?
                          <select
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
                        </label>
                      </>
                    )}
                    <label>Linked projects</label>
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
                      () => {
                        close();
                        go("Connections");
                      },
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
      {msg && (
        <div className="notice" role="status">
          {msg}
        </div>
      )}
    </>
  );
}
api
  .load()
  .then((cfg) =>
    createRoot(document.getElementById("root")).render(
      cfg.error ? (
        <p>Unable to read your workspace. Check local file permissions.</p>
      ) : (
        <App cfg={cfg} />
      ),
    ),
  );
