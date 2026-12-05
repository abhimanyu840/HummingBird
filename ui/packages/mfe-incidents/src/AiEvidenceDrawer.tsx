import { useEffect, useMemo, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  CardListSkeleton,
  EmptyState,
} from '@hummingbird/design-system';
import type { Incident } from './incidentsApi';
import {
  fetchIncidentRca,
  runIncidentRca,
  type RcaResultDto,
} from './rcaApi';
import { incidentsStyles } from './incidents.stylex';

export interface AiEvidenceDrawerProps {
  incident: Incident;
  token: string;
  onClose: () => void;
}

export function AiEvidenceDrawer({ incident, token, onClose }: AiEvidenceDrawerProps) {
  const [rca, setRca] = useState<RcaResultDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setSelectedEvidenceId(null);
      try {
        const result = await fetchIncidentRca(incident.id, token, controller.signal);
        if (active && !controller.signal.aborted) {
          setRca(result);
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Failed to load AI RCA evidence');
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [incident.id, token]);

  const handleRunRca = async () => {
    setRunning(true);
    setError(null);
    try {
      const result = await runIncidentRca(incident.id, token);
      setRca(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute RCA analysis');
    } finally {
      setRunning(false);
    }
  };

  const citedIds = useMemo(() => {
    if (!rca) {
      return [];
    }
    if (rca.cited_evidence_ids && rca.cited_evidence_ids.length > 0) {
      return rca.cited_evidence_ids;
    }
    return rca.evidence_ids;
  }, [rca]);

  return (
    <div {...stylex.props(incidentsStyles.drawerBackdrop)}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="AI Root Cause Evidence"
        {...stylex.props(incidentsStyles.drawerPanel)}
      >
        <div {...stylex.props(incidentsStyles.drawerHeader)}>
          <div>
            <h2 {...stylex.props(incidentsStyles.drawerTitle)}>AI Root Cause Evidence</h2>
            <p {...stylex.props(incidentsStyles.drawerSub)}>
              {incident.title} · {incident.id}
            </p>
          </div>
          <div {...stylex.props(incidentsStyles.actions)}>
            <Button
              type="button"
              variant="primary"
              disabled={running}
              onClick={() => void handleRunRca()}
            >
              {running ? 'Running RCA...' : 'Run RCA'}
            </Button>
            <Button type="button" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>

        {error && (
          <div role="alert" {...stylex.props(incidentsStyles.errorBanner)}>
            {error}
          </div>
        )}

        {loading ? (
          <CardListSkeleton cards={3} label="Loading AI root cause evidence" />
        ) : !rca ? (
          <Card>
            <EmptyState message="No RCA evidence recorded yet. Click Run RCA to analyze upstream topology and metrics." />
          </Card>
        ) : (
          <>
            <Card>
              <div {...stylex.props(incidentsStyles.candidateCard)}>
                <div {...stylex.props(incidentsStyles.cardRow)}>
                  <h3 {...stylex.props(incidentsStyles.sectionHeading)}>
                    PII-Masked AI Explanation
                  </h3>
                  <Badge tone="neutral">{rca.llm_provider ?? 'deterministic'}</Badge>
                </div>
                <p {...stylex.props(incidentsStyles.summaryText)}>
                  {rca.llm_summary ?? 'No LLM summary generated; review deterministic candidates below.'}
                </p>
                {citedIds.length > 0 && (
                  <div
                    role="group"
                    aria-label="Cited evidence badges"
                    {...stylex.props(incidentsStyles.badgeWrap)}
                  >
                    {citedIds.map((evId) => {
                      const active = selectedEvidenceId === evId;
                      return (
                        <button
                          key={evId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedEvidenceId(active ? null : evId)}
                          {...stylex.props(
                            incidentsStyles.evidenceBtn,
                            active && incidentsStyles.evidenceBtnActive,
                          )}
                        >
                          [{evId}]
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>

            <h3 {...stylex.props(incidentsStyles.sectionHeading)}>
              Ranked Root-Cause Candidates ({rca.candidates.length})
            </h3>
            {rca.candidates.length === 0 ? (
              <Card>
                <EmptyState message="No upstream root-cause candidates identified." />
              </Card>
            ) : (
              rca.candidates.map((cand, index) => (
                <Card key={cand.entity_id}>
                  <div {...stylex.props(incidentsStyles.candidateCard)}>
                    <div {...stylex.props(incidentsStyles.cardRow)}>
                      <strong {...stylex.props(incidentsStyles.incTitle)}>
                        #{index + 1} {cand.entity_name} ({cand.entity_type})
                      </strong>
                      <div {...stylex.props(incidentsStyles.actions)}>
                        <Badge tone={index === 0 ? 'crit' : 'warn'}>
                          score {cand.score.toFixed(2)}
                        </Badge>
                        {cand.change_correlated && <Badge tone="warn">change correlated</Badge>}
                      </div>
                    </div>
                    <p {...stylex.props(incidentsStyles.topoPath)}>
                      Path ({cand.topology_hop} hop): {cand.topology_path.join(' -> ')}
                    </p>
                    <p {...stylex.props(incidentsStyles.candidateMeta)}>
                      z-score: {cand.z_score.toFixed(2)} · EWMA: {cand.ewma_score.toFixed(2)}
                    </p>
                    <div {...stylex.props(incidentsStyles.badgeWrap)}>
                      {cand.evidence_ids.map((evId) => {
                        const active = selectedEvidenceId === evId;
                        return (
                          <button
                            key={evId}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setSelectedEvidenceId(active ? null : evId)}
                            {...stylex.props(
                              incidentsStyles.evidenceBtn,
                              active && incidentsStyles.evidenceBtnActive,
                            )}
                          >
                            [{evId}]
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Card>
              ))
            )}

            {rca.evidence_items && rca.evidence_items.length > 0 && (
              <>
                <h3 {...stylex.props(incidentsStyles.sectionHeading)}>
                  Verifiable Evidence Items ({rca.evidence_items.length})
                </h3>
                {rca.evidence_items.map((item) => {
                  const highlighted = selectedEvidenceId === item.evidence_id;
                  return (
                    <div
                      key={item.evidence_id}
                      data-evidence-id={item.evidence_id}
                      data-highlighted={highlighted ? 'true' : 'false'}
                      {...stylex.props(
                        incidentsStyles.evidenceItemBox,
                        highlighted && incidentsStyles.evidenceItemHighlighted,
                      )}
                    >
                      <div {...stylex.props(incidentsStyles.cardRow)}>
                        <Badge tone="neutral">{item.kind}</Badge>
                        <span {...stylex.props(incidentsStyles.candidateMeta)}>
                          [{item.evidence_id}] · +{item.score_contribution.toFixed(2)}
                        </span>
                      </div>
                      <p {...stylex.props(incidentsStyles.summaryText)}>{item.summary}</p>
                    </div>
                  );
                })}
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
