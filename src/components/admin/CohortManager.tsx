import { useEffect, useState } from 'react';
import { Badge, Button, Card, Input, Modal, Table, Textarea } from '../../components/ui';
import { formatDateDisplay, cohortIsActive } from '../../lib/course';
import {
  getCohortsForCourse,
  createCohort,
  updateCohort,
  deleteCohort,
  getCohortMembers,
  removeCohortMember,
  addCohortMembersBulk,
} from '../../lib/cohorts';
import { supabase } from '../../lib/supabase';
import type { Cohort, CohortMember } from '../../lib/course';

type CohortManagerProps = {
  courseId: string;
};

export function CohortManager({ courseId }: CohortManagerProps) {
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCohort, setSelectedCohort] = useState<Cohort | null>(null);
  const [members, setMembers] = useState<CohortMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    start_date: '',
    end_date: '',
  });
  const [availableTrainees, setAvailableTrainees] = useState<Array<{ id: string; full_name: string | null; email: string }>>([]);
  const [selectedTrainees, setSelectedTrainees] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function loadCohorts() {
    setLoading(true);
    try {
      const data = await getCohortsForCourse(courseId);
      setCohorts(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load cohorts');
    } finally {
      setLoading(false);
    }
  }

  async function loadMembers(cohortId: string) {
    setMembersLoading(true);
    try {
      const data = await getCohortMembers(cohortId);
      setMembers(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load members');
    } finally {
      setMembersLoading(false);
    }
  }

  async function loadAvailableTrainees() {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('role', 'trainee')
        .eq('is_active', true);

      if (error) throw error;
      setAvailableTrainees(data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load trainees');
    }
  }

  useEffect(() => {
    loadCohorts();
  }, [courseId]);

  useEffect(() => {
    if (selectedCohort) {
      loadMembers(selectedCohort.id);
      loadAvailableTrainees();
    }
  }, [selectedCohort]);

  async function handleCreate() {
    try {
      await createCohort({ course_id: courseId, ...formData });
      setShowCreateModal(false);
      setFormData({ title: '', description: '', start_date: '', end_date: '' });
      loadCohorts();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create cohort');
    }
  }

  async function handleUpdate() {
    if (!selectedCohort) return;
    try {
      await updateCohort(selectedCohort.id, formData);
      setShowEditModal(false);
      loadCohorts();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update cohort');
    }
  }

  async function handleDelete(cohortId: string) {
    if (!confirm('Delete this cohort? Members will be unenrolled.')) return;
    try {
      await deleteCohort(cohortId);
      loadCohorts();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete cohort');
    }
  }

  async function handleAddMembers() {
    if (selectedTrainees.length === 0 || !selectedCohort) return;
    try {
      await addCohortMembersBulk(selectedCohort.id, selectedTrainees);
      setShowAddMemberModal(false);
      setSelectedTrainees([]);
      loadMembers(selectedCohort.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add members');
    }
  }

  async function handleRemoveMember(userId: string) {
    if (!selectedCohort) return;
    try {
      await removeCohortMember(selectedCohort.id, userId);
      loadMembers(selectedCohort.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove member');
    }
  }

  function openCreateModal() {
    setFormData({ title: '', description: '', start_date: '', end_date: '' });
    setShowCreateModal(true);
  }

  function openEditModal(cohort: Cohort) {
    setSelectedCohort(cohort);
    setFormData({
      title: cohort.title,
      description: cohort.description ?? '',
      start_date: cohort.start_date ? cohort.start_date.split('T')[0] : '',
      end_date: cohort.end_date ? cohort.end_date.split('T')[0] : '',
    });
    setShowEditModal(true);
  }

  function openAddMemberModal(cohort: Cohort) {
    setSelectedCohort(cohort);
    setShowAddMemberModal(true);
  }

  const enrolledUserIds = new Set(members.map((m) => m.user_id));
  const unenrolledTrainees = availableTrainees.filter((t) => !enrolledUserIds.has(t.id));

  if (loading) return <Card className="p-6"><p className="text-body-m text-muted">Loading cohorts…</p></Card>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-h3">Cohorts</h2>
        <Button onClick={openCreateModal}>Create Cohort</Button>
      </div>

      {cohorts.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-body-m text-muted">No cohorts yet. Create one to schedule a group of trainees.</p>
        </Card>
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <th>Cohort</th>
                <th>Schedule</th>
                <th>Members</th>
                <th>Status</th>
                <th className="w-32">Actions</th>
              </tr>
            </thead>
            <tbody>
              {cohorts.map((cohort) => (
                <tr key={cohort.id}>
                  <td>
                    <div>
                      <p className="text-body-m font-medium">{cohort.title}</p>
                      {cohort.description && (
                        <p className="text-body-s text-muted line-clamp-1">{cohort.description}</p>
                      )}
                    </div>
                  </td>
                  <td className="text-body-s">
                    {cohort.start_date && cohort.end_date ? (
                      <>
                        {formatDateDisplay(cohort.start_date)} – {formatDateDisplay(cohort.end_date)}
                      </>
                    ) : cohort.start_date ? (
                      <>From {formatDateDisplay(cohort.start_date)}</>
                    ) : cohort.end_date ? (
                      <>Until {formatDateDisplay(cohort.end_date)}</>
                    ) : (
                      <span className="text-muted">No dates set</span>
                    )}
                  </td>
                  <td className="text-body-m">{members.length}</td>
                  <td>
                    {cohortIsActive(cohort) ? (
                      <Badge tone="success">Active</Badge>
                    ) : cohort.start_date && new Date(cohort.start_date) > new Date() ? (
                      <Badge tone="neutral">Upcoming</Badge>
                    ) : (
                      <Badge tone="warning">Ended</Badge>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="ghost" onClick={() => openEditModal(cohort)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => openAddMemberModal(cohort)}>
                        + Members
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => handleDelete(cohort.id)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {/* Cohort Members Detail */}
      {selectedCohort && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-h4">Members: {selectedCohort.title}</h3>
            <Button size="sm" onClick={() => setSelectedCohort(null)}>
              Back
            </Button>
          </div>
          {membersLoading ? (
            <p className="text-body-m text-muted">Loading members…</p>
          ) : members.length === 0 ? (
            <p className="text-body-m text-muted p-4">No members yet. Add trainees to this cohort.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Trainee</th>
                  <th>Enrolled</th>
                  <th className="w-24">Action</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => {
                  const trainee = availableTrainees.find((t) => t.id === member.user_id);
                  return (
                    <tr key={member.id}>
                      <td className="text-body-m">{trainee?.full_name ?? member.user_id}</td>
                      <td className="text-body-s text-muted">{formatDateDisplay(member.enrolled_at)}</td>
                      <td>
                        <Button size="sm" variant="danger" onClick={() => handleRemoveMember(member.user_id)}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {/* Create Cohort Modal */}
      <Modal open={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create Cohort">
        <div className="space-y-4">
          <Input
            label="Title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={3}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Start Date"
              type="date"
              value={formData.start_date}
              onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
            />
            <Input
              label="End Date"
              type="date"
              value={formData.end_date}
              onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowCreateModal(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={!formData.title}>Create</Button>
          </div>
        </div>
      </Modal>

      {/* Edit Cohort Modal */}
      <Modal open={showEditModal} onClose={() => setShowEditModal(false)} title="Edit Cohort">
        <div className="space-y-4">
          <Input
            label="Title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={3}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Start Date"
              type="date"
              value={formData.start_date}
              onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
            />
            <Input
              label="End Date"
              type="date"
              value={formData.end_date}
              onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>Cancel</Button>
            <Button onClick={handleUpdate} disabled={!formData.title}>Save</Button>
          </div>
        </div>
      </Modal>

      {/* Add Members Modal */}
      <Modal open={showAddMemberModal} onClose={() => setShowAddMemberModal(false)} title="Add Members">
        <div className="space-y-4 max-h-96 overflow-y-auto">
          {unenrolledTrainees.length === 0 ? (
            <p className="text-body-m text-muted">All trainees are already in this cohort.</p>
          ) : (
            <>
              <p className="text-body-s text-muted">Select trainees to add:</p>
              {unenrolledTrainees.map((trainee) => (
                <label key={trainee.id} className="flex items-center gap-3 p-2 hover:bg-subtle rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedTrainees.includes(trainee.id)}
                    onChange={(e) =>
                      setSelectedTrainees(
                        e.target.checked
                          ? [...selectedTrainees, trainee.id]
                          : selectedTrainees.filter((id) => id !== trainee.id)
                      )
                    }
                    className="checkbox"
                  />
                  <span className="text-body-m">{trainee.full_name ?? trainee.email}</span>
                </label>
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setShowAddMemberModal(false)}>Cancel</Button>
                <Button onClick={handleAddMembers} disabled={selectedTrainees.length === 0}>
                  Add {selectedTrainees.length} Trainee(s)
                </Button>
              </div>
            </>
          )}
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