import { type schema } from '@link-go/core'
import { Link as RouterLink, useRouter } from '@tanstack/react-router'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnFiltersState,
  type SortingState,
} from '@tanstack/react-table'
import { useState } from 'react'
import { toast } from 'sonner'
import { CopyButton } from '#/components/copy-button'
import { DeleteLinkDialog } from '#/components/delete-link-dialog'
import { LinkFormDialog } from '#/components/link-form-dialog'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Switch } from '#/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { toggleLink } from '#/server/links'

type Link = typeof schema.links.$inferSelect

const ch = createColumnHelper<Link & { clicks: number }>()

export function LinksTable({ links, clicks }: { links: Link[]; clicks: Record<string, number> }) {
  const router = useRouter()
  // listLinks() already returns rows newest-first (ORDER BY created_at DESC), and there is
  // no visible createdAt column to sort on, so start with no client-side default sort.
  const [sorting, setSorting] = useState<SortingState>([])
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])

  const data = links.map((l) => ({ ...l, clicks: clicks[l.slug] ?? 0 }))

  const columns = [
    ch.accessor('slug', {
      header: 'Slug',
      cell: (info) => (
        <RouterLink
          to="/links/$id"
          params={{ id: info.row.original.id }}
          className="font-medium text-primary hover:underline"
        >
          /{info.getValue()}
        </RouterLink>
      ),
    }),
    ch.accessor('url', {
      header: 'Destination',
      cell: (info) => (
        <span className="block max-w-[28ch] truncate text-muted-foreground">{info.getValue()}</span>
      ),
    }),
    ch.accessor('clicks', { header: 'Clicks', cell: (info) => info.getValue() }),
    ch.accessor('enabled', {
      header: 'Active',
      cell: (info) => (
        <Switch
          checked={info.getValue()}
          onCheckedChange={async (checked) => {
            try {
              await toggleLink({ data: { id: info.row.original.id, enabled: checked } })
              await router.invalidate()
            } catch (error) {
              toast.error((error as Error).message)
            }
          }}
        />
      ),
    }),
    ch.display({
      id: 'actions',
      header: '',
      cell: (info) => (
        <div className="flex items-center justify-end gap-1">
          <CopyButton value={`${globalThis.location?.origin ?? ''}/${info.row.original.slug}`} />
          <LinkFormDialog
            link={info.row.original}
            trigger={
              <Button variant="ghost" size="sm">
                Edit
              </Button>
            }
          />
          <DeleteLinkDialog id={info.row.original.id} slug={info.row.original.slug} />
        </div>
      ),
    }),
  ]

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnFilters },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  })

  return (
    <div className="space-y-4">
      <Input
        placeholder="Filter by slug…"
        value={(table.getColumn('slug')?.getFilterValue() as string) ?? ''}
        onChange={(e) => table.getColumn('slug')?.setFilterValue(e.target.value)}
        className="max-w-xs"
      />
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    onClick={header.column.getToggleSortingHandler()}
                    className={header.column.getCanSort() ? 'cursor-pointer select-none' : ''}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {{ asc: ' ▲', desc: ' ▼' }[header.column.getIsSorted() as string] ?? ''}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center text-muted-foreground"
                >
                  No links yet.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <Badge variant="secondary">{data.length} links</Badge>
    </div>
  )
}
