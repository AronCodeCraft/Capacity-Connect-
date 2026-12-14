import { useEffect, useState } from 'react';
import { Badge, Button, Card, Input, Modal, Textarea } from '../../components/ui';
import { formatDateDisplay } from '../../lib/course';
import { Link } from 'react-router-dom';
import { getUserCertificates, getCourseCertificates, getCertificateTemplate, setCertificateTemplate } from '../../lib/certificates';
import { supabase } from '../../lib/supabase';
import type { Certificate } from '../../lib/course';

type CertificateManagerProps = {
  courseId: string;
  userId?: string; // if provided, shows user's certificates; else shows all for course
};

export function CertificateManager({ courseId, userId }: CertificateManagerProps) {
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [template, setTemplate] = useState<Record<string, unknown>>({
    org_name: 'Capacity Connect',
    logo_url: '',
    signature_name: 'Training Director',
    signature_title: 'Capacity Connect',
    footer_text: 'This certificate verifies successful completion of the course.',
  });
  const [error, setError] = useState<string | null>(null);

  async function loadCertificates() {
    setLoading(true);
    try {
      if (userId) {
        const data = await getUserCertificates(userId);
        setCertificates(data.filter((c) => c.course_id === courseId));
      } else {
        const data = await getCourseCertificates(courseId);
        setCertificates(data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load certificates');
    } finally {
      setLoading(false);
    }
  }

  async function loadTemplate() {
    try {
      const data = await getCertificateTemplate();
      setTemplate(data);
    } catch (e) {
      console.warn('Failed to load template', e);
    }
  }

  async function handleSaveTemplate() {
    try {
      await setCertificateTemplate(template);
      setShowTemplateModal(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save template');
    }
  }

  async function handleDownloadPdf(certificate: Certificate) {
    if (!certificate.pdf_url) {
      setError('PDF not yet generated for this certificate');
      return;
    }
    window.open(certificate.pdf_url, '_blank');
  }

  useEffect(() => {
    loadCertificates();
    loadTemplate();
  }, [courseId, userId]);

  if (loading) return <Card className="p-6"><p className="text-body-m text-muted">Loading certificatesâ€¦</p></Card>;

  const isAdminView = !userId;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-h3">Certificates</h2>
        {isAdminView && (
          <Button variant="secondary" onClick={() => setShowTemplateModal(true)}>
            Edit Template
          </Button>
        )}
      </div>

      {certificates.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-body-m text-muted">
            {isAdminView ? 'No certificates issued for this course yet.' : 'You have not earned any certificates for this course.'}
          </p>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className="text-left p-3 text-label-m text-muted">Certificate</th>
                  <th className="text-left p-3 text-label-m text-muted">Issued</th>
                  <th className="text-left p-3 text-label-m text-muted">Number</th>
                  <th className="text-left p-3 text-label-m text-muted w-32">Actions</th>
                </tr>
              </thead>
              <tbody>
                {certificates.map((cert) => (
                  <tr key={cert.id} className="border-b border-line/50">
                    <td className="p-3">
                      <div>
                        <p className="text-body-m font-medium">
                          {isAdminView ? `User: ${cert.user_id.slice(0, 8)}â€¦` : 'Course Certificate'}
                        </p>
                        <p className="text-body-s text-muted">Template v{cert.template_version}</p>
                      </div>
                    </td>
                    <td className="p-3 text-body-s text-muted">{formatDateDisplay(cert.issued_at)}</td>
                    <td className="p-3 text-body-m font-mono text-sm">{cert.certificate_number}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <Link to={`/verify/${encodeURIComponent(cert.certificate_number)}`} className="text-label-s text-brand underline">Verify</Link>
                        {cert.pdf_url ? (
                          <Button size="sm" variant="ghost" onClick={() => handleDownloadPdf(cert)}>
                            View PDF
                          </Button>
                        ) : (
                          <Badge tone="neutral">Pending PDF</Badge>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Issue Certificate Section (Admin only) */}
      {isAdminView && (
        <Card>
          <h3 className="text-h4 mb-4">Issue Certificate</h3>
          <p className="text-body-s text-muted mb-4">Manually issue a certificate to a trainee who has completed the course.</p>
          <IssueCertificateForm courseId={courseId} onIssued={loadCertificates} />
        </Card>
      )}

      {/* Template Modal */}
      <Modal open={showTemplateModal} onClose={() => setShowTemplateModal(false)} title="Certificate Template" size="lg">
        <div className="space-y-4 max-h-96 overflow-y-auto">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Organization Name"
              value={template.org_name as string}
              onChange={(e) => setTemplate({ ...template, org_name: e.target.value })}
            />
            <Input
              label="Logo URL (optional)"
              value={template.logo_url as string}
              onChange={(e) => setTemplate({ ...template, logo_url: e.target.value })}
            />
            <Input
              label="Signature Name"
              value={template.signature_name as string}
              onChange={(e) => setTemplate({ ...template, signature_name: e.target.value })}
            />
            <Input
              label="Signature Title"
              value={template.signature_title as string}
              onChange={(e) => setTemplate({ ...template, signature_title: e.target.value })}
            />
          </div>
          <Textarea
            label="Footer Text"
            value={template.footer_text as string}
            onChange={(e) => setTemplate({ ...template, footer_text: e.target.value })}
            rows={3}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowTemplateModal(false)}>Cancel</Button>
            <Button onClick={handleSaveTemplate}>Save Template</Button>
          </div>
        </div>
      </Modal>

      {error && (
        <div className="p-3 rounded-lg bg-danger-soft text-danger text-body-s" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

/** Form to issue a certificate to a specific user. */
function IssueCertificateForm({ courseId, onIssued }: { courseId: string; onIssued: () => void }) {
  const [userId, setUserId] = useState('');
  const [users, setUsers] = useState<Array<{ id: string; full_name: string | null; email: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('role', 'trainee')
        .eq('is_active', true);
      if (!error) setUsers(data ?? []);
    }
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const { error: rpcError } = await supabase.rpc('issue_certificate', {
        p_user_id: userId,
        p_course_id: courseId,
      });
      if (rpcError) throw rpcError;
      onIssued();
      setUserId('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to issue certificate');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-4">
      <select
        value={userId}
        onChange={(e) => setUserId(e.target.value)}
        className="flex-1 min-w-[200px] px-3 py-2 border border-line rounded-lg bg-surface text-body-m focus:outline-none focus:ring-2 focus:ring-brand"
        required
      >
        <option value="">Select trainee</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.full_name ?? u.email} ({u.email})
          </option>
        ))}
      </select>
      <Button type="submit" disabled={loading || !userId}>
        {loading ? 'Issuingâ€¦' : 'Issue Certificate'}
      </Button>
      {error && <span className="text-body-s text-danger">{error}</span>}
    </form>
  );
}

