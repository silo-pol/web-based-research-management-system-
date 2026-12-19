/**
 * PlagiarismPanel – for advisor/examiner project views
 * Props:
 *   projectId   {string}
 *   canManage   {boolean}  – true for advisor/examiner
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, FileText, Loader, Upload, XCircle } from 'lucide-react';
import { plagiarismService } from '@/lib/apiService';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Field } from '@/components/ui/Field';
import { formatDate } from '@/lib/format';

function ScoreGauge({ score }) {
  // Backend returns 0-100 already (not 0-1 decimal)
  const pct = Math.min(100, Math.round(score));
  const color = pct < 20 ? 'text-success' : pct < 40 ? 'text-warning' : 'text-danger';
  const bg = pct < 20 ? 'bg-success' : pct < 40 ? 'bg-warning' : 'bg-danger';
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`text-4xl font-bold tabular-nums ${color}`}>{pct}%</div>
      <p className="text-xs text-muted-foreground">Similarity Score</p>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${bg}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function MatchItem({ match, index }) {
  const [expanded, setExpanded] = useState(false);
  const sourceLabel = match.sourceType || match.source || 'Unknown source';
  const sourceTitle = match.sourceTitle || match.title;
  const matchedText = match.matchedPassage || match.matchedText;
  const sourceUrl = match.sourceUrl || match.url;
  return (
    <div className="rounded-lg border border-border p-3 text-sm space-y-1">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium text-xs text-muted-foreground">
            [{index + 1}] {sourceLabel}
          </p>
          {sourceTitle && <p className="font-medium mt-0.5">{sourceTitle}</p>}
        </div>
        <span className={`shrink-0 text-xs font-bold tabular-nums ${
          match.similarity > 40 ? 'text-danger' : match.similarity > 20 ? 'text-warning' : 'text-success'
        }`}>
          {Math.min(100, Math.round(match.similarity || 0))}%
        </span>
      </div>
      {matchedText && (
        <>
          <button
            type="button"
            className="text-xs text-primary hover:underline"
            onClick={() => setExpanded(v => !v)}
          >
            {expanded ? 'Hide excerpt' : 'Show matching excerpt'}
          </button>
          {expanded && (
            <blockquote className="border-l-2 border-warning pl-2 text-xs text-muted-foreground leading-relaxed">
              …{matchedText}…
            </blockquote>
          )}
        </>
      )}
      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-primary hover:underline"
        >
          View source ↗
        </a>
      )}
    </div>
  );
}

function ReportCard({ report, onReviewSave }) {
  const pct = Math.min(100, Math.round(report.overallSimilarity || 0));
  const riskLevel = pct < 20 ? 'Low' : pct < 40 ? 'Moderate' : 'High';
  const matches = report.matches || [];
  const docName = report.document?.name || report.documentName || 'Document';
  const summaryText = report.analysisNotes || report.summary;
  const analystName = report.requestedBy?.name || report.analyzedBy?.name || 'system';

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border p-4 text-center">
          <ScoreGauge score={report.overallSimilarity || 0} />
        </div>
        <div className="sm:col-span-2 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Badge variant={pct < 20 ? 'success' : pct < 40 ? 'warning' : 'danger'}>
              {riskLevel} Risk
            </Badge>
            <Badge variant="outline">{docName}</Badge>
            <Badge variant="outline">{formatDate(report.createdAt)}</Badge>
          </div>
          {summaryText && (
            <p className="text-sm text-muted-foreground leading-relaxed">{summaryText}</p>
          )}
          <p className="text-xs text-muted-foreground">
            Analysed by {analystName} · {matches.length} match{matches.length !== 1 ? 'es' : ''} found
          </p>
        </div>
      </div>

      {matches.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Matching Passages
          </p>
          {matches.map((m, i) => <MatchItem key={i} match={m} index={i} />)}
        </div>
      )}

      <p className="text-xs text-muted-foreground border-t border-border pt-2">
        ⚠ Similarity score is an indicator, not a verdict. Human review is required before taking any action.
      </p>
    </div>
  );
}

export function PlagiarismPanel({ projectId, canManage }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState(null);
  const [activeReport, setActiveReport] = useState(null);
  const [error, setError] = useState('');

  const fetchReports = async () => {
    setLoading(true);
    const res = await plagiarismService.listReports(projectId);
    setLoading(false);
    if (res.ok) {
      const list = Array.isArray(res.data) ? res.data : (res.data?.reports || []);
      setReports(list);
      if (list.length > 0 && !activeReport) setActiveReport(list[0]);
    }
  };

  useEffect(() => { if (projectId) fetchReports(); }, [projectId]);

  const handleFileChange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const allowed = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
    if (!allowed.includes(f.type)) {
      setError('Only PDF, DOCX, and TXT files are supported.');
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      setError('File must be under 20 MB.');
      return;
    }
    setError('');
    setFile(f);
  };

  const analyze = async () => {
    if (!file) return;
    setUploading(true);
    setError('');
    const res = await plagiarismService.analyze(projectId, file);
    setUploading(false);
    if (res.ok) {
      const report = res.data?.report || res.data;
      setReports(prev => [report, ...prev]);
      setActiveReport(report);
      setFile(null);
    } else {
      setError(res.error || 'Analysis failed. Please try again.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
        <Loader className="size-5 animate-spin" />
        <span className="text-sm">Loading reports…</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Upload section */}
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="size-4 text-primary" />
              Analyze Document
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field
              label="Upload document for analysis"
              hint="Supported formats: PDF, DOCX, TXT — max 20 MB"
            >
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleFileChange}
                className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-primary/90"
              />
            </Field>

            {error && (
              <p className="text-sm text-danger">{error}</p>
            )}

            {file && (
              <div className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm">
                <FileText className="size-4 text-muted-foreground" />
                <span className="flex-1 truncate">{file.name}</span>
                <button
                  type="button"
                  className="text-danger hover:underline text-xs"
                  onClick={() => setFile(null)}
                >
                  Remove
                </button>
              </div>
            )}

            <Button
              type="button"
              disabled={!file || uploading}
              loading={uploading}
              onClick={analyze}
            >
              {uploading ? 'Analysing (may take 30–60 s)…' : 'Run Plagiarism Analysis'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Past reports */}
      {reports.length === 0 ? (
        <Card>
          <CardContent standalone>
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <CheckCircle className="size-10 text-muted-foreground/40" />
              <p className="text-sm font-medium">No analysis reports yet</p>
              {canManage && (
                <p className="text-xs text-muted-foreground">Upload a document above to run the first analysis.</p>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Report selector */}
          {reports.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {reports.map((r, i) => (
                <button
                  key={r.id || i}
                  type="button"
                  onClick={() => setActiveReport(r)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeReport?.id === r.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border hover:bg-surface-2'
                  }`}
                >
                  Report {i + 1} · {formatDate(r.createdAt)}
                </button>
              ))}
            </div>
          )}

          {activeReport && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="size-4" />
                  Similarity Report
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ReportCard report={activeReport} />
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
