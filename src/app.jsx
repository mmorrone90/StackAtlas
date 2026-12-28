import React, {
  memo,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Network,
  Boxes,
  ReceiptText,
  Plug,
  Plus,
  Minus,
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
  FileText,
  Layers,
  Trash2,
  PenLine,
  Orbit,
  BookOpen,
  Coffee,
  Flower2,
  ShoppingBag,
  Globe,
  ScanLine,
  Settings2,
  Link2,
  Info,
  LoaderCircle,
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
  setServiceAccount,
  merge,
  unique,
  suggest,
  sample,
  renewalGroups,
  buildRepeatReceiptIndex,
  totalsByEmail,
  buildWorkspaceIndex,
  duplicateProjectCandidates,
  mergeProjects,
  stripFingerprints,
} from "./model.mjs";
import { formatMoney } from "./format.mjs";
import { Logo } from "./logos.jsx";

const api = typeof window !== "undefined" ? window.atlas : undefined;
const EMPTY_ARR = [];
const EMPTY_SA = { accounts: EMPTY_ARR, hint: "" };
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
const SAFE_ICON_RE =
  /^data:image\/(?:png|jpeg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/;

const activity = (b) =>
  b.kind || (b.period === "once" ? "purchase" : "subscription");
const nonbill = (b) => ["signup", "trial", "notice"].includes(activity(b));

function formatProjectCost(summary, money) {
  if (summary?.hasApprovedCost) return money(summary.monthlyTotal);
  if (summary?.hasPendingBill) return "Review bill";
  return "No bill yet";
}

function optionBtn(Icon, title, help, fn) {
  return (
    <button type="button" className="option" onClick={fn}>
      <Icon />
      <span>
        <strong>{title}</strong>
        <small>{help}</small>
      </span>
      <ChevronRight />
    </button>
  );
}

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

const AddOptions = memo(function AddOptions({
  cfg,
  page,
  startGitHub,
  close,
  go,
  runScan,
  open,
  project,
}) {
  return (
    <>
      {cfg.github?.enabled &&
        optionBtn(
          Cloud,
          "Connect GitHub",
          "Sign in in your browser to import repos and services",
          startGitHub,
        )}
      {page !== "Connections" &&
        optionBtn(
          RefreshCcw,
          "Connect an inbox",
          "Automatically check for new bills",
          () => {
            close();
            go("Connections");
          },
        )}
      {optionBtn(
        FolderOpen,
        "Scan a folder",
        "Find apps and shared keys on this computer",
        runScan,
      )}
      {optionBtn(
        Mail,
        "Scan email",
        "Import account and billing messages",
        () => open("Scan email", { source: "Files" }),
      )}
      {optionBtn(Cloud, "Import cloud projects", cfg.clouds.join(", "), () =>
        open("Import cloud projects", { source: "GitHub" }),
      )}
      {optionBtn(
        Plus,
        "Create project",
        "Enter a name and choose services",
        () => project(),
      )}
    </>
  );
});

const MapView = memo(function MapView({
  p,
  i,
  workspaceIndex,
  inspect,
  edit,
  add,
  money,
  pendingCount = 0,
  openBills,
}) {
  const [zoom, setZoom] = useState(1),
    [page, setPage] = useState(0);
  const list = workspaceIndex.servicesByProjectId.get(p.id) || EMPTY_ARR;
  const pAccts = workspaceIndex.accountsByProjectId.get(p.id) || EMPTY_ARR;
  const summary = workspaceIndex.projectSummaryById.get(p.id);
  const hasApprovedCost = Boolean(summary?.hasApprovedCost);
  const monthlyTotal = summary?.monthlyTotal || 0;
  const svcAcctsMap = workspaceIndex.serviceAccountsByProject.get(p.id);
  const start = page * 6;
  const nodes = list.slice(start, start + 6);
  const points = nodes.map((name, k) => {
    const left = k < Math.ceil(nodes.length / 2),
      count = left ? Math.ceil(nodes.length / 2) : Math.floor(nodes.length / 2);
    const j = left ? k : k - Math.ceil(nodes.length / 2);
    return {
      name,
      x: left ? 16 : 84,
      y: 50 + (j - (count - 1) / 2) * (count === 2 ? 38 : 31),
      left,
      shared: (workspaceIndex.projectsByService.get(name)?.length || 0) > 1,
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
                  {money(monthlyTotal)} <small>/ month</small>
                </>
              ) : pendingCount > 0 ? (
                "Review bills to add cost"
              ) : (
                "No bills linked"
              )}
            </div>
          </button>
          {points.map(({ name, x, y, left, shared }) => {
            const known = Boolean(summary?.approvedServices.has(name));
            const hasPendingBill =
              !known && workspaceIndex.pendingBillProviders.has(name);
            const sa = svcAcctsMap?.get(name) || EMPTY_SA;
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
                    <small>
                      {money(summary?.monthlyByService.get(name) || 0) +
                        " / mo"}
                    </small>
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
});

const ProjectSidebar = memo(function ProjectSidebar({
  ps,
  filteredProjects,
  projectQuery,
  setProjectQuery,
  page,
  selectedProject,
  workspaceIndex,
  money,
  monthly,
  budget,
  demo,
  start,
  project,
  pick,
  budgetBtn,
  openWorkspace,
}) {
  return (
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
        {filteredProjects.map((x) => {
          const svcCount =
            workspaceIndex.servicesByProjectId.get(x.id)?.length || 0;
          const summary = workspaceIndex.projectSummaryById.get(x.id);
          return (
            <button
              key={x.id}
              className={
                "project " +
                (page === "Map" && selectedProject === x ? "current" : "")
              }
              onClick={() => pick(x)}
            >
              <ProjectIcon i={workspaceIndex.projectIndexById.get(x.id)} p={x} />
              <span>
                <strong>{x.name}</strong>
                <small>{svcCount} services</small>
              </span>
              <b>{formatProjectCost(summary, money)}</b>
            </button>
          );
        })}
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
        <small>{budget ? " of " + money(budget) : " · Set a limit"}</small>
        <progress value={monthly} max={budget || monthly || 1} />
        <small>
          {budget
            ? money(Math.abs(budget - monthly)) +
              (monthly > budget ? " over budget" : " left")
            : "Based on reviewed bills"}
        </small>
      </button>
      <button className="local" onClick={openWorkspace}>
        <ShieldCheck />
        {demo ? "Example workspace" : "Stored on this device"}
        <ChevronDown />
      </button>
    </aside>
  );
});

const MapOnboarding = memo(function MapOnboarding({
  bills,
  cfg,
  page,
  openHowItWorks,
  go,
  startGitHub,
  close,
  runScan,
  open,
  project,
}) {
  const detectedBillProviders = useMemo(
    () => unique(bills.map((b) => b.provider).filter(Boolean)),
    [bills],
  );
  return (
    <>
      <header>
        <h1>Map your first project</h1>
        <button type="button" className="white" onClick={openHowItWorks}>
          <CircleHelp />
          How it works
        </button>
      </header>
      <p>
        StackAtlas maps which apps depend on each subscription and what you
        could save before cancelling anything.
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
      {bills.length > 0 && (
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
            Connect GitHub or scan a project folder below to map which apps use
            these services.
          </p>
          <button type="button" className="white" onClick={() => go("Bills")}>
            Review {bills.length} items in Bills
            <ArrowRight />
          </button>
        </div>
      )}
      <AddOptions
        cfg={cfg}
        page={page}
        startGitHub={startGitHub}
        close={close}
        go={go}
        runScan={runScan}
        open={open}
        project={project}
      />
    </>
  );
});

const ProjectsPage = memo(function ProjectsPage({
  ps,
  filteredProjects,
  projectQuery,
  setProjectQuery,
  workspaceIndex,
  money,
  demo,
  start,
  project,
  open,
  pick,
}) {
  const duplicateGroups = useMemo(() => duplicateProjectCandidates(ps), [ps]);
  return (
    <>
      <header>
        <h1>Projects</h1>
        <button className="white" onClick={() => (demo ? start() : project())}>
          <Plus />
          New project
        </button>
      </header>
      <p>
        Monthly totals divide shared bills equally across linked projects.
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
      {filteredProjects.map((x) => {
        const svcCount =
          workspaceIndex.servicesByProjectId.get(x.id)?.length || 0;
        const summary = workspaceIndex.projectSummaryById.get(x.id);
        return (
          <button className="row" key={x.id} onClick={() => pick(x)}>
            <ProjectIcon i={workspaceIndex.projectIndexById.get(x.id)} p={x} />
            <span>
              <strong>{x.name}</strong>
              <small>
                {x.email || "No email assigned"} · {svcCount} services
              </small>
            </span>
            <b>{formatProjectCost(summary, money)}</b>
            <ChevronRight />
          </button>
        );
      })}
      {ps.length > 0 && !filteredProjects.length && (
        <p>No projects match “{projectQuery}”.</p>
      )}
    </>
  );
});

const BillsPage = memo(function BillsPage({
  bills,
  currency,
  monthly,
  money,
  bill,
  go,
  demo,
  billsFilterReset,
}) {
  const [filter, filterBy] = useState("");
  const [category, choose] = useState("");
  const [grouped, setGrouped] = useState(false);

  useEffect(() => {
    filterBy("");
    choose("");
    setGrouped(false);
  }, [demo]);

  useEffect(() => {
    if (billsFilterReset > 0) filterBy("");
  }, [billsFilterReset]);

  const emails = useMemo(
    () => unique(bills.map((b) => b.email).filter(Boolean)),
    [bills],
  );
  const inScope = useMemo(
    () => (filter ? bills.filter((b) => b.email === filter) : bills),
    [bills, filter],
  );
  const visible = useMemo(
    () => (category ? inScope.filter((b) => activity(b) === category) : inScope),
    [inScope, category],
  );
  const groups = useMemo(() => renewalGroups(visible), [visible]);
  const repeatReceiptIndex = useMemo(
    () => buildRepeatReceiptIndex(bills),
    [bills],
  );
  const inboxTotals = useMemo(
    () => totalsByEmail({ bills, currency }),
    [bills, currency],
  );
  const categoryCounts = useMemo(() => {
    const counts = { all: inScope.length };
    for (const b of inScope) {
      const code = activity(b);
      counts[code] = (counts[code] || 0) + 1;
    }
    return counts;
  }, [inScope]);

  const unapprovedVisibleCount = useMemo(() => {
    let n = 0;
    for (const b of visible) if (!b.approved) n++;
    return n;
  }, [visible]);

  const renderBillRow = (b) => (
    <button key={b.id} className="row" onClick={() => bill(b)}>
      <Logo name={b.provider} />
      <span>
        <strong>{b.provider}</strong>
        <small className="typeTag">{types[activity(b)]}</small>
        <small>{[b.email, b.date].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="badges">
        {!b.approved && repeatReceiptIndex.has(b) && (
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

  const groupedIds = useMemo(
    () => new Set(grouped ? groups.flatMap((g) => g.bills.map((b) => b.id)) : []),
    [grouped, groups],
  );

  const sortedStandalone = useMemo(() => {
    const list = grouped
      ? visible.filter((b) => !groupedIds.has(b.id))
      : visible;
    return list.toSorted((a, b) => Number(a.approved) - Number(b.approved));
  }, [grouped, visible, groupedIds]);

  return (
    <>
      <header>
        <h1>Bills and activity</h1>
        <button className="white" onClick={() => bill()}>
          <Plus />
          Add bill
        </button>
      </header>
      <p>
        {money(monthly)} monthly in {currency}. Only reviewed recurring bills in
        this currency count. Yearly bills are divided by 12.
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
                {label} · {categoryCounts[key] || 0}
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
              {email} · {money(inboxTotals.get(email) || 0)}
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
      {optionBtn(
        Mail,
        "Connect another inbox",
        "Keep billing emails together automatically",
        () => go("Connections"),
      )}
      {unapprovedVisibleCount > 0 && (
        <p>
          Review {unapprovedVisibleCount} items. Only confirmed recurring
          charges affect your budget.
        </p>
      )}
      {!visible.length && <p>No matching activity yet.</p>}
      {grouped ? (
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
          {sortedStandalone.map(renderBillRow)}
        </>
      ) : (
        <>{sortedStandalone.map(renderBillRow)}</>
      )}
    </>
  );
});

const ConnectionsPage = memo(function ConnectionsPage({
  cfg,
  demo,
  inbox,
  servicesState,
  gh,
  ghNeedsInstall,
  cloudBusy,
  history,
  action,
  serviceAction,
  connect,
  startGitHub,
  connectCloudService,
  open,
  close,
  go,
  runScan,
  project,
  start,
  notice,
  ensureRealWorkspace,
}) {
  const [address, enter] = useState("");
  const [found, detect] = useState(null);
  const lookup = useRef(0);

  async function findProvider(e) {
    e.preventDefault();
    const n = ++lookup.current;
    detect({ checking: true });
    const result = await api.detect(address.trim());
    if (n === lookup.current) detect(result);
  }

  const detected = found?.provider;
  const imapSource = (name) =>
    name === "Google" ? "Gmail" : cfg.hosts.includes(name) ? name : "";
  const detectedImap = detected ? imapSource(detected) : "";
  const openAppPassword = (source, email = "") => {
    ensureRealWorkspace();
    open("Scan email", { source, email: email.trim(), remember: inbox.secure });
  };

  const connectedServices = useMemo(
    () => servicesState.accounts.filter((s) => s.authType !== "folder"),
    [servicesState.accounts],
  );
  const connectedFolders = useMemo(
    () => servicesState.accounts.filter((s) => s.authType === "folder"),
    [servicesState.accounts],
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

  return (
    <>
      <header>
        <h1>Connections</h1>
        {!demo &&
          (inbox.accounts.length > 0 || servicesState.accounts.length > 0) && (
            <button
              type="button"
              className="primary"
              disabled={!canSyncAnything}
              onClick={() => {
                Promise.all([action("syncAll"), serviceAction("syncAll")]);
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
      <div className="accountPanel">
        <div className="panelHead">
          <h3>Automatic billing sync</h3>
          {!demo && inbox.accounts.length > 0 && (
            <button
              type="button"
              className="white"
              disabled={inbox.accounts.every(
                (a) =>
                  a.paused ||
                  a.running ||
                  ["reconnect", "denied", "no_mail"].includes(a.issue),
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
                      {detected === "Zoho Europe"
                        ? "Zoho Mail Europe"
                        : detected}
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
                      ensureRealWorkspace();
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
                      ensureRealWorkspace();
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
                  (found &&
                    !found.checking &&
                    !found.invalid &&
                    address.trim()),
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
              <button
                disabled={a.running}
                onClick={() => action("pause", a.id)}
              >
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
      <div className="accountPanel githubPanel">
        <div className="panelHead">
          <h3 style={{ margin: 0 }}>Connect your services</h3>
          {!demo && connectedServices.length > 0 && (
            <button
              type="button"
              className="white"
              disabled={connectedServices.every(
                (s) =>
                  s.paused ||
                  s.running ||
                  ["reconnect", "denied"].includes(s.issue),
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
                      ensureRealWorkspace();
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
                Only public repositories were imported. Allow read-only access
                on GitHub, then click Continue with GitHub again.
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
      {!demo && connectedFolders.length > 0 && (
        <div className="accountPanel foldersPanel">
          <div className="panelHead">
            <h3>Synced project folders</h3>
            <button type="button" className="white" onClick={runScan}>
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
                disabled={f.running || f.paused || f.issue === "missing"}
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
      {demo ? (
        optionBtn(
          ScanLine,
          "Use my projects",
          "Start with your own inbox or project folder",
          start,
        )
      ) : (
        <AddOptions
          cfg={cfg}
          page="Connections"
          startGitHub={startGitHub}
          close={close}
          go={go}
          runScan={runScan}
          open={open}
          project={project}
        />
      )}
      <h3>Scan history</h3>
      {!history.length && <p>No scans yet.</p>}
      {history.map((h, k) => (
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
  );
});

const AppModals = memo(function AppModals({
  modal,
  initialForm,
  busy,
  cfg,
  d,
  p,
  workspaceIndex,
  demo,
  page,
  inbox,
  servicesState,
  money,
  close,
  open,
  go,
  select,
  setDemo,
  setReal,
  save,
  pick,
  project,
  bill,
  notice,
  action,
  serviceAction,
  startGitHub,
  runScan,
  runImport,
  resetBillsFilter,
}) {
  const [form, set] = useState(initialForm);
  const [err, error] = useState("");
  const [customService, setCustomService] = useState("");
  const [serviceAcctInput, setServiceAcctInput] = useState("");
  const iconFileRef = useRef(null);

  const ps = d.projects;
  const update = (patch) => set((prev) => ({ ...prev, ...patch }));

  function dropBill() {
    resetBillsFilter();
    save({
      ...d,
      bills: d.bills.filter((b) => b.id !== form.id),
      ignored: [...d.ignored, form.id],
    });
    close();
  }

  async function submit(e) {
    e.preventDefault();
    if (modal === "Scan email" || modal === "Import cloud projects") {
      try {
        await runImport(
          modal === "Scan email" ? "mail" : "cloud",
          form,
          error,
        );
      } finally {
        set((v) => ({ ...v, token: "" }));
      }
      return;
    }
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
      resetBillsFilter();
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

  const submitBtn = (label) => (
    <button className="primary wide">
      {label}
      <ArrowRight />
    </button>
  );

  const files = form.source === "Files";

  const fingerprintCount =
    modal === "Your workspace" && !demo
      ? d.projects.reduce(
          (sum, proj) => sum + proj.links.filter((l) => Boolean(l.tag)).length,
          0,
        )
      : 0;

  const isBillModal = modal === "Review activity" || modal === "Add bill";
  const suggestedProjectIds = useMemo(() => {
    if (!isBillModal) return null;
    return new Set(suggest(form, ps).map((q) => q.id));
  }, [isBillModal, form.provider, form.email, ps]);

  return (
    <Dialog title={modal} close={close} key={modal}>
      {busy ? (
        <p role="status">
          <LoaderCircle className="spin" /> Scanning… Keep StackAtlas open.
        </p>
      ) : (
        <>
          {err && <p role="alert">{err}</p>}
          {modal === "Add to workspace" && (
            <AddOptions
              cfg={cfg}
              page={page}
              startGitHub={startGitHub}
              close={close}
              go={go}
              runScan={runScan}
              open={open}
              project={project}
            />
          )}
          {modal === "How StackAtlas works" && (
            <>
              <p>
                StackAtlas helps you see which apps depend on each subscription,
                and what you could actually save before cancelling anything.
              </p>
              <div className="guideSteps">
                <div className="guideStep">
                  <span className="stepNum">1</span>
                  <span>
                    <strong>Import your projects</strong>
                    <small>
                      Connect GitHub in 1 click, scan a local project folder, or
                      import from cloud platforms. StackAtlas reads manifests (
                      <code>package.json</code>, <code>vercel.json</code>,{" "}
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
                      Connect Zoho Mail Europe for automatic sync, scan Gmail
                      for free with an App Password, or import <code>.eml</code>
                      /<code>.mbox</code> exports. StackAtlas separates signups,
                      free trials, one-time credit purchases, notices, and paid
                      subscriptions.
                    </small>
                  </span>
                </div>
                <div className="guideStep">
                  <span className="stepNum">3</span>
                  <span>
                    <strong>Review before cancelling</strong>
                    <small>
                      Confirm recurring bills in <strong>Bills</strong> and link
                      them to your projects. Click any service on the{" "}
                      <strong>Map</strong> to inspect shared apps, or click the
                      center project to preview{" "}
                      <em>What if I close this project?</em>
                    </small>
                  </span>
                </div>
              </div>
              <h3>Reading the Map</h3>
              <ul className="guideLegend">
                <li>
                  <strong>Solid line:</strong> Service linked to this project.
                </li>
                <li>
                  <strong>Dashed green line:</strong> Service also appears in
                  another project — click it to check whether credentials match
                  or are unconfirmed.
                </li>
                <li>
                  <strong>Cost unknown:</strong> No approved recurring bill in
                  your display currency is linked yet.
                </li>
              </ul>
              <div className="privacySummary">
                <small>
                  100% local on your device · Read-only access · Never cancels
                  services, revokes keys, or uploads raw API keys or email
                  bodies · No StackAtlas account or telemetry.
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
              {optionBtn(
                BookOpen,
                "How StackAtlas works",
                "Quick guide to the map, bills and privacy",
                () => open("How StackAtlas works"),
              )}
              {!demo && (
                <div className="privacySummary">
                  <small>
                    Stored locally: {d.projects.length} projects ·{" "}
                    {d.bills.length} activity items · {d.history.length} scan
                    history entries · {fingerprintCount} credential fingerprints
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
              {optionBtn(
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
              {!demo &&
                fingerprintCount > 0 &&
                optionBtn(
                  ShieldCheck,
                  "Remove credential fingerprints",
                  "Clear saved matching hashes while keeping service links",
                  () => {
                    save(stripFingerprints(d));
                    notice("Removed saved credential fingerprints.");
                  },
                )}
              {!demo &&
                d.history.length > 0 &&
                optionBtn(
                  FileText,
                  "Clear scan history",
                  "Keep projects and reviewed bills",
                  () => {
                    save({ ...d, history: [] });
                    notice("Cleared scan history.");
                  },
                )}
              {!demo &&
                optionBtn(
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
                Remove this bill from your workspace? This will not cancel your
                subscription.
              </p>
              <button className="danger" onClick={dropBill}>
                Remove bill
              </button>
            </>
          )}
          {modal === "Disconnect inbox" && (
            <>
              <p>
                Stop checking {form.email} and remove the saved connection from
                this device? Imported bills stay in your workspace. You can also
                revoke access in your provider’s account settings.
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
                Disconnect inboxes and erase all projects, bills and history in
                StackAtlas? This cannot be undone.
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
          {form.inspect &&
            form.name &&
            (() => {
              const sa = workspaceIndex.serviceAccountsByProject
                .get(p.id)
                ?.get(form.name) || {
                accounts: EMPTY_ARR,
                hint: workspaceIndex.providerHintByService.get(form.name) || "",
              };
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
              const serviceProjects =
                workspaceIndex.projectsByService.get(form.name) || EMPTY_ARR;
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
                  {serviceProjects.map((q) => {
                    const match = p.links.some(
                      (a) =>
                        a.name === form.name &&
                        a.tag &&
                        q.links.some((l) => l.tag === a.tag),
                    );
                    const qAccts =
                      workspaceIndex.serviceAccountsByProject
                        .get(q.id)
                        ?.get(form.name)?.accounts || EMPTY_ARR;
                    return (
                      <button
                        className="row"
                        key={q.id}
                        onClick={() => pick(q)}
                      >
                        <ProjectIcon
                          i={workspaceIndex.projectIndexById.get(q.id)}
                          p={q}
                        />
                        <span>
                          {q.name}
                          <small>
                            {q === p
                              ? "Selected project"
                              : match
                                ? "Matching credential detected"
                                : "Same service · key unconfirmed"}
                            {qAccts.length ? " · " + qAccts.join(", ") : ""}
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
                  {optionBtn(
                    Plus,
                    "Add bill",
                    "Link a cost to this service",
                    () => bill(null, form.name, p.id),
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
                {money(
                  workspaceIndex.projectSummaryById.get(p.id)
                    ?.exclusiveMonthlyTotal || 0,
                )}{" "}
                per month in bills linked only to this project. Check the
                subscriptions before counting this as savings.
              </p>
              <p>Also connected elsewhere</p>
              {(workspaceIndex.servicesByProjectId.get(p.id) || EMPTY_ARR)
                .filter(
                  (n) =>
                    (workspaceIndex.projectsByService.get(n)?.length || 0) > 1,
                )
                .join(", ") || "No other matches found."}
              {optionBtn(
                PenLine,
                "Edit project",
                "Manage services and email",
                () => project(p),
              )}
              {ps.length > 1 &&
                optionBtn(
                  Link2,
                  "Merge into another project",
                  "Combine duplicate entries and move linked bills",
                  () =>
                    open("Merge project", {
                      sourceId: p.id,
                      targetId: ps.find((q) => q.id !== p.id).id,
                    }),
                )}
              {optionBtn(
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
                Remove {p.name} and unlink its bills? This does not cancel any
                services.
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
                  into another project. Linked services and bills move to the
                  destination project.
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
                {field("Project name", "name", "text", true, "My first app")}
                {field("Main email (optional)", "email", "email")}
                <div className="iconPicker">
                  <label style={{ margin: 0 }}>Project icon</label>
                  <div className="iconPickerTop">
                    <ProjectIcon
                      i={workspaceIndex.projectIndexById.get(form.id) ?? 0}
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
                              const canvas = document.createElement("canvas");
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
                <p>Services linked through bills can be changed in Bills.</p>
                {submitBtn("Save project")}
              </>
            )}
            {isBillModal && (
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
                      A recurring plan for {form.provider} is already linked to
                      this inbox. If this is another receipt for that plan,
                      choose Ignore message to avoid counting it twice.
                    </p>
                  )}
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
                {field("Billing email", "email", "email")}
                {!nonbill(form) && (
                  <>
                    <div className="pair">
                      {field("Amount", "amount", "number", true)}
                      {dropdown(
                        "Currency",
                        "currency",
                        unique([form.currency, ...currencies].filter(Boolean)),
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
                    {suggestedProjectIds?.has(q.id) && (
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
                {optionBtn(
                  RefreshCcw,
                  "Connect an inbox",
                  "Automatic sync with browser sign in",
                  () => {
                    close();
                    go("Connections");
                  },
                )}
                {dropdown("Email source", "source", ["Files", ...cfg.hosts])}
                {files ? (
                  <p>
                    Choose exported messages from any provider, including Gmail
                    and Outlook. Leave the address blank to use each recipient.
                    Files up to 80 MB. Only recognized account and billing
                    messages are listed.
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
                            Paste it below (spaces are ignored). When saved, it
                            stays encrypted in your device keychain for
                            automatic hourly sync; otherwise it is discarded
                            right after the scan.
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
                            read-only mode, checks the latest 1,000 headers (up
                            to 100 matching messages), and encrypts it locally
                            only if you keep hourly sync checked.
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
                      onChange={(e) => update({ remember: e.target.checked })}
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
                      onChange={(e) => update({ remember: e.target.checked })}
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
  );
});

export function App({ cfg }) {
  const [real, setReal] = useState(cfg.data || empty()),
    [demo, setDemo] = useState(!cfg.data),
    [example, setExample] = useState(sample),
    [page, go] = useState("Map"),
    [sel, select] = useState(""),
    [modalState, setModalState] = useState(null),
    [busy, wait] = useState(false),
    [msg, tell] = useState(""),
    [projectQuery, setProjectQuery] = useState(""),
    [billsFilterReset, setBillsFilterReset] = useState(0);
  const [inbox, setInbox] = useState(cfg.inbox);
  const [servicesState, setServicesState] = useState(
    cfg.services || { secure: false, accounts: [] },
  );
  const [gh, setGh] = useState({ status: "idle" });
  const [ghNeedsInstall, setGhNeedsInstall] = useState(false);
  const [cloudBusy, setCloudBusy] = useState("");

  const realRef = useRef(real);
  realRef.current = real;
  const demoRef = useRef(demo);
  demoRef.current = demo;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const inboxRef = useRef(inbox);
  inboxRef.current = inbox;
  const servicesStateRef = useRef(servicesState);
  servicesStateRef.current = servicesState;
  const modalSeqRef = useRef(0);

  const notice = useCallback((s) => {
    tell(s);
    clearTimeout(window.note);
    window.note = setTimeout(() => tell(""), 5200);
  }, []);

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
        const billIndexById = new Map();
        for (let idx = 0; idx < bills.length; idx++) {
          if (!billIndexById.has(bills[idx].id))
            billIndexById.set(bills[idx].id, idx);
        }
        const fresh = [];
        for (const item of list) {
          if (ignored.has(item.id)) continue;
          const idx = billIndexById.has(item.id)
            ? billIndexById.get(item.id)
            : -1;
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
  }, [notice]);

  useEffect(() => {
    setProjectQuery("");
  }, [demo]);

  const d = demo ? example : real;
  const ps = d.projects;
  const workspaceIndex = useMemo(() => buildWorkspaceIndex(d), [d]);

  const { p, i } = useMemo(() => {
    if (!ps.length) return { p: undefined, i: -1 };
    const idx =
      sel && workspaceIndex.projectIndexById.has(sel)
        ? workspaceIndex.projectIndexById.get(sel)
        : 0;
    return { p: ps[idx], i: idx };
  }, [ps, sel, workspaceIndex]);

  const dRef = useRef(d);
  dRef.current = d;
  const pRef = useRef(p);
  pRef.current = p;

  const pendingCount = useMemo(() => {
    let n = 0;
    for (const b of d.bills) if (!b.approved) n++;
    return n;
  }, [d.bills]);

  const monthly = workspaceIndex.monthlyTotal;

  const filteredProjects = useMemo(() => {
    const needle = String(projectQuery || "").trim().toLowerCase();
    if (!needle) return ps;
    return ps.filter((x) =>
      (workspaceIndex.searchTextByProjectId.get(x.id) || "").includes(needle),
    );
  }, [ps, workspaceIndex, projectQuery]);

  const mapKey = useMemo(
    () =>
      p
        ? p.id + (workspaceIndex.servicesByProjectId.get(p.id) || EMPTY_ARR).join()
        : "",
    [p, workspaceIndex],
  );

  const money = useCallback(
    (n, currency = d.currency) => formatMoney(n, currency),
    [d.currency],
  );

  const open = useCallback((name, obj = {}) => {
    setModalState({ name, initialForm: obj, id: ++modalSeqRef.current });
  }, []);

  const close = useCallback(() => {
    if (!busyRef.current) setModalState(null);
  }, []);

  const resetBillsFilter = useCallback(
    () => setBillsFilterReset((n) => n + 1),
    [],
  );

  const save = useCallback(
    (next, actual = false) => {
      if (demoRef.current && !actual) {
        setExample(next);
        return;
      }
      setReal(next);
      setDemo(false);
      api.save(next).then((r) => {
        if (r !== true)
          notice("Could not save. Check free space and folder permissions.");
      });
    },
    [notice],
  );

  const ensureRealWorkspace = useCallback(() => {
    if (demoRef.current) save(realRef.current, true);
  }, [save]);

  const start = useCallback(() => {
    select("");
    go("Map");
    save(realRef.current, true);
    open("Add to workspace");
  }, [save, open]);

  const pick = useCallback((proj) => {
    select(proj.id);
    go("Map");
    if (!busyRef.current) setModalState(null);
  }, []);

  const project = useCallback(
    (x) => {
      open(
        x ? "Edit project" : "New project",
        x || { id: crypto.randomUUID(), name: "", email: "", links: [] },
      );
    },
    [open],
  );

  const bill = useCallback(
    (b, provider, projectId) => {
      const cur = dRef.current;
      const curP = pRef.current;
      open(
        b ? "Review activity" : "Add bill",
        b
          ? { ...b, kind: activity(b), currency: b.currency || cur.currency }
          : {
              kind: "subscription",
              id: crypto.randomUUID(),
              provider: provider || "",
              email: curP?.email || "",
              amount: "",
              period: "month",
              currency: cur.currency,
              projectIds: projectId ? [projectId] : [],
              date: new Date().toISOString().slice(0, 10),
            },
      );
    },
    [open],
  );

  const inspect = useCallback(
    (name) => {
      open(name ? "Service details" : "Project details", {
        inspect: true,
        name,
      });
    },
    [open],
  );

  const openBills = useCallback(() => go("Bills"), []);
  const editSelectedProject = useCallback(() => {
    if (pRef.current) project(pRef.current);
  }, [project]);
  const addBillForSelectedProject = useCallback(() => {
    if (pRef.current) bill(null, null, pRef.current.id);
  }, [bill]);
  const budgetBtn = useCallback(() => {
    const cur = dRef.current;
    open("Budget", { currency: cur.currency, budget: cur.budget });
  }, [open]);
  const openWorkspace = useCallback(() => open("Your workspace"), [open]);
  const openHowItWorks = useCallback(() => open("How StackAtlas works"), [open]);

  const runImport = useCallback(
    async (kind, runForm = {}, onError) => {
      wait(true);
      onError?.("");
      const { source, email = "", token, remember } = runForm;
      try {
        if (
          kind === "mail" &&
          source !== "Files" &&
          remember !== false &&
          inboxRef.current.secure
        ) {
          if (demoRef.current) {
            if ((await api.save(realRef.current)) !== true)
              throw Error("Unable to open local workspace.");
            setDemo(false);
          }
          const r = await api.connectImap({
            source,
            email: email.trim(),
            token,
          });
          if (!r) return;
          if (r.error) return onError?.(r.error);
          notice(
            "Connected " +
              r.email +
              " for hourly sync." +
              (r.count ? " " + r.count + " items found." : "") +
              (r.skipped ? " Some items were skipped." : ""),
          );
          setModalState(null);
          resetBillsFilter();
          go(r.count ? "Bills" : "Connections");
          return;
        }
        if (
          kind === "cloud" &&
          remember !== false &&
          servicesStateRef.current.secure
        ) {
          if (demoRef.current) {
            if ((await api.save(realRef.current)) !== true)
              throw Error("Unable to open local workspace.");
            setDemo(false);
          }
          const r = await api.connectService({
            source,
            email: email.trim(),
            token,
          });
          if (!r) return;
          if (r.error) return onError?.(r.error);
          notice(
            "Connected " +
              source +
              " (" +
              r.projects.length +
              " projects). Syncs hourly.",
          );
          setModalState(null);
          select(r.projects?.[0]?.id || "");
          go("Connections");
          return;
        }
        const r = await api[kind](
          kind === "scan"
            ? { fingerprints: realRef.current.storeFingerprints !== false }
            : { source, email: email.trim(), token },
        );
        if (!r) return;
        if (r.error) throw Error();
        const next = merge(
          realRef.current,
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
        setModalState(null);
        resetBillsFilter();
        select(r.projects?.[0]?.id || "");
        go(r.projects ? "Map" : "Bills");
      } catch {
        onError?.(
          kind === "mail" && source === "Gmail"
            ? "Could not connect to Gmail. Check that 2-Step Verification is enabled and you pasted a 16-character Google App Password (not your regular password). You can also import email files."
            : "Could not finish. Check the account, permissions and connection. You can also import email files.",
        );
      } finally {
        wait(false);
      }
    },
    [notice, resetBillsFilter, save],
  );

  const runScan = useCallback(() => runImport("scan"), [runImport]);

  const action = useCallback(
    async (actionName, key) => {
      const reply = await api.account({ action: actionName, key });
      if (reply?.error) notice("Could not update the inbox. Please try again.");
      else if (actionName === "disconnect") close();
    },
    [notice, close],
  );

  const serviceAction = useCallback(
    async (actionName, key) => {
      const reply = await api.serviceAction({ action: actionName, key });
      if (reply?.error)
        notice("Could not update the service. Please try again.");
      else if (actionName === "disconnect") close();
    },
    [notice, close],
  );

  const connect = useCallback(
    async (provider, email = "") => {
      if (demoRef.current) {
        if ((await api.save(realRef.current)) !== true)
          return notice("Unable to open local workspace.");
        setDemo(false);
      }
      go("Connections");
      close();
      const result = await api.connect({ source: provider, email });
      notice(
        result.error ||
          "Connected " + result.email + ". Checking for activity.",
      );
    },
    [notice, close],
  );

  const startGitHub = useCallback(async () => {
    if (demoRef.current) {
      if ((await api.save(realRef.current)) !== true)
        return notice("Unable to open local workspace.");
      setDemo(false);
    }
    close();
    go("Connections");
    const res = await api.githubStart();
    if (res?.error) notice(res.error);
  }, [notice, close]);

  const connectCloudService = useCallback(
    async (source) => {
      if (demoRef.current) {
        if ((await api.save(realRef.current)) !== true)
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
          notice(
            "Imported " + r.projects.length + " projects from " + source + ".",
          );
        }
      } finally {
        setCloudBusy("");
      }
    },
    [notice, close],
  );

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
            {name === "Bills" && pendingCount > 0 && <em>{pendingCount}</em>}
          </button>
        ))}
        <div className="grow" />
        <button
          className="white navHelp"
          aria-label="How StackAtlas works"
          title="How it works"
          onClick={openHowItWorks}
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
        <ProjectSidebar
          ps={ps}
          filteredProjects={filteredProjects}
          projectQuery={projectQuery}
          setProjectQuery={setProjectQuery}
          page={page}
          selectedProject={p}
          workspaceIndex={workspaceIndex}
          money={money}
          monthly={monthly}
          budget={d.budget}
          demo={demo}
          start={start}
          project={project}
          pick={pick}
          budgetBtn={budgetBtn}
          openWorkspace={openWorkspace}
        />
        <article>
          {demo && (
            <div className="demo">
              <Info />
              You’re exploring sample data.{" "}
              <button onClick={openHowItWorks}>How it works</button>
              <button onClick={start}>
                Use my projects <ArrowRight />
              </button>
            </div>
          )}
          {page === "Map" && p ? (
            <MapView
              key={mapKey}
              p={p}
              i={i}
              workspaceIndex={workspaceIndex}
              money={money}
              inspect={inspect}
              pendingCount={pendingCount}
              openBills={openBills}
              edit={editSelectedProject}
              add={addBillForSelectedProject}
            />
          ) : (
            <div className="content">
              {page === "Map" && (
                <MapOnboarding
                  bills={d.bills}
                  cfg={cfg}
                  page={page}
                  openHowItWorks={openHowItWorks}
                  go={go}
                  startGitHub={startGitHub}
                  close={close}
                  runScan={runScan}
                  open={open}
                  project={project}
                />
              )}
              {page === "Projects" && (
                <ProjectsPage
                  ps={ps}
                  filteredProjects={filteredProjects}
                  projectQuery={projectQuery}
                  setProjectQuery={setProjectQuery}
                  workspaceIndex={workspaceIndex}
                  money={money}
                  demo={demo}
                  start={start}
                  project={project}
                  open={open}
                  pick={pick}
                />
              )}
              {page === "Bills" && (
                <BillsPage
                  bills={d.bills}
                  currency={d.currency}
                  monthly={monthly}
                  money={money}
                  bill={bill}
                  go={go}
                  demo={demo}
                  billsFilterReset={billsFilterReset}
                />
              )}
              {page === "Connections" && (
                <ConnectionsPage
                  cfg={cfg}
                  demo={demo}
                  inbox={inbox}
                  servicesState={servicesState}
                  gh={gh}
                  ghNeedsInstall={ghNeedsInstall}
                  cloudBusy={cloudBusy}
                  history={d.history}
                  action={action}
                  serviceAction={serviceAction}
                  connect={connect}
                  startGitHub={startGitHub}
                  connectCloudService={connectCloudService}
                  open={open}
                  close={close}
                  go={go}
                  runScan={runScan}
                  project={project}
                  start={start}
                  notice={notice}
                  ensureRealWorkspace={ensureRealWorkspace}
                />
              )}
            </div>
          )}
        </article>
      </main>
      {modalState && (
        <AppModals
          key={modalState.id}
          modal={modalState.name}
          initialForm={modalState.initialForm}
          busy={busy}
          cfg={cfg}
          d={d}
          p={p}
          workspaceIndex={workspaceIndex}
          demo={demo}
          page={page}
          inbox={inbox}
          servicesState={servicesState}
          money={money}
          close={close}
          open={open}
          go={go}
          select={select}
          setDemo={setDemo}
          setReal={setReal}
          save={save}
          pick={pick}
          project={project}
          bill={bill}
          notice={notice}
          action={action}
          serviceAction={serviceAction}
          startGitHub={startGitHub}
          runScan={runScan}
          runImport={runImport}
          resetBillsFilter={resetBillsFilter}
        />
      )}
      {msg && (
        <div className="notice" role="status">
          {msg}
        </div>
      )}
    </>
  );
}

if (api?.load) {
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
}
