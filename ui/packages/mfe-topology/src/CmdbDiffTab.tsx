import { useMemo } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  DataTable,
  paginateArray,
  type ColumnDef,
} from '@hummingbird/design-system';
import type { CmdbDiffData, CmdbDiffItem } from './topologyApi';
import { topologyStyles } from './topology.stylex';

export interface CmdbDiffTabProps {
  cmdbDiff: CmdbDiffData;
  onViewHostMetrics: (hostId: string) => void;
}

export function CmdbDiffTab({ cmdbDiff, onViewHostMetrics }: CmdbDiffTabProps) {
  const { monitored_missing_from_cmdb, cmdb_unmonitored, matched_count } = cmdbDiff;

  const missingColumns = useMemo<ColumnDef<CmdbDiffItem>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Host',
        cell: ({ row }) => (
          <span {...stylex.props(topologyStyles.monoCell)}>{row.original.name}</span>
        ),
      },
      { accessorKey: 'entity_type', header: 'Type' },
      {
        id: 'fqdn_ip',
        header: 'FQDN / IP',
        accessorFn: (item) => item.fqdn || item.ip_address || '—',
        cell: ({ row }) => (
          <span {...stylex.props(topologyStyles.monoCell)}>
            {row.original.fqdn || row.original.ip_address || '—'}
          </span>
        ),
      },
      {
        id: 'action',
        header: 'Action',
        enableSorting: false,
        cell: ({ row }) => {
          const hostId = row.original.external_id || row.original.name;
          return (
            <Button type="button" onClick={() => onViewHostMetrics(hostId)}>
              View Host Metrics
            </Button>
          );
        },
      },
    ],
    [onViewHostMetrics],
  );

  const unmonitoredColumns = useMemo<ColumnDef<CmdbDiffItem>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'CI Name',
        cell: ({ row }) => (
          <span {...stylex.props(topologyStyles.monoCell)}>{row.original.name}</span>
        ),
      },
      {
        id: 'sys_id',
        header: 'Sys ID',
        accessorFn: (item) => item.cmdb_sys_id || item.external_id || '—',
        cell: ({ row }) => (
          <span {...stylex.props(topologyStyles.monoCell)}>
            {row.original.cmdb_sys_id || row.original.external_id || '—'}
          </span>
        ),
      },
      {
        id: 'class',
        header: 'Class',
        accessorFn: (item) => item.cmdb_class || item.entity_type,
      },
      {
        id: 'fqdn_ip',
        header: 'FQDN / IP',
        accessorFn: (item) => item.fqdn || item.ip_address || '—',
        cell: ({ row }) => (
          <span {...stylex.props(topologyStyles.monoCell)}>
            {row.original.fqdn || row.original.ip_address || '—'}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div {...stylex.props(topologyStyles.stack)} data-testid="cmdb-diff-tab">
      <Card>
        <div {...stylex.props(topologyStyles.summaryRow)}>
          <Badge tone="ok">Matched Hosts: {matched_count}</Badge>
          <Badge tone={monitored_missing_from_cmdb.length > 0 ? 'warn' : 'ok'}>
            Monitored Missing from CMDB: {monitored_missing_from_cmdb.length}
          </Badge>
          <Badge tone={cmdb_unmonitored.length > 0 ? 'crit' : 'ok'}>
            CMDB CIs Unmonitored: {cmdb_unmonitored.length}
          </Badge>
        </div>
      </Card>

      <Card>
        <h3 {...stylex.props(topologyStyles.sectionTitle)}>Monitored hosts missing from CMDB</h3>
        <DataTable
          label="Monitored hosts missing from CMDB"
          columns={missingColumns}
          queryKey={['cmdb-missing', monitored_missing_from_cmdb.length]}
          fetchPage={(page) =>
            Promise.resolve(paginateArray(monitored_missing_from_cmdb, page, 25))
          }
          initialPage={paginateArray(monitored_missing_from_cmdb, 0, 25)}
          height={320}
          initialSkeletonRows={8}
          getRowId={(item) => item.id}
          emptyMessage="All monitored hosts are present in ServiceNow CMDB."
        />
      </Card>

      <Card>
        <h3 {...stylex.props(topologyStyles.sectionTitle)}>CMDB CIs unmonitored</h3>
        <DataTable
          label="CMDB CIs unmonitored"
          columns={unmonitoredColumns}
          queryKey={['cmdb-unmonitored', cmdb_unmonitored.length]}
          fetchPage={(page) => Promise.resolve(paginateArray(cmdb_unmonitored, page, 25))}
          initialPage={paginateArray(cmdb_unmonitored, 0, 25)}
          height={320}
          initialSkeletonRows={8}
          getRowId={(item) => item.id}
          emptyMessage="All synced ServiceNow CIs are actively monitored."
        />
      </Card>
    </div>
  );
}
