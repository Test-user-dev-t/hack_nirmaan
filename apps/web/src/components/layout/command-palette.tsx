"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, CornerDownLeft, FolderKanban, Handshake, Plus, Search } from "lucide-react";
import { MANAGER_ROLES, ROLES, hasRole, type AuthenticatedUser, type PartnerListItem, type ProjectListItem } from "@nirman/shared";
import { apiGet } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { FIELD_TABS, navigationForRole } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NAV_ICONS } from "./nav-items";

const OPEN_EVENT = "nirman:open-command-palette";
const MAX_PER_GROUP = 6;

/** "G then D" style shortcuts, checked against the role's pages. */
const GO_KEYS: Record<string, string> = { d: "/dashboard", p: "/projects", r: "/reviews" };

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

interface SearchData {
  projects: ProjectListItem[];
  partners: PartnerListItem[];
  message?: string;
}

const EMPTY_DATA: SearchData = { projects: [], partners: [] };

function useData(open: boolean, canSeeProjects: boolean, canSeePartners: boolean): SearchData | null {
  const [data, setData] = useState<SearchData | null>(null);
  useEffect(() => {
    if (!open || !canSeeProjects) return;
    let cancelled = false;
    setData(null);

    async function loadData(): Promise<void> {
      const [projects, partners] = await Promise.allSettled([
        apiGet<{ projects: ProjectListItem[] }>("/api/projects"),
        canSeePartners ? apiGet<{ partners: PartnerListItem[] }>("/api/partners") : Promise.resolve({ partners: [] }),
      ]);
      if (cancelled) return;
      const errors = [projects, partners].flatMap((result) => result.status === "rejected" ? [result.reason as unknown] : []);
      const forbidden = errors.some((error) => error instanceof ApiRequestError && error.status === 403);
      setData({
        projects: projects.status === "fulfilled" ? projects.value.projects : [],
        partners: partners.status === "fulfilled" ? partners.value.partners : [],
        message: forbidden
          ? "Some search results are outside your access."
          : errors.length ? "Could not load all search results. Reopen search to try again." : undefined,
      });
    }
    void loadData();
    return () => { cancelled = true; };
  }, [open, canSeeProjects, canSeePartners]);
  return canSeeProjects ? data : EMPTY_DATA;
}

function buildCommands(user: AuthenticatedUser, projects: ProjectListItem[], partners: PartnerListItem[]): Command[] {
  const items = user.role === "field" ? FIELD_TABS : navigationForRole(user.role);
  const pages: Command[] = items.map((item) => ({
    id: `page-${item.href}`,
    group: "Pages",
    label: item.label,
    href: item.href,
    icon: NAV_ICONS[item.icon],
    keywords: item.label,
  }));
  const actions: Command[] = hasRole(user, MANAGER_ROLES)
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
    return command.group === "Pages" || counts[command.group]! <= MAX_PER_GROUP;
  });
}

/**
 * Ctrl+K (or /) opens a search box that jumps to any page, project or partner.
 * "G then D/P/R" goes to Overview, Projects, or Review queue when present in the role's navigation.
 */
export function CommandPalette({ user }: { user: AuthenticatedUser }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const listId = useId();
  const canSeeProjects = hasRole(user, ROLES);
  const canSeePartners = hasRole(user, MANAGER_ROLES);
  const data = useData(open, canSeeProjects, canSeePartners);
  const searchLabel = canSeePartners ? "Search pages, projects and partners" : canSeeProjects ? "Search pages and projects" : "Search pages";

  const results = useMemo(
    () => filterCommands(buildCommands(user, data?.projects ?? [], data?.partners ?? []), query),
    [user, data, query]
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
      returnFocus.current?.focus();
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
        const allowed = navigationForRole(user.role).some((item) => item.href === target);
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
  let lastGroup = "";

  return (
    <div className="motion-overlay fixed inset-0 z-[70] flex items-start justify-center p-4 pt-[12vh] print:hidden" hidden={!open} inert={!open} role="dialog" aria-modal="true" aria-label="Search and jump">
      <div className="absolute inset-0 bg-black/40" onClick={close} aria-hidden="true" />
      <div className="motion-overlay-panel relative w-full max-w-xl overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-lg">
        <div className="flex items-center gap-3 border-b border-outline-variant px-4">
          <Search className="h-5 w-5 shrink-0 text-outline" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
            placeholder={searchLabel}
            aria-label={searchLabel}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[active] ? optionId(active) : undefined}
            aria-autocomplete="list"
            className="h-14 w-full bg-transparent text-sm text-on-surface placeholder:text-outline focus:outline-none"
          />
          <kbd className="hidden rounded-sm border border-outline-variant px-1.5 py-0.5 text-[11px] font-medium text-on-surface-variant sm:inline">Esc</kbd>
        </div>

        {!data || data.message || results.length === 0 ? (
          <p className="px-4 py-3 text-sm text-on-surface-variant" role="status">
            {!data ? "Loading search results…" : data.message ?? <>Nothing matches &ldquo;{query}&rdquo;.</>}
          </p>
        ) : null}
        <ul id={listId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
          {results.map((command, i) => {
            const heading = command.group !== lastGroup ? command.group : null;
            lastGroup = command.group;
            const Icon = command.icon;
            return (
              <li key={command.id} role="presentation">
                {heading ? (
                  <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-on-surface-variant uppercase" aria-hidden="true">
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
                    i === active ? "bg-primary-container/10 text-primary" : "text-on-surface-variant"
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {command.label}
                    <span className="sr-only">, {command.group.slice(0, -1).toLowerCase()}</span>
                  </span>
                  {command.hint ? <span className="shrink-0 font-mono text-xs text-on-surface-variant">{command.hint}</span> : null}
                  {i === active ? <ArrowRight className="size-4 shrink-0" aria-hidden="true" /> : null}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-4 border-t border-outline-variant bg-surface-container-low px-4 py-2.5 text-[11px] text-on-surface-variant sm:flex">
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded-sm border border-outline-variant bg-white px-1">↑</kbd>
            <kbd className="rounded-sm border border-outline-variant bg-white px-1">↓</kbd> to move
          </span>
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft className="h-3 w-3" aria-hidden="true" /> to open
          </span>
          {user.role === "partnership" ? (
            <span className="ml-auto">
              <kbd>G</kbd> then <kbd>D</kbd> for Overview, <kbd>P</kbd> for Projects or <kbd>R</kbd> for Review queue
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
