import { useMemo, useState } from 'react';
import { Download, FileText, Pencil, Search, Upload } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { DEPARTMENTS, DOCUMENT_FILE_EXTENSIONS, MAX_FILE_SIZE_BYTES, ROLES } from '@/data/constants';
import { deleteHistoricalProjectFile, getHistoricalProjectFile, saveHistoricalProjectFile } from '@/lib/historicalProjectFiles';
import { historicalProjectsCsvHeaders, parseHistoricalProjectsCsv } from '@/lib/historicalProjectsCsv';
import { formatFileSize, uid } from '@/lib/format';
import { TOKEN_KEY } from '@/lib/api';
import { historicalProjectService } from '@/lib/apiService';
import { validateUpload } from '@/lib/validators';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';

export function HistoricalProjectsPage() {
  const { currentUser } = useAuth();
  const { historicalProjects = [], settings, saveHistoricalProject, uploadHistoricalDocument, importHistoricalProjects } = useData();
  const toast = useToast();
  const isSysadmin = currentUser.role === ROLES.SYSADMIN;
  const departments = settings?.departments?.length ? settings.departments : DEPARTMENTS;
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('All');
  const [year, setYear] = useState('All');
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvRows, setCsvRows] = useState([]);
  const [csvError, setCsvError] = useState('');
  const [csvResult, setCsvResult] = useState(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [form, setForm] = useState({ title: '', department: departments[0] ?? '', year: String(new Date().getFullYear()), description: '' });
  const years = [...new Set(historicalProjects.map((project) => String(project.year)))].sort((a, b) => Number(b) - Number(a));
  const filtered = useMemo(() => historicalProjects.filter((project) => (
    (department === 'All' || project.department === department)
    && (year === 'All' || String(project.year) === year)
    && `${project.title} ${project.department} ${project.year} ${project.description ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())
  )).sort((a, b) => Number(b.year) - Number(a.year) || a.title.localeCompare(b.title)), [historicalProjects, department, year, query]);

  const resetForm = () => {
    setEditingId(null);
    setSelectedFile(null);
    setFileInputKey((key) => key + 1);
    setForm({ title: '', department: departments[0] ?? '', year: String(new Date().getFullYear()), description: '' });
  };
  const editProject = (project) => {
    setEditingId(project.id);
    setSelectedFile(null);
    setFileInputKey((key) => key + 1);
    setForm({ title: project.title, department: project.department, year: String(project.year), description: project.description ?? '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const saveProject = async (event) => {
    event.preventDefault();
    setBusy(true);
    const result = await saveHistoricalProject({ ...form, id: editingId, year: Number(form.year) }, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    if (selectedFile) await uploadDocumentation(result.data, selectedFile);
    else toast.success(editingId ? 'Archived project updated.' : 'Past project added to the archive.');
    resetForm();
  };
  const uploadDocumentation = async (project, file) => {
    const validationError = validateUpload(file, DOCUMENT_FILE_EXTENSIONS, MAX_FILE_SIZE_BYTES);
    if (validationError) { toast.error(validationError); return false; }

    if (typeof window !== 'undefined' && window.localStorage?.getItem(TOKEN_KEY)) {
      setBusy(true);
      const result = await uploadHistoricalDocument(project.id, file);
      setBusy(false);
      if (!result.ok) { toast.error(result.error); return false; }
      toast.success(`Final documentation uploaded for “${project.title}”.`);
      return true;
    }

    const storageKey = `${project.id}-${uid('file')}`;
    setBusy(true);
    let metadataSaved = false;
    try {
      await saveHistoricalProjectFile(storageKey, file);
      const previousDocumentation = project.finalDocumentation;
      const result = await saveHistoricalProject({
        ...project,
        finalDocumentation: { storageKey, name: file.name, mimeType: file.type, fileSize: file.size },
      }, currentUser.id);
      if (!result.ok) {
        await deleteHistoricalProjectFile(storageKey);
        toast.error(result.error);
        return false;
      }
      metadataSaved = true;
      toast.success(`Final documentation uploaded for “${project.title}”.`);
      if (previousDocumentation?.storageKey) {
        try {
          await deleteHistoricalProjectFile(previousDocumentation.storageKey);
        } catch (error) {
          toast.error(error instanceof Error ? `Documentation was updated, but the old local file could not be removed: ${error.message}` : 'Documentation was updated, but the old local file could not be removed.');
        }
      }
      return true;
    } catch (error) {
      let cleanupMessage = '';
      if (!metadataSaved) {
        try {
          await deleteHistoricalProjectFile(storageKey);
        } catch (cleanupError) {
          cleanupMessage = cleanupError instanceof Error ? ` Cleanup also failed: ${cleanupError.message}` : ' Cleanup also failed.';
        }
      }
      toast.error(`${error instanceof Error ? `Could not store project documentation: ${error.message}` : 'Could not store project documentation.'}${cleanupMessage}`);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const openDocumentation = async (documentation, projectId) => {
    try {
      let blob = null;
      const token = typeof window !== 'undefined' ? window.localStorage?.getItem(TOKEN_KEY) : null;
      if (documentation?.path && token && projectId) {
        const res = await fetch(historicalProjectService.documentUrl(projectId), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Documentation file could not be downloaded from server.');
        blob = await res.blob();
      } else {
        blob = await getHistoricalProjectFile(documentation.storageKey);
      }
      if (!blob) { toast.error('The documentation file is missing. Ask a system administrator to upload it again.'); return; }
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = documentation.name;
        anchor.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      toast.error(error instanceof Error ? `Could not open project documentation: ${error.message}` : 'Could not open project documentation.');
    }
  };
  const selectCsv = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setCsvFileName(file.name);
    setCsvRows([]);
    setCsvResult(null);
    setCsvError('');
    if (!file.name.toLowerCase().endsWith('.csv')) { setCsvError('Choose a .csv file.'); return; }
    try {
      const parsed = parseHistoricalProjectsCsv(await file.text());
      if (parsed.error) setCsvError(parsed.error);
      else setCsvRows(parsed.rows);
    } catch (error) {
      setCsvError(error instanceof Error ? `Could not read the CSV file: ${error.message}` : 'Could not read the CSV file.');
    }
  };
  const downloadTemplate = () => {
    const blob = new Blob([`${historicalProjectsCsvHeaders.join(',')}\r\n`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'st-marys-past-projects-template.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const importCsv = async () => {
    setCsvBusy(true);
    const result = await importHistoricalProjects(csvRows, currentUser.id);
    setCsvBusy(false);
    setCsvResult(result);
    if (result.ok) toast.success(`${result.created.length} past project${result.created.length === 1 ? '' : 's'} imported${result.errors.length ? `; ${result.errors.length} rows need attention` : ''}. Upload each final document from the project list.`);
    else toast.error(result.error);
  };

  return <>
    <PageHeader title="Past student projects" description="Search completed projects from previous years and review their final documentation. Past projects should not be repeated." />
    {isSysadmin && <>
      <Card className="mb-5"><CardHeader><CardTitle>{editingId ? 'Update archived project' : 'Add a past project'}</CardTitle></CardHeader><CardContent><form onSubmit={saveProject} className="grid gap-3 md:grid-cols-2">
        <Field label="Project title" htmlFor="archive-title" required><Input id="archive-title" required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field>
        <Field label="Department" htmlFor="archive-department" required><Select id="archive-department" required value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}>{departments.map((item) => <option key={item} value={item}>{item}</option>)}</Select></Field>
        <Field label="Completion year" htmlFor="archive-year" required><Input id="archive-year" type="number" min="1900" max={new Date().getFullYear()} required value={form.year} onChange={(event) => setForm({ ...form, year: event.target.value })} /></Field>
        <Field label="Project summary" htmlFor="archive-description"><Textarea id="archive-description" rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
        <Field className="md:col-span-2" label="Final documentation" htmlFor="archive-document" hint="Optional PDF, Word, text, or archive file, up to 50 MB.">
          <Input key={fileInputKey} id="archive-document" type="file" accept={DOCUMENT_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')} onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} />
        </Field>
        <div className="flex flex-wrap gap-2 md:col-span-2"><Button type="submit" loading={busy}>{editingId ? 'Save changes' : 'Add project'}</Button>{editingId && <Button type="button" variant="outline" onClick={resetForm}>Cancel edit</Button>}</div>
      </form></CardContent></Card>
      <Card className="mb-5"><CardHeader><CardTitle>Import projects from CSV</CardTitle></CardHeader><CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3"><Field className="min-w-60 flex-1" label="CSV file" htmlFor="archive-csv" hint="Required headers: title, department, year. Optional: description. Departments must already be in the department catalog."><Input id="archive-csv" type="file" accept=".csv,text/csv" onChange={selectCsv} /></Field><Button variant="outline" onClick={downloadTemplate}><Download className="size-4" />Download template</Button><Button onClick={importCsv} loading={csvBusy} disabled={!csvRows.length || csvBusy || Boolean(csvResult)}><Upload className="size-4" />Import {csvRows.length || ''} projects</Button></div>
        {csvFileName && <p className="text-xs text-muted-foreground">Selected file: {csvFileName}</p>}
        {csvError && <p role="alert" className="text-sm text-danger">{csvError}</p>}
        {csvRows.length > 0 && !csvResult && <div className="max-h-48 overflow-auto rounded-lg border border-border"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-muted text-xs"><tr><th className="p-2">CSV row</th><th className="p-2">Title</th><th className="p-2">Department</th><th className="p-2">Year</th></tr></thead><tbody>{csvRows.slice(0, 10).map(({ rowNumber, project }) => <tr key={rowNumber} className="border-t border-border"><td className="p-2">{rowNumber}</td><td className="p-2">{project.title}</td><td className="p-2">{project.department}</td><td className="p-2">{project.year}</td></tr>)}</tbody></table></div>}
        {csvResult && <div role="status" className="space-y-2 text-sm"><p>{csvResult.created?.length ?? 0} imported · {csvResult.errors?.length ?? 0} rejected</p>{csvResult.errors?.map((item) => <p key={`${item.rowNumber}-${item.message}`} className="text-danger">Row {item.rowNumber}: {item.message}</p>)}</div>}
        <p className="text-xs text-muted-foreground">CSV import creates project records only. Upload each project's final documentation from its entry below.</p>
      </CardContent></Card>
    </>}
    <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(10rem,16rem)_minmax(8rem,12rem)]">
      <Input aria-label="Search past projects" placeholder="Search title, summary, department, year" value={query} onChange={(event) => setQuery(event.target.value)} />
      <Select aria-label="Filter past projects by department" value={department} onChange={(event) => setDepartment(event.target.value)}><option>All</option>{departments.map((item) => <option key={item} value={item}>{item}</option>)}</Select>
      <Select aria-label="Filter past projects by year" value={year} onChange={(event) => setYear(event.target.value)}><option>All</option>{years.map((item) => <option key={item} value={item}>{item}</option>)}</Select>
    </div>
    {filtered.length ? <div className="grid gap-4 lg:grid-cols-2">{filtered.map((project) => <Card key={project.id}><CardHeader action={isSysadmin && <Button size="sm" variant="outline" onClick={() => editProject(project)}><Pencil className="size-4" />Edit</Button>}><CardTitle>{project.title}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{project.department} · Completed {project.year}</p></CardHeader><CardContent className="space-y-3">
      {project.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{project.description}</p>}
      {project.finalDocumentation ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"><div className="flex min-w-0 items-center gap-2"><FileText className="size-4 shrink-0 text-primary" /><span className="min-w-0"><span className="block break-all text-sm font-medium">{project.finalDocumentation.name}</span><span className="text-xs text-muted-foreground">{formatFileSize(project.finalDocumentation.fileSize)}</span></span></div><Button size="sm" variant="outline" onClick={() => openDocumentation(project.finalDocumentation, project.id)}><Download className="size-4" />Open document</Button></div> : <p className="text-xs text-muted-foreground">Final documentation has not been uploaded.</p>}
      {isSysadmin && <Field label="Upload or replace final documentation" htmlFor={`archive-upload-${project.id}`}><Input id={`archive-upload-${project.id}`} type="file" accept={DOCUMENT_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')} disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void uploadDocumentation(project, file); }} /></Field>}
    </CardContent></Card>)}</div> : <Card><EmptyState icon={Search} title="No past projects found" description={historicalProjects.length ? 'Try another search term or filter.' : 'Past student projects will appear here once they are added to the archive.'} /></Card>}
  </>;
}
