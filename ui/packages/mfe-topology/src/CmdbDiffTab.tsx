import * as stylex from '@stylexjs/stylex';
import { Badge, Button, Card, EmptyState, TableRegion } from '@hummingbird/design-system';
import type { CmdbDiffData } from './topologyApi';
import { topologyStyles } from './topology.stylex';

export interface CmdbDiffTabProps {
  cmdbDiff: CmdbDiffData;
  onViewHostMetrics: (hostId: string) => void;
}

export function CmdbDiffTab({ cmdbDiff, onViewHostMetrics }: CmdbDiffTabProps) {
  const { monitored_missing_from_cmdb, cmdb_unmonitored, matched_count } = cmdbDiff;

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
        {monitored_missing_from_cmdb.length === 0 ? (
          <EmptyState message="All monitored hosts are present in ServiceNow CMDB." />
        ) : (
          <TableRegion label="Monitored hosts missing from CMDB">
            <thead>
              <tr>
                <th {...stylex.props(topologyStyles.th)}>Host</th>
                <th {...stylex.props(topologyStyles.th)}>Type</th>
                <th {...stylex.props(topologyStyles.th)}>FQDN / IP</th>
                <th {...stylex.props(topologyStyles.th)}>Action</th>
              </tr>
            </thead>
            <tbody>
              {monitored_missing_from_cmdb.map((item) => {
                const hostId = item.external_id || item.name;
                return (
                  <tr key={item.id}>
                    <td {...stylex.props(topologyStyles.td, topologyStyles.monoCell)}>
                      {item.name}
                    </td>
                    <td {...stylex.props(topologyStyles.td)}>{item.entity_type}</td>
                    <td {...stylex.props(topologyStyles.td, topologyStyles.monoCell)}>
                      {item.fqdn || item.ip_address || '—'}
                    </td>
                    <td {...stylex.props(topologyStyles.td)}>
                      <Button type="button" onClick={() => onViewHostMetrics(hostId)}>
                        View Host Metrics
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableRegion>
        )}
      </Card>

      <Card>
        <h3 {...stylex.props(topologyStyles.sectionTitle)}>CMDB CIs unmonitored</h3>
        {cmdb_unmonitored.length === 0 ? (
          <EmptyState message="All synced ServiceNow CIs are actively monitored." />
        ) : (
          <TableRegion label="CMDB CIs unmonitored">
            <thead>
              <tr>
                <th {...stylex.props(topologyStyles.th)}>CI Name</th>
                <th {...stylex.props(topologyStyles.th)}>Sys ID</th>
                <th {...stylex.props(topologyStyles.th)}>Class</th>
                <th {...stylex.props(topologyStyles.th)}>FQDN / IP</th>
              </tr>
            </thead>
            <tbody>
              {cmdb_unmonitored.map((item) => (
                <tr key={item.id}>
                  <td {...stylex.props(topologyStyles.td, topologyStyles.monoCell)}>
                    {item.name}
                  </td>
                  <td {...stylex.props(topologyStyles.td, topologyStyles.monoCell)}>
                    {item.cmdb_sys_id || item.external_id || '—'}
                  </td>
                  <td {...stylex.props(topologyStyles.td)}>
                    {item.cmdb_class || item.entity_type}
                  </td>
                  <td {...stylex.props(topologyStyles.td, topologyStyles.monoCell)}>
                    {item.fqdn || item.ip_address || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableRegion>
        )}
      </Card>
    </div>
  );
}
