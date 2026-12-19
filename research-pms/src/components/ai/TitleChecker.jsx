/**
 * TitleChecker – AI originality checker panel for SubmitTitlePage
 * Props:
 *   titleText   {string}
 *   abstractText {string}
 *   onSuggest   {(title:string) => void}  – called when user picks a suggestion
 */
import { useState } from 'react';
import { AlertTriangle, CheckCircle, Info, Lightbulb, Loader, Search, XCircle } from 'lucide-react';
import { aiService } from '@/lib/apiService';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

const VERDICT_CONFIG = {
  'Potentially Original': { icon: CheckCircle, tone: 'success', cls: 'text-success' },
  'Similar Research Found': { icon: Info, tone: 'warning', cls: 'text-warning' },
  'High Similarity – Review Recommended': { icon: AlertTriangle, tone: 'warning', cls: 'text-warning' },
  'Possible Duplicate – Advisor Review Required': { icon: XCircle, tone: 'danger', cls: 'text-danger' },
};

function SimilarityBar({ score }) {
  // Backend returns 0-100 already (not 0-1 decimal)
  const pct = Math.min(100, Math.round(score));
  const color = pct < 30 ? 'bg-success' : pct < 60 ? 'bg-warning' : 'bg-danger';
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 text-right text-xs tabular-nums font-semibold">{pct}%</span>
    </div>
  );
}

function MatchCard({ match }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-lg border border-border p-3 text-sm space-y-1">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium leading-snug">{match.title}</p>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums font-semibold">
          {Math.min(100, Math.round(match.similarity || match.score || 0))}%
        </span>
      </div>
      <SimilarityBar score={match.similarity || match.score || 0} />
      <div className="flex flex-wrap gap-1 pt-1">
        {match.source && <Badge variant="outline" size="sm">{match.source}</Badge>}
        {match.year && <Badge variant="outline" size="sm">{match.year}</Badge>}
        {match.status && <Badge variant="outline" size="sm">{match.status}</Badge>}
      </div>
      {match.explanation && (
        <button
          type="button"
          className="text-xs text-primary hover:underline"
          onClick={() => setExpanded(v => !v)}
        >
          {expanded ? 'Hide details' : 'Show details'}
        </button>
      )}
      {expanded && match.explanation && (
        <p className="text-xs text-muted-foreground leading-relaxed mt-1">{match.explanation}</p>
      )}
    </div>
  );
}

export function TitleChecker({ titleText, abstractText, onSuggest }) {
  const [state, setState] = useState('idle'); // idle | loading | done | error
  const [result, setResult] = useState(null);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);

  const check = async () => {
    if (!titleText?.trim() || titleText.trim().length < 10) return;
    setState('loading');
    setResult(null);
    setSuggestions([]);
    const res = await aiService.checkTitle(titleText.trim(), abstractText?.trim() || '');
    if (res.ok) {
      setState('done');
      setResult(res.data);
    } else {
      setState('error');
      setResult({ errorMessage: res.error || 'Could not connect to AI service. Please try again.' });
    }
  };

  const getSuggestions = async () => {
    if (!result) return;
    setSuggestLoading(true);
    const internalMatches = result.internalMatches || [];
    const externalMatches = result.academicMatches || result.externalMatches || [];
    const allMatches = [...internalMatches, ...externalMatches].map(m => m.title).filter(Boolean);
    const res = await aiService.suggestTitles(titleText, allMatches);
    setSuggestLoading(false);
    if (res.ok && res.data?.suggestions) {
      setSuggestions(res.data.suggestions);
    }
  };

  const verdictKey = result?.verdict;
  const cfg = VERDICT_CONFIG[verdictKey] || null;
  const VerdictIcon = cfg?.icon || null;
  const internalMatches = result?.internalMatches || [];
  const externalMatches = result?.academicMatches || result?.externalMatches || [];
  const overallPct = result?.overallSimilarity ?? result?.overallScore;
  const summaryText = result?.explanation || result?.summary;
  const hasMatches = internalMatches.length > 0 || externalMatches.length > 0;

  return (
    <Card className="mt-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Search className="size-4 text-primary" />
          AI Originality Check
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Check whether similar research already exists before submitting your title.
        </p>

        <Button
          type="button"
          variant="outline"
          leftIcon={state === 'loading' ? Loader : Search}
          loading={state === 'loading'}
          disabled={state === 'loading' || !titleText?.trim() || titleText.trim().length < 10}
          onClick={check}
        >
          {state === 'loading' ? 'Checking…' : 'Check Originality'}
        </Button>

        {/* Error */}
        {state === 'error' && (
          <div className="rounded-lg bg-danger-soft p-3 text-sm text-danger">
            {result?.errorMessage || 'An error occurred. Please try again.'}
          </div>
        )}

        {/* Result */}
        {state === 'done' && result && (
          <div className="space-y-4">
            {/* Verdict */}
            <div className={`flex items-center gap-2 rounded-lg border p-3 ${
              cfg?.tone === 'success' ? 'border-success bg-success-soft' :
              cfg?.tone === 'danger' ? 'border-danger bg-danger-soft' :
              'border-warning bg-warning-soft'
            }`}>
              {VerdictIcon && <VerdictIcon className={`size-5 shrink-0 ${cfg.cls}`} />}
              <div>
                <p className={`text-sm font-semibold ${cfg?.cls || ''}`}>{verdictKey || 'Analysis Complete'}</p>
                {overallPct != null && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Overall similarity: {Math.min(100, Math.round(overallPct))}%
                  </p>
                )}
              </div>
            </div>

            {/* Summary */}
            {summaryText && (
              <p className="text-sm text-muted-foreground leading-relaxed">{summaryText}</p>
            )}

            {/* Internal matches (university database) */}
            {internalMatches.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  University Research Database ({internalMatches.length} match{internalMatches.length !== 1 ? 'es' : ''})
                </p>
                {internalMatches.map((m, i) => <MatchCard key={i} match={m} />)}
              </div>
            )}

            {/* External matches (academic publications) */}
            {externalMatches.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Academic Publications ({externalMatches.length} match{externalMatches.length !== 1 ? 'es' : ''})
                </p>
                {externalMatches.map((m, i) => <MatchCard key={i} match={m} />)}
              </div>
            )}

            {!hasMatches && (
              <p className="text-sm text-success font-medium">No closely matching research found.</p>
            )}

            {/* Suggest alternatives */}
            {hasMatches && (
              <div className="space-y-3 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={Lightbulb}
                  loading={suggestLoading}
                  onClick={getSuggestions}
                >
                  Suggest Alternative Directions
                </Button>

                {suggestions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      AI Suggestions
                    </p>
                    {suggestions.map((s, i) => (
                      <div key={i} className="rounded-lg border border-border p-3 text-sm space-y-1">
                        <p className="font-medium">{s.title}</p>
                        {s.rationale && <p className="text-xs text-muted-foreground">{s.rationale}</p>}
                        {onSuggest && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-primary hover:underline"
                            onClick={() => onSuggest(s.title)}
                          >
                            Use this title →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              ⚠ AI analysis assists the approval process — your advisor makes the final decision.
              You can still submit your title for human review.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
