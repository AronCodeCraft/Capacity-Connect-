import { useState } from 'react';
import { Button, Card, Modal } from '../../components/ui';
import { formatBytes } from '../../lib/course';
import { uploadAndParseScorm, importScormPackage, getScormPackagesForCourse, deleteScormPackage } from '../../lib/scorm';
import type { ScormPackage } from '../../lib/course';

type ScormImporterProps = {
  courseId: string;
};

export function ScormImporter({ courseId }: ScormImporterProps) {
  const [packages, setPackages] = useState<ScormPackage[]>([]);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importStep, setImportStep] = useState<'upload' | 'confirm' | 'importing'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedManifest, setParsedManifest] = useState<Record<string, unknown> | null>(null);
  const [scormPackage, setScormPackage] = useState<ScormPackage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const isImporting = importStep === 'importing';

  async function loadPackages() {
    try {
      const data = await getScormPackagesForCourse(courseId);
      setPackages(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load SCORM packages');
    }
  }

  async function handleFileSelect(file: File) {
    if (!file.name.endsWith('.zip')) {
      setError('Please select a .zip file');
      return;
    }
    setSelectedFile(file);
    setError(null);
    setUploadProgress(0);
    setImportStep('upload');
  }

  async function handleUpload() {
    if (!selectedFile) return;
    setImportStep('importing');
    setError(null);
    try {
      const result = await uploadAndParseScorm(courseId, selectedFile);
      setParsedManifest(result.manifest);
      setScormPackage(result.scormPackage);
      setImportStep('confirm');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse SCORM package');
      setImportStep('upload');
    }
  }

  async function handleConfirmImport() {
    if (!scormPackage || !parsedManifest) return;
    setError(null);
    try {
      await importScormPackage(courseId, scormPackage.package_url, parsedManifest);
      setShowImportModal(false);
      setSelectedFile(null);
      setParsedManifest(null);
      setScormPackage(null);
      setImportStep('upload');
      loadPackages();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to import SCORM package');
    }
  }

  async function handleDelete(packageId: string) {
    if (!confirm('Delete this SCORM package?')) return;
    try {
      await deleteScormPackage(packageId);
      loadPackages();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete package');
    }
  }

  function resetModal() {
    setSelectedFile(null);
    setParsedManifest(null);
    setScormPackage(null);
    setImportStep('upload');
    setError(null);
    setUploadProgress(0);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-h3">SCORM Packages</h2>
        <Button onClick={() => { resetModal(); setShowImportModal(true); }}>
          Import SCORM
        </Button>
      </div>

      {packages.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-body-m text-muted">No SCORM packages imported yet.</p>
          <p className="text-body-s text-muted mt-1">Upload a SCORM 1.2 or 2004 zip package to create modules and quizzes automatically.</p>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className="text-left p-3 text-label-m text-muted">Package</th>
                  <th className="text-left p-3 text-label-m text-muted">Version</th>
                  <th className="text-left p-3 text-label-m text-muted">Organization</th>
                  <th className="text-left p-3 text-label-m text-muted">Mastery Score</th>
                  <th className="text-left p-3 text-label-m text-muted">Uploaded</th>
                  <th className="text-left p-3 text-label-m text-muted w-24">Actions</th>
                </tr>
              </thead>
              <tbody>
                {packages.map((pkg) => (
                  <tr key={pkg.id} className="border-b border-line/50">
                    <td className="p-3">
                      <p className="text-body-m font-medium">{pkg.title}</p>
                      <p className="text-body-s text-muted">{formatBytes(pkg.package_url.length * 100)}</p>
                    </td>
                    <td className="p-3 text-body-s">{pkg.version ?? '—'}</td>
                    <td className="p-3 text-body-s">{pkg.organization ?? '—'}</td>
                    <td className="p-3 text-body-s">{pkg.masteryscore ? `${pkg.masteryscore}%` : '—'}</td>
                    <td className="p-3 text-body-s text-muted">{new Date(pkg.created_at).toLocaleDateString()}</td>
                    <td className="p-3">
                      <Button size="sm" variant="danger" onClick={() => handleDelete(pkg.id)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Import Modal */}
      <Modal open={showImportModal} onClose={() => { resetModal(); setShowImportModal(false); }} title="Import SCORM Package" size="lg">
        <div className="space-y-4">
          {importStep === 'upload' && (
            <div className="space-y-4">
              <div
                className={`border-2 border-dashed rounded-lg p-8 text-center ${
                  selectedFile ? 'border-brand bg-brand-soft' : 'border-line'
                }`}
                onClick={() => document.getElementById('scorm-file-input')?.click()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files[0];
                  if (file) handleFileSelect(file);
                }}
                onDragOver={(e) => e.preventDefault()}
              >
                <input
                  id="scorm-file-input"
                  type="file"
                  accept=".zip"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                />
                {selectedFile ? (
                  <div className="space-y-2">
                    <p className="text-body-m font-medium">{selectedFile.name}</p>
                    <p className="text-body-s text-muted">{formatBytes(selectedFile.size)}</p>
                    <div className="w-full bg-subtle rounded-full h-2">
                      <div
                        className="bg-brand h-2 rounded-full transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-body-m">Click or drag a SCORM .zip file here</p>
                    <p className="text-body-s text-muted">Supports SCORM 1.2 and 2004 packages</p>
                  </>
                )}
              </div>
              {selectedFile && (
                <Button onClick={handleUpload} className="w-full" disabled={isImporting}>
                  {isImporting ? 'Parsing…' : 'Parse Package'}
                </Button>
              )}
            </div>
          )}

          {importStep === 'confirm' && parsedManifest && scormPackage && (
            <div className="space-y-4">
              <div className="p-4 bg-surface rounded-lg border border-line">
                <h4 className="text-h5 mb-2">Package Details</h4>
                <dl className="grid grid-cols-2 gap-2 text-body-s">
                  <dt className="text-muted">Title</dt>
                  <dd className="font-medium">{scormPackage.title}</dd>
                  <dt className="text-muted">Version</dt>
                  <dd>{scormPackage.version ?? 'Not specified'}</dd>
                  <dt className="text-muted">Organization</dt>
                  <dd>{scormPackage.organization ?? 'Not specified'}</dd>
                  <dt className="text-muted">Mastery Score</dt>
                  <dd>{scormPackage.masteryscore ? `${scormPackage.masteryscore}%` : 'Not specified'}</dd>
                  <dt className="text-muted">Total Time Limit</dt>
                  <dd>{scormPackage.total_time ?? 'Not specified'}</dd>
                </dl>
              </div>
              <p className="text-body-s text-muted">
                This will create modules and quizzes in the course based on the SCORM manifest.
                Existing course content will not be affected.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => { setImportStep('upload'); setSelectedFile(null); }}>
                  Back
                </Button>
                <Button onClick={handleConfirmImport} disabled={isImporting}>
                  {isImporting ? 'Importing…' : 'Import into Course'}
                </Button>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-danger-soft text-danger text-body-s" role="alert">
              {error}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}