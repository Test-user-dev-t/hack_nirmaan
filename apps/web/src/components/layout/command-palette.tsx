"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  CornerDownLeft,
  FolderKanban,
  Handshake,
  History,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  MapPin,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { type AuthenticatedUser, type PartnerListItem, type ProjectListItem } from "@nirman/shared";
import { canManageInUi } from "@/lib/ui-permissions";
import { apiGet } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, type NavIconKey } from "./nav-items";

const OPEN_EVENT = "nirman:open-command-palette";
const MAX_PER_GROUP = 6;
const PAGE_ICONS: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  ops: Inbox,
  escalations: AlertTriangle,
  reviews: ClipboardCheck,
  projects: FolderKanban,
  partners: Handshake,
  programs: LayoutGrid,
  people: Users,
  audit: History,
  field: MapPin,
  portal: ShieldCheck,
  settings: Settings,
};

/** "G then D" style shortcuts, checked against the role's pages. */
const GO_KEYS: Record<string, string> = {
  d: "/dashboard",
  e: "/escalations",
  o: "/ops",
  p: "/projects",
  r: "/reviews",
  a: "/partners",
  g: "/programs",
  u: "/people",
  l: "/audit",
  f: "/field",
};

interface Command {
  id: string;
  group: "Pages" | "Actions" | "Projects" | "Partners";
  label: string;
  hint?: string;
  href: string;
  icon: LucideIcon;
  keywords: string;
}

/** Ask the palette to open, e.g. from a "Search" button. */
export function openCommandPalette(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function useData(open: boolean, isStaff: boolean, canSeePartners: boolean) {
  const [projects, setProjects] = useState<ProjectListItem[] | null>(null);
  const [partners, setPartners] = useState<PartnerListItem[]>([]);
  useEffect(() => {
    if (!open || !isStaff || projects) return;
    apiGet<{ projects: ProjectListItem[] }>("/api/projects")
      .then((r) => setProjects(r.projects))
      .catch(() => setProjects([]));
    if (canSeePartners) {
      apiGet<{ partners: PartnerListItem[] }>("/api/partners")
        .then((r) => setPartners(r.partners))
        .catch(() => setPartners([]));
    }
  }, [open, isStaff, projects, canSeePartners]);
  return { projects, partners };
}

function buildCommands(user: AuthenticatedUser, projects: ProjectListItem[], partners: PartnerListItem[]): Command[] {
  const pages: Command[] = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role)).map((item) => ({
    id: `page-${item.href}`,
    group: "Pages",
    label: item.label,
    href: item.href,
    icon: PAGE_ICONS[item.icon],
    keywords: item.label,
  }));
  const actions: Command[] = canManageInUi(user)
    ? [{ id: "new-project", group: "Actions", label: "Create a new project", href: "/projects/new", icon: Plus, keywords: "new add create project" }]
    : [];
  const projectItems: Command[] = projects.map((p) => ({
    id: `project-${p.id}`,
    group: "Projects",
    label: p.name,
    hint: p.code,
    href: `/projects/${p.id}`,
    icon: FolderKanban,
    keywords: `${p.name} ${p.code} ${p.partners.join(" ")}`,
  }));
  const partnerItems: Command[] = partners.map((p) => ({
    id: `partner-${p.id}`,
    group: "Partners",
    label: p.name,
    href: `/partners/${p.id}`,
    icon: Handshake,
    keywords: p.name,
  }));
  return [...pages, ...actions, ...projectItems, ...partnerItems];
}

function filterCommands(commands: Command[], query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const counts: Record<string, number> = {};
  return commands.filter((command) => {
    const text = command.keywords.toLowerCase();
    if (!words.every((word) => text.includes(word))) return false;
    counts[command.group] = (counts[command.group] ?? 0) + 1;
    return counts[command.group]! <= MAX_PER_GROUP;
  });
}

/**
 * Ctrl+K (or /) opens a search box that jumps to any page, project or partner.
 * "G then D/P/R/A" go straight to Dashboard, Projects, Review queue, Partners.
 */
export function CommandPalette({ user }: { user: AuthenticatedUser }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const listId = useId();
  const isStaff = user.role !== "field" && user.role !== "donor";
  const canSeePartners = NAV_ITEMS.some((item) => item.href === "/partners" && (!item.roles || item.roles.includes(user.role)));
  const { projects, partners } = useData(open, isStaff, canSeePartners);

  const results = useMemo(
    () => filterCommands(buildCommands(user, projects ?? [], partners), query),
    [user, projects, partners, query]
  );

  const show = useCallback(() => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery("");
    setActive(0);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    returnFocus.current?.focus();
  }, []);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router]
  );

  // Global keys: Ctrl/Cmd+K toggles, "/" opens, "G then X" navigates.
  useEffect(() => {
    let pendingG = 0;
    function onKey(event: KeyboardEvent): void {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) close();
        else show();
        return;
      }
      if (open || isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "/") {
        event.preventDefault();
        show();
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "g") {
        pendingG = Date.now();
        return;
      }
      const target = GO_KEYS[key];
      if (target && Date.now() - pendingG < 1000) {
        pendingG = 0;
        const allowed = NAV_ITEMS.some((item) => item.href === target && (!item.roles || item.roles.includes(user.role)));
        if (allowed) router.push(target);
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, [open, show, close, router, user.role]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) return null;

  function onInputKey(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const choice = results[active];
      if (choice) go(choice.href);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      // The search box is the only stop inside the dialog.
      event.preventDefault();
    }
  }

  const optionId = (i: number) => `${listId}-option-${i}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center p-4 pt-[12vh] print:hidden" role="dialog" aria-modal="true" aria-label="Search and jump">
      <div className="motion-fade absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]" onClick={close} aria-hidden="true" />
      <div className="toast-in relative w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ring-1 ring-black/5">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
            placeholder="Search projects, partners and pages"
            aria-label="Search projects, partners and pages"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[active] ? optionId(active) : undefined}
            aria-autocomplete="list"
            className="h-14 w-full bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 sm:inline">Esc</kbd>
        </div>

        <ul id={listId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
          {projects === null && results.length <= 4 ? (
            <li className="px-3 py-6 text-center text-sm text-slate-500" role="presentation">Loading projects...</li>
          ) : null}
          {projects !== null && results.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-slate-500" role="presentation">
              Nothing matches &ldquo;{query}&rdquo;.
            </li>
          ) : null}
          {results.map((command, i) => {
            const heading = i === 0 || results[i - 1]?.group !== command.group ? command.group : null;
            const Icon = command.icon;
            return (
              <li key={command.id} role="presentation">
                {heading ? (
                  <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400" aria-hidden="true">
                    {heading}
                  </p>
                ) : null}
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(command.href)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
                    i === active ? "bg-indigo-50 text-indigo-900" : "text-slate-700"
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0", i === active ? "text-indigo-600" : "text-slate-400")} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {command.label}
                    <span className="sr-only">, {command.group.toLowerCase().replace(/s$/, "")}</span>
                  </span>
                  {command.hint ? <span className="shrink-0 text-xs text-slate-500">{command.hint}</span> : null}
                  {i === active ? <ArrowRight className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" /> : null}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-4 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] text-slate-500 sm:flex">
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded border border-slate-200 bg-white px-1">↑</kbd>
            <kbd className="rounded border border-slate-200 bg-white px-1">↓</kbd> to move
          </span>
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft className="h-3 w-3" aria-hidden="true" /> to open
          </span>
          <span className="ml-auto">
            Shortcuts: <kbd className="rounded border border-slate-200 bg-white px-1">G</kbd> then{" "}
            <kbd className="rounded border border-slate-200 bg-white px-1">D</kbd> dashboard,{" "}
            <kbd className="rounded border border-slate-200 bg-white px-1">P</kbd> projects
            {canSeePartners ? (
              <>
                , <kbd className="rounded border border-slate-200 bg-white px-1">R</kbd> reviews
              </>
            ) : null}
          </span>
        </div>
      </div>
    </div>
  );
}
