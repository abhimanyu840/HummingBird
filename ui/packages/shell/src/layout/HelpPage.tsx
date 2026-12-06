import { useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ReactReduxContext } from 'react-redux';
import { useLocation, useNavigate } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import { Badge, Button, Card, Input, PageHeader } from '@hummingbird/design-system';
import { tokens } from '@hummingbird/design-system/tokens.stylex';
import { BRAND_CONFIG } from '../config/brand';
import { useI18n } from '../i18n';
import type { RootState } from '../store/store';
import {
  reopenChecklist,
  reopenWelcome,
  setDataMode,
  startTour,
} from '../store/uiShellSlice';

export type HelpSection = 'glossary' | 'scope' | 'guides';

export interface HelpPageProps {
  initialSection?: HelpSection;
}

const styles = stylex.create({
  page: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceLg,
  },
  tabs: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.spaceSm,
  },
  searchRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceMd,
    marginBottom: tokens.spaceMd,
  },
  searchInput: {
    flex: '1 1 280px',
    maxWidth: '420px',
  },
  termGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: tokens.spaceMd,
  },
  termHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceSm,
    marginBottom: tokens.spaceXs,
  },
  termTitle: {
    margin: 0,
    fontSize: '15px',
    fontWeight: 700,
    color: tokens.textPrimary,
    fontFamily: tokens.fontSans,
  },
  termDef: {
    margin: 0,
    fontSize: '13px',
    lineHeight: 1.5,
    color: tokens.textSecondary,
    fontFamily: tokens.fontSans,
  },
  termNote: {
    marginTop: tokens.spaceSm,
    marginBottom: 0,
    fontSize: '12px',
    lineHeight: 1.45,
    color: tokens.textMuted,
    fontFamily: tokens.fontMono,
  },
  scopeGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
    gap: tokens.spaceLg,
  },
  sectionHeading: {
    marginTop: 0,
    marginBottom: tokens.spaceMd,
    fontSize: '16px',
    fontWeight: 700,
    color: tokens.textPrimary,
    fontFamily: tokens.fontSans,
  },
  list: {
    margin: 0,
    paddingLeft: '18px',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceMd,
  },
  listItemTitle: {
    fontSize: '14px',
    fontWeight: 600,
    color: tokens.textPrimary,
    fontFamily: tokens.fontSans,
  },
  listItemDesc: {
    marginTop: '4px',
    marginBottom: 0,
    fontSize: '13px',
    lineHeight: 1.45,
    color: tokens.textSecondary,
    fontFamily: tokens.fontSans,
  },
  tagline: {
    margin: 0,
    fontSize: '14px',
    lineHeight: 1.5,
    color: tokens.textPrimary,
    fontFamily: tokens.fontSans,
  },
  guideLink: {
    display: 'inline-flex',
    alignItems: 'center',
    marginTop: tokens.spaceSm,
    fontSize: '13px',
    fontWeight: 600,
    color: tokens.accentPrimary,
    textDecoration: 'none',
    fontFamily: tokens.fontSans,
    ':hover': {
      textDecoration: 'underline',
    },
  },
  emptyState: {
    margin: 0,
    fontSize: '13px',
    color: tokens.textMuted,
    fontFamily: tokens.fontSans,
  },
  quickActionsCard: {
    marginBottom: tokens.spaceLg,
  },
  quickActionsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.spaceSm,
    marginTop: tokens.spaceSm,
  },
});

function sectionFromPathname(pathname: string): HelpSection | null {
  if (pathname.endsWith('/help/scope')) return 'scope';
  if (pathname.endsWith('/help/guides')) return 'guides';
  if (pathname.endsWith('/help/glossary')) return 'glossary';
  return null;
}

export function HelpPage({ initialSection = 'glossary' }: HelpPageProps) {
  const { t, dictionary } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const reduxContext = useContext(ReactReduxContext);
  const store = reduxContext?.store;
  const dataMode = useSyncExternalStore(
    (onStoreChange) => (store ? store.subscribe(onStoreChange) : () => undefined),
    () => (store?.getState() as RootState | undefined)?.uiShell?.dataMode ?? 'live',
  );

  const routeSection = sectionFromPathname(location.pathname);
  const [activeSection, setActiveSection] = useState<HelpSection>(routeSection ?? initialSection);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (routeSection && routeSection !== activeSection) {
      setActiveSection(routeSection);
    }
  }, [routeSection, activeSection]);

  const handleSelectSection = (section: HelpSection) => {
    setActiveSection(section);
    navigate(`/help/${section}`);
  };

  const filteredTerms = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return dictionary.glossary.terms;
    }
    return dictionary.glossary.terms.filter(
      (entry) =>
        entry.term.toLowerCase().includes(q) ||
        entry.plainName.toLowerCase().includes(q) ||
        entry.definition.toLowerCase().includes(q) ||
        entry.technicalNote.toLowerCase().includes(q),
    );
  }, [dictionary.glossary.terms, query]);

  return (
    <div {...stylex.props(styles.page)}>
      <PageHeader
        title={t('pages.help.title')}
        description={t('pages.help.description')}
        secondaryControls={
          <div role="tablist" aria-label={t('pages.help.title')} {...stylex.props(styles.tabs)}>
            <Button
              type="button"
              role="tab"
              aria-selected={activeSection === 'glossary'}
              variant={activeSection === 'glossary' ? 'primary' : 'secondary'}
              onClick={() => handleSelectSection('glossary')}
            >
              {t('help.tabs.glossary')}
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={activeSection === 'scope'}
              variant={activeSection === 'scope' ? 'primary' : 'secondary'}
              onClick={() => handleSelectSection('scope')}
            >
              {t('help.tabs.scope')}
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={activeSection === 'guides'}
              variant={activeSection === 'guides' ? 'primary' : 'secondary'}
              onClick={() => handleSelectSection('guides')}
            >
              {t('help.tabs.guides')}
            </Button>
          </div>
        }
      />

      {activeSection === 'glossary' ? (
        <section aria-label={t('help.tabs.glossary')}>
          <div {...stylex.props(styles.searchRow)}>
            <Input
              type="search"
              aria-label={t('glossary.searchPlaceholder')}
              placeholder={t('glossary.searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              {...stylex.props(styles.searchInput)}
            />
            <Badge tone="neutral">
              {filteredTerms.length} / {dictionary.glossary.terms.length}
            </Badge>
          </div>

          {filteredTerms.length === 0 ? (
            <Card>
              <p {...stylex.props(styles.emptyState)}>{t('glossary.emptyState')}</p>
            </Card>
          ) : (
            <div {...stylex.props(styles.termGrid)}>
              {filteredTerms.map((entry) => (
                <Card key={entry.term}>
                  <div {...stylex.props(styles.termHeader)}>
                    <h3 {...stylex.props(styles.termTitle)}>{entry.term}</h3>
                    <Badge tone="neutral">{entry.plainName}</Badge>
                  </div>
                  <p {...stylex.props(styles.termDef)}>{entry.definition}</p>
                  <p {...stylex.props(styles.termNote)}>{entry.technicalNote}</p>
                </Card>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {activeSection === 'scope' ? (
        <section aria-label={t('help.tabs.scope')} {...stylex.props(styles.page)}>
          <Card>
            <h3 {...stylex.props(styles.sectionHeading)}>
              {t('scope.title', { product: BRAND_CONFIG.name })}
            </h3>
            <p {...stylex.props(styles.tagline)}>{BRAND_CONFIG.tagline}</p>
          </Card>

          <div {...stylex.props(styles.scopeGrid)}>
            <Card>
              <h3 {...stylex.props(styles.sectionHeading)}>{t('scope.promisesTitle')}</h3>
              <ul {...stylex.props(styles.list)}>
                {dictionary.scope.promises.map((item) => (
                  <li key={item.title}>
                    <div {...stylex.props(styles.listItemTitle)}>{item.title}</div>
                    <p {...stylex.props(styles.listItemDesc)}>{item.description}</p>
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <h3 {...stylex.props(styles.sectionHeading)}>{t('scope.nonGoalsTitle')}</h3>
              <ul {...stylex.props(styles.list)}>
                {dictionary.scope.nonGoals.map((item) => (
                  <li key={item.title}>
                    <div {...stylex.props(styles.listItemTitle)}>{item.title}</div>
                    <p {...stylex.props(styles.listItemDesc)}>{item.description}</p>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>
      ) : null}

      {activeSection === 'guides' ? (
        <section aria-label={t('help.tabs.guides')}>
          {store ? (
            <div {...stylex.props(styles.quickActionsCard)}>
              <Card>
                <h3 {...stylex.props(styles.sectionHeading)}>Onboarding & Quick Actions</h3>
                <p {...stylex.props(styles.termDef)}>
                  Re-open the welcome screen, restart the 60-second product tour, show the setup
                  checklist on Home, or explore safely with sample data.
                </p>
                <div {...stylex.props(styles.quickActionsRow)}>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => store.dispatch(startTour())}
                  >
                    {t('onboarding.welcome.tourCta')}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      store.dispatch(reopenWelcome());
                      navigate('/home');
                    }}
                  >
                    Re-open Welcome screen
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      store.dispatch(reopenChecklist());
                      navigate('/home');
                    }}
                  >
                    Show Setup checklist
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      store.dispatch(setDataMode(dataMode === 'demo' ? 'live' : 'demo'));
                    }}
                  >
                    {dataMode === 'demo' ? 'Exit sample data' : t('onboarding.welcome.sampleDataCta')}
                  </Button>
                </div>
              </Card>
            </div>
          ) : null}
          <div {...stylex.props(styles.termGrid)}>
            {dictionary.help.guides.items.map((guide) => (
              <Card key={guide.title}>
                <h3 {...stylex.props(styles.termTitle)}>{guide.title}</h3>
                <p {...stylex.props(styles.termDef)}>{guide.description}</p>
                <a href={guide.href} {...stylex.props(styles.guideLink)}>
                  {guide.cta}
                </a>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
