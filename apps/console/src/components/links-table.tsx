import { type schema } from '@link-go/core'
import {
  Badge,
  Button,
  Center,
  Group,
  Pagination,
  Switch,
  Table,
  Text,
  TextInput,
  UnstyledButton,
  VisuallyHidden,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useRouter } from '@tanstack/react-router'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnFiltersState,
  type Header,
  type SortingState,
} from '@tanstack/react-table'
import { ChevronDown, ChevronUp, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CopyButton } from '#/components/copy-button'
import { DeleteLinkModal } from '#/components/delete-link-modal'
import { LinkFormModal } from '#/components/link-form-modal'
import { RouterAnchor } from '#/components/router-anchor'
import { toggleLink } from '#/server/links'

type Link = typeof schema.links.$inferSelect
type Row = Link & { clicks: number }

const PAGE_SIZE = 20

const ch = createColumnHelper<Row>()

type SortDir = 'asc' | 'desc' | false

function ariaSort(sorted: SortDir): 'ascending' | 'descending' | undefined {
  if (sorted === 'asc') {
    return 'ascending'
  }
  if (sorted === 'desc') {
    return 'descending'
  }
  return undefined
}

function SortIcon({ sorted }: { sorted: SortDir }) {
  if (sorted === 'asc') {
    return <ChevronUp size={14} aria-hidden />
  }
  if (sorted === 'desc') {
    return <ChevronDown size={14} aria-hidden />
  }
  return null
}

function renderHeaderCell(header: Header<Row, unknown>, sorted: SortDir) {
  if (header.isPlaceholder) {
    return null
  }
  const label = flexRender(header.column.columnDef.header, header.getContext())
  if (!header.column.getCanSort()) {
    return label
  }
  return (
    <UnstyledButton className="th-sort" onClick={header.column.getToggleSortingHandler()}>
      {label}
      <SortIcon sorted={sorted} />
    </UnstyledButton>
  )
}

function ActiveSwitch({ link }: { link: Link }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [optimistic, setOptimistic] = useState<boolean | null>(null)

  return (
    <Switch
      size="sm"
      checked={optimistic ?? link.enabled}
      disabled={pending}
      aria-label={`Active: /${link.slug}`}
      onChange={async (event) => {
        const next = event.currentTarget.checked
        setOptimistic(next)
        setPending(true)
        try {
          await toggleLink({ data: { id: link.id, enabled: next } })
          await router.invalidate()
        } catch (error) {
          notifications.show({ color: 'red', message: (error as Error).message })
        } finally {
          setOptimistic(null)
          setPending(false)
        }
      }}
    />
  )
}

export function LinksTable({
  links,
  clicks,
  total,
  appHost,
}: {
  links: Link[]
  clicks: Record<string, number>
  total: number
  appHost: string
}) {
  // listLinks() already returns rows newest-first (ORDER BY created_at DESC),
  // so there is no client-side default sort.
  const [sorting, setSorting] = useState<SortingState>([])
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: PAGE_SIZE })
  // One shared modal pair for the whole table (not one per row). Targets stay
  // set while the close transition plays, `*Open` drives visibility.
  const [editing, setEditing] = useState<Link | undefined>(undefined)
  const [editOpen, setEditOpen] = useState(false)
  const [deleting, setDeleting] = useState<{ id: string; slug: string } | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  // `data` and `columns` identities must stay stable across re-renders:
  // useReactTable's autoResetPageIndex treats every new `data` reference as a
  // data change and queues setPagination, which re-renders and would rebuild
  // `data` again — an unbounded re-render loop (see links-table.test.tsx).
  const data = useMemo(
    () => links.map((l) => ({ ...l, clicks: clicks[l.slug] ?? 0 })),
    [links, clicks],
  )

  const columns = useMemo(
    () => [
      ch.accessor('slug', {
        header: 'Slug',
        cell: (info) => (
          <RouterAnchor
            to="/links/$id"
            params={{ id: info.row.original.id }}
            fw={500}
            underline="hover"
          >
            /{info.getValue()}
          </RouterAnchor>
        ),
      }),
      ch.accessor('url', {
        header: 'Destination',
        cell: (info) => (
          <Text
            component="span"
            display="block"
            maw={280}
            truncate
            c="dimmed"
            title={info.getValue()}
          >
            {info.getValue()}
          </Text>
        ),
      }),
      ch.accessor('clicks', {
        header: 'Clicks',
        cell: (info) => info.getValue(),
      }),
      ch.accessor('enabled', {
        header: 'Active',
        cell: (info) => <ActiveSwitch link={info.row.original} />,
      }),
      ch.display({
        id: 'actions',
        header: () => <VisuallyHidden>Actions</VisuallyHidden>,
        cell: (info) => {
          const { id, slug } = info.row.original
          return (
            <Group justify="flex-end" gap={4} wrap="nowrap">
              <CopyButton value={`https://${appHost}/${slug}`} label={`${appHost}/${slug}`} />
              <Button
                variant="subtle"
                color="gray"
                size="compact-sm"
                onClick={() => {
                  setEditing(info.row.original)
                  setEditOpen(true)
                }}
              >
                Edit
              </Button>
              <Button
                variant="subtle"
                color="red"
                size="compact-sm"
                onClick={() => {
                  setDeleting({ id, slug })
                  setDeleteOpen(true)
                }}
              >
                Delete
              </Button>
            </Group>
          )
        },
      }),
    ],
    [appHost],
  )

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnFilters, pagination },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })

  const { rows } = table.getRowModel()
  const pageCount = table.getPageCount()

  return (
    <div>
      <TextInput
        type="search"
        aria-label="Filter links by slug"
        placeholder="Filter by slug…"
        leftSection={<Search size={16} aria-hidden />}
        maw={280}
        mb="sm"
        value={(table.getColumn('slug')?.getFilterValue() as string) ?? ''}
        onChange={(e) => table.getColumn('slug')?.setFilterValue(e.target.value)}
      />
      <Table.ScrollContainer minWidth={640}>
        <Table aria-label="Short links" verticalSpacing="sm" highlightOnHover>
          <Table.Thead>
            {table.getHeaderGroups().map((hg) => (
              <Table.Tr key={hg.id}>
                {hg.headers.map((header) => {
                  const sorted = header.column.getIsSorted()
                  const numeric = header.column.id === 'clicks'
                  return (
                    <Table.Th
                      key={header.id}
                      className={numeric ? 'num' : undefined}
                      aria-sort={ariaSort(sorted)}
                    >
                      {renderHeaderCell(header, sorted)}
                    </Table.Th>
                  )
                })}
              </Table.Tr>
            ))}
          </Table.Thead>
          <Table.Tbody>
            {rows.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={columns.length}>
                  <Center py="xl">
                    <Text c="dimmed">
                      {links.length === 0
                        ? 'No links yet — use “New link” to create your first short link.'
                        : 'No links match your filter.'}
                    </Text>
                  </Center>
                </Table.Td>
              </Table.Tr>
            ) : (
              rows.map((row) => (
                <Table.Tr key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <Table.Td
                      key={cell.id}
                      className={cell.column.id === 'clicks' ? 'num' : undefined}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Group justify="space-between" mt="sm">
        <Group gap="xs">
          <Badge variant="light" color="indigo">
            {total} {total === 1 ? 'link' : 'links'}
          </Badge>
          {total > links.length && (
            <Text size="xs" c="dimmed">
              showing the first {links.length}
            </Text>
          )}
        </Group>
        {pageCount > 1 && (
          <Pagination
            size="sm"
            total={pageCount}
            value={table.getState().pagination.pageIndex + 1}
            onChange={(page) => table.setPageIndex(page - 1)}
          />
        )}
      </Group>
      <LinkFormModal opened={editOpen} link={editing} onClose={() => setEditOpen(false)} />
      <DeleteLinkModal opened={deleteOpen} target={deleting} onClose={() => setDeleteOpen(false)} />
    </div>
  )
}
