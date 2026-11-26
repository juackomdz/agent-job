import { h } from 'vue';
import {
  useTable,
  tableFeatures,
  type ColumnDef,
  columnSizingFeature,
  rowPaginationFeature,
  rowSortingFeature,
  createPaginatedRowModel,
  createSortedRowModel,
} from '@tanstack/vue-table';
import type { Offer } from '#shared/types';
import TailorCvButton from '../components/TailorCvButton.vue';

export type OffersTableInstance = ReturnType<typeof useOffersTable>;

export function useOffersTable(offers: { value: Offer[] }, items: number = 10) {
  const features = tableFeatures({
    columnSizingFeature,
    rowPaginationFeature,
    rowSortingFeature,
    paginatedRowModel: createPaginatedRowModel(),
    sortedRowModel: createSortedRowModel(),
  });

  const columns: Array<ColumnDef<typeof features, Offer>> = [
    {
      accessorKey: 'title',
      header: 'Oferta',
      cell: (info) => info.getValue(),
      size: 360,
    },
    {
      accessorKey: 'company',
      header: 'Empresa',
      cell: (info) => info.getValue(),
      size: 170,
    },
    {
      accessorKey: 'url',
      header: 'Link',
      cell: (info) =>
        h(
          'a',
          {
            href: info.getValue<string>(),
            target: '_blank',
            rel: 'noopener noreferrer',
            class: 'link link-secondary',
          },
          'Abrir',
        ),
      size: 110,
      enableSorting: false,
    },
    {
      accessorKey: 'match',
      header: 'Match',
      cell: (info) => `${info.getValue()}%`,
      size: 90,
    },
    {
      id: 'tailoredCv',
      header: 'CV',
      cell: (info) => h(TailorCvButton, { offer: info.row.original }),
      size: 170,
      enableSorting: false,
    },
  ];

  const table = useTable({
    key: 'offers_table',
    features,
    columns,
    data: offers.value,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: items,
      },
    },
  });

  return table;
}
