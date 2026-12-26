import { useEffect, useState } from 'react';
import { CalendarPlus, ChevronDown, ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';

/**
 * Shared meeting tools for project group chats (advisor + examiner channels).
 * Used from the chat header and from inside the video meeting overlay, so
 * scheduling and attendance behave identically in both places.
 */

export function ScheduleMeetingModal({ open, onClose, form, onFormChange, onSubmit, busy, channelLabel }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Set meeting schedule"
      description={`Schedule a group meeting with the project team. The reminder is posted in this ${channelLabel} chat and every group member is notified.`}
      overlayClassName="z-[60]"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date" htmlFor="meeting-schedule-date" required>
            <Input
              id="meeting-schedule-date"
              type="date"
              required
              value={form.date}
              onChange={(event) => onFormChange({ ...form, date: event.target.value })}
            />
          </Field>
          <Field label="Time" htmlFor="meeting-schedule-time" required>
            <Input
              id="meeting-schedule-time"
              type="time"
              required
              value={form.time}
              onChange={(event) => onFormChange({ ...form, time: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Meeting topic" htmlFor="meeting-schedule-topic" required>
          <Input
            id="meeting-schedule-topic"
            required
            value={form.topic}
            onChange={(event) => onFormChange({ ...form, topic: event.target.value })}
            placeholder="e.g. Proposal review, progress check"
          />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            leftIcon={CalendarPlus}
            loading={busy}
            disabled={!form.date || !form.time || !form.topic.trim()}
          >
            Send meeting reminder
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function AttendanceCheckModal({ open, onClose, meetings, users, onSave, busyId, onSchedule, channelLabel }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Attendance check"
      description={`Mark attendance for scheduled ${channelLabel} group meetings. Records are saved per group member.`}
      overlayClassName="z-[60]"
      size="lg"
    >
      {meetings.length ? (
        <div className="space-y-3">
          {meetings.map((records) => (
            <GroupMeetingAttendance
              key={records[0].meetingId}
              records={records}
              users={users}
              onSave={onSave}
              busy={busyId === records[0].meetingId}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <EmptyState
            icon={ClipboardCheck}
            title="No scheduled meeting yet"
            description="Schedule a group meeting first, then come back here to mark who attended."
          />
          <div className="flex justify-center">
            <Button type="button" leftIcon={CalendarPlus} onClick={onSchedule}>
              Set meeting schedule
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function GroupMeetingAttendance({ records, users, onSave, busy }) {
  const meetingId = records[0].meetingId;
  const statusKey = records.map((record) => `${record.userId}:${record.attendance}`).join('|');
  const pendingCount = records.filter((record) => record.attendance === 'Pending').length;
  const [attendance, setAttendance] = useState(() => Object.fromEntries(records.map((record) => [record.userId, record.attendance === 'Pending' ? '' : record.attendance])));
  useEffect(() => {
    setAttendance(Object.fromEntries(records.map((record) => [record.userId, record.attendance === 'Pending' ? '' : record.attendance])));
  }, [meetingId, statusKey]);
  const submit = (event) => {
    event.preventDefault();
    void onSave(meetingId, attendance);
  };
  return (
    <Card>
      <details className="group" open={pendingCount > 0}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className="min-w-0">
            <span className="block text-sm font-semibold">Attendance · {records[0].topic}</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {records[0].date}{records[0].time ? ` · ${records[0].time}` : ''} · {pendingCount ? `${pendingCount} pending` : 'Recorded'}
            </span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <CardContent>
          <form onSubmit={submit} className="space-y-3">
            {records.map((record) => (
              <Field
                key={record.userId}
                label={users.find((user) => user.id === record.userId)?.name ?? 'Former student'}
                htmlFor={`attendance-${meetingId}-${record.userId}`}
              >
                <Select
                  id={`attendance-${meetingId}-${record.userId}`}
                  value={attendance[record.userId] ?? ''}
                  onChange={(event) => setAttendance((current) => ({ ...current, [record.userId]: event.target.value }))}
                  required
                >
                  <option value="">Select attendance</option>
                  <option>Attended</option>
                  <option>Absent</option>
                  <option>Excused</option>
                </Select>
              </Field>
            ))}
            <Button size="sm" type="submit" loading={busy} disabled={records.some((record) => !attendance[record.userId])}>
              Save group attendance
            </Button>
          </form>
        </CardContent>
      </details>
    </Card>
  );
}
