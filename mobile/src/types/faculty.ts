export interface FacultyAssignment {
  departmentId: string;
  yearId: string;
  subjectId?: string;
  classId?: string;
}

export interface FacultyProfile {
  id: string;
  userId?: string;
  name: string;
  username: string;
  role: 'faculty';
  isActive: boolean;
  mustChangePassword?: boolean;
  departmentIds: string[];
  yearIds: string[];
  subjectIds: string[];
  classIds: string[];
  assignments: FacultyAssignment[];
  createdAt: string;
  updatedAt: string;
}

export interface FacultyDashboardData {
  faculty: FacultyProfile;
  departments: { id: string; name: string }[];
  years: { id: string; departmentId: string; name: string }[];
  subjects: {
    id: string;
    departmentId: string;
    yearId: string;
    name: string;
    code: string | null;
  }[];
  classes: {
    id: string;
    departmentId: string;
    yearId: string;
    name: string;
    studentCount?: number;
  }[];
}
