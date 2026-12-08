import type {
  Attachment,
  MaintenanceRequest,
  Page,
} from '../features/requests/types';
import type { Notification } from '../features/notifications/api/notifications-api';
import type { ReporterWork } from '../features/requests/types';
import type { AuthUser } from '../features/auth/types';
export const reporter: AuthUser = {
  id: 1,
  fullName: 'Campus Reporter',
  email: 'reporter@university.example',
  department: 'Engineering',
  role: 'REPORTER',
};
export const building = {
  id: 10,
  code: 'SCI',
  name: 'Science Hall',
  active: true,
};
export const otherBuilding = {
  id: 11,
  code: 'LIB',
  name: 'North Library',
  active: true,
};
export const category = {
  id: 20,
  code: 'ELECTRICAL',
  name: 'Electrical',
  active: true,
};
export const room = {
  id: 30,
  code: '204',
  name: 'Lecture Hall 204',
  active: true,
  buildingId: 10,
  available: true,
};
export const request: MaintenanceRequest = {
  id: 42,
  reporterId: 1,
  title: 'Flickering classroom lighting',
  description: 'The ceiling lights flicker continuously during lectures.',
  building,
  room,
  category,
  suggestedPriority: 'HIGH',
  priority: 'MEDIUM',
  status: 'OPEN',
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-07T09:00:00.123456Z',
};
export function page<T>(
  content: T[],
  current = 0,
  totalElements = content.length,
  size = 20,
): Page<T> {
  return {
    content,
    page: current,
    size,
    totalElements,
    totalPages: Math.ceil(totalElements / size),
  };
}
export const notification: Notification = {
  id: 70,
  requestId: 42,
  eventType: 'COMMENT',
  title: 'Maintenance activity',
  message: 'There is an update to your maintenance activity.',
  createdAt: '2026-12-07T10:00:00Z',
  readAt: null,
  requestAccessible: true,
};
export const attachment: Attachment = {
  id: 90,
  requestId: 42,
  uploadedBy: 1,
  purpose: 'ISSUE_PHOTO',
  assignmentId: null,
  filename: 'light.png',
  mediaType: 'image/png',
  sizeBytes: 128,
  createdAt: request.createdAt,
};
export const reporterWork: ReporterWork = {
  currentAssignment: null,
  currentResolutionAssignmentId: null,
  resolutions: page([]),
};
export const resolutionEpisode: ReporterWork['resolutions']['content'][number] =
  {
    assignmentId: 8,
    technician: { id: 2, fullName: 'Alex Technician' },
    resolvedAt: request.updatedAt,
    summary: 'Replaced the light and tested operation.',
    evidence: [attachment],
  };
