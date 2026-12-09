"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { TBody, THead, Table } from "@/components/ui/table";

export interface ListFilterOption {
  value: string;
  label: string;
}

export interface FilterableRow {
  id: string;
  /** Plain text matched (case-insensitively) against the search input. */
  searchText: string;
  /** Optional status/category key matched against the select filter. */
  filterValue?: string;
  /** Pre-rendered <TR> node for this record. */
  row: ReactNode;
}

interface ListFilterProps {
  title: string;
  description?: string;
  caption: string;
  headers: ReactNode;
  rows: FilterableRow[];
  itemLabel: string;
  searchLabel: string;
  searchPlaceholder?: string;
  filterLabel?: string;
  filterAllLabel?: string;
  filterOptions?: ListFilterOption[];
  emptyTitle?: string;
}

/** Client-side search and status filter over preloaded table rows. */
export function ListFilter({
  title,
  description,
  caption,
  headers,
  rows,
  itemLabel,
  searchLabel,
  searchPlaceholder = "Type to filter...",
  filterLabel,
  filterAllLabel = "All",
  filterOptions,
  emptyTitle = `No ${itemLabel} match`,
}: ListFilterProps) {
  const [query, setQuery] = useState("");
  const [filterValue, setFilterValue] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const selectId = useId();

  const normalizedQuery = query.trim().toLowerCase();
  const hasFilter = normalizedQuery !== "" || filterValue !== "";

  const filtered = useMemo(() => {
    return rows.filter((entry) => {
      if (filterValue && entry.filterValue !== filterValue) return false;
      if (normalizedQuery && !entry.searchText.toLowerCase().includes(normalizedQuery)) return false;
      return true;
    });
  }, [rows, normalizedQuery, filterValue]);

  function clear(): void {
    setQuery("");
    setFilterValue("");
    searchRef.current?.focus();
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>

      <div className="border-t border-border bg-muted px-5 py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor={searchId}>{searchLabel}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                ref={searchRef}
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="pl-9 [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
          </div>

          {filterOptions?.length && filterLabel ? (
            <div className="w-full space-y-1.5 sm:w-52">
              <Label htmlFor={selectId}>{filterLabel}</Label>
              <NativeSelect
                id={selectId}
                value={filterValue}
                onChange={(event) => setFilterValue(event.target.value)}
              >
                <option value="">{filterAllLabel}</option>
                {filterOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : null}

          {hasFilter ? (
            <Button type="button" variant="outline" size="sm" onClick={clear} className="w-full sm:w-auto">
              <X aria-hidden="true" />
              Clear search
            </Button>
          ) : null}
        </div>

        <p aria-live="polite" className="mt-2.5 text-xs font-medium text-muted-foreground tabular-nums">
          {filtered.length} of {rows.length} {itemLabel}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="border-t border-border p-5">
          <EmptyState
            icon={Search}
            title={emptyTitle}
            description="Try a different search term or clear the filter."
            action={
              <Button type="button" variant="outline" onClick={clear}>
                Clear search
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <Table caption={caption}>
            <THead>
              {headers}
            </THead>
            <TBody>{filtered.map((entry) => entry.row)}</TBody>
          </Table>
          <div className="h-2" />
        </>
      )}
    </Card>
  );
}
