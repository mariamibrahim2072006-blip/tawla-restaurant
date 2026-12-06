import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Field, Modal, SectionTitle, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { ROLES, ROLE_LABEL, money, arDate } from '../lib/format';

type Employee = {
  id: number; full_name: string | null; user_name: string | null; position: string | null; department: string | null;
  status: string; salary: string | null; salary_period: string; branch_name: string | null; branch_id: number;
  phone: string | null; hire_date: string | null; documents_count: number; open_attendance_id: number | null;
  emergency_name: string | null; emergency_phone: string | null; notes: string | null; national_id: string | null;
  address: string | null; user_id: number | null;
};
type Att = {
  id: number; employee: string | null; position: string | null; check_in: string | null; check_out: string | null;
  hours: string | null; day_status: string; minutes_late: number; overtime_minutes: number; break_minutes: number;
  breaks_count: number; open_break_id: number | null; open_break_at: string | null; work_date: string | null;
};
type AttSummary = { present: number; late: number; absent: number; late_minutes: number; overtime_minutes: number; break_minutes: number };
type Absent = { employee_id: number; employee: string | null; position: string | null; shift_name: string | null; starts_at: string | null };
type PeriodRow = { employee_id: number; employee: string | null; position: string | null; days_present: number; late_days: number;
  late_minutes: number; absent_days: number; overtime_minutes: number; break_minutes: number; hours: string | null };
type Doc = { id: number; title: string; kind: string | null; reference: string | null; issued_on: string | null; expires_on: string | null };
type Shift = { id: number; name: string; starts_at: string; ends_at: string; upcoming: number };
type Assignment = { id: number; employee_id: number; shift_id: number | null; work_date: string; status: string;
  employee: string | null; position: string | null; shift_name: string | null; starts_at: string | null; ends_at: string | null };
type SchedEmp = { id: number; employee: string | null; position: string | null; status: string };
type Holiday = { id: number; name: string; holiday_date: string; kind: string };
type Swap = { id: number; from_employee: string | null; to_employee: string | null; shift_name: string | null;
  work_date: string; status: string; note: string | null; employee_shift_id: number };
type Leave = { id: number; employee: string | null; kind: string; from_date: string; to_date: string; days: number;
  status: string; reason: string | null };
type PayRun = { id: number; period_start: string; period_end: string; status: string; total_gross: string | null;
  total_deductions: string | null; total_net: string | null; employees: number; note: string | null };
type PayItem = { id: number; employee_id: number; employee: string | null; position: string | null; base: string; overtime_pay: string;
  bonus: string; absence_deduction: string; other_deduction: string; gross: string; deductions: string; net: string;
  days_present: string; days_absent: string; days_leave: string; overtime_minutes: number; hours: string; note: string | null };
type PayAdj = { id: number; employee_id: number; employee: string | null; kind: string; label: string; amount: string };
type Payslip = PayItem & { period_start: string; period_end: string; run_status: string; branch_name: string | null;
  department: string | null; adjustments: { kind: string; label: string; amount: string }[]; restaurant: string };
type PayReport = { totals: { gross: string; deductions: string; net: string; runs: number } };
type Task = { id: number; employee: string | null; position: string | null; title: string; description: string | null;
  due_date: string | null; priority: string; status: string; completed_at: string | null; late: boolean };
type Evaluation = { id: number; employee: string | null; position: string | null; period_start: string | null;
  period_end: string | null; rating: number; strengths: string | null; improvements: string | null; created_at: string };
type Productivity = { employee_id: number; employee: string | null; position: string | null; days_present: number;
  late_minutes: number; overtime_minutes: number; hours: string; tasks_total: number; tasks_done: number;
  tasks_late: number; orders: number; sales: string };
type Activity = { id: number; action: string; entity: string | null; actor: string; created_at: string };

const TASK_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'معلقة', cls: 'bg-amber-100 text-amber-700' },
  in_progress: { label: 'جارية', cls: 'bg-cream-100 text-ink-600' },
  done: { label: 'منجزة', cls: 'bg-emerald-100 text-emerald-700' },
  cancelled: { label: 'ملغاة', cls: 'bg-ink-100 text-ink-500' },
};
const PRIORITY: Record<string, string> = { low: 'منخفضة', normal: 'عادية', high: 'عالية' };
const ACTION_LABEL: Record<string, string> = {
  'hr.task.create': 'مهمة جديدة', 'hr.evaluation.create': 'تقييم أداء', 'hr.employee.create': 'موظف جديد',
  'hr.schedule.assign': 'إسناد شيفت', 'hr.schedule.bulk': 'جدول أسبوعي', 'hr.swap.request': 'طلب تبديل',
  'hr.swap.decide': 'قرار تبديل', 'hr.leave.request': 'طلب إجازة', 'hr.leave.decide': 'قرار إجازة',
  'hr.attendance.in': 'تسجيل حضور', 'hr.attendance.out': 'تسجيل انصراف', 'hr.attendance.absent': 'تسجيل غياب',
  'hr.attendance.break': 'استراحة', 'hr.payroll.run': 'مسيّر رواتب', 'hr.payroll.approve': 'اعتماد مسيّر',
  'hr.payroll.pay': 'صرف رواتب', 'hr.payroll.adjust': 'بند راتب', 'hr.shift.create': 'شيفت جديد',
  'auth.login': 'دخول', 'auth.login.failed': 'دخول فاشل', 'authz.denied': 'محاولة غير مصرح بها',
};

const RUN_STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: 'مسودة', cls: 'bg-amber-100 text-amber-700' },
  approved: { label: 'معتمد', cls: 'bg-emerald-100 text-emerald-700' },
  paid: { label: 'مدفوع', cls: 'bg-ink-100 text-ink-600' },
  cancelled: { label: 'ملغي', cls: 'bg-rose-100 text-rose-600' },
};

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const startOfWeek = (d: Date) => {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 1) % 7));
  return x;
};
const LEAVE_KIND: Record<string, string> = { annual: 'سنوية', sick: 'مرضية', unpaid: 'بدون راتب', emergency: 'طارئة', maternity: 'وضع', other: 'أخرى' };
const REQ_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'معلق', cls: 'bg-amber-100 text-amber-700' },
  approved: { label: 'مقبول', cls: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'مرفوض', cls: 'bg-rose-100 text-rose-600' },
  cancelled: { label: 'ملغي', cls: 'bg-ink-100 text-ink-500' },
};

const EMP_STATUS: Record<string, { label: string; cls: string }> = {
  active: { label: 'على رأس العمل', cls: 'bg-emerald-100 text-emerald-700' },
  on_leave: { label: 'في إجازة', cls: 'bg-amber-100 text-amber-700' },
  suspended: { label: 'موقوف', cls: 'bg-rose-100 text-rose-600' },
  terminated: { label: 'منتهي الخدمة', cls: 'bg-ink-100 text-ink-500' },
};

const PERIOD: Record<string, string> = { hour: 'بالساعة', day: 'باليوم', month: 'بالشهر' };

export default function StaffPage() {
  const { data, refresh } = useStore();
  const { push } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', pin: '', role: 'cashier' });
  const [edit, setEdit] = useState<{ id: number; name: string; pin: string; role: string } | null>(null);
  const [s, setS] = useState<Record<string, string>>({ ...(data?.settings || {}) });

  const staff = data?.staff || [];
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [branches, setBranches] = useState<{ id: number; name: string }[]>([]);
  const [attendance, setAttendance] = useState<Att[]>([]);
  const [attSummary, setAttSummary] = useState<AttSummary | null>(null);
  const [absent, setAbsent] = useState<Absent[]>([]);
  const [period, setPeriod] = useState<PeriodRow[]>([]);
  const [periodDays, setPeriodDays] = useState(7);
  const [attDate, setAttDate] = useState('');
  const [empOpen, setEmpOpen] = useState(false);
  const [empEdit, setEmpEdit] = useState<Employee | null>(null);
  const [ef, setEf] = useState({
    full_name: '', position: '', department: '', phone: '', address: '', branch_id: '', hire_date: '',
    salary: '', salary_period: 'month', national_id: '', emergency_name: '', emergency_phone: '', status: 'active', notes: '',
  });
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [schedEmps, setSchedEmps] = useState<SchedEmp[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [weekStart, setWeekStart] = useState(() => isoDay(startOfWeek(new Date())));
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holidayList, setHolidayList] = useState<Holiday[]>([]);
  const [swaps, setSwaps] = useState<Swap[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [shiftForm, setShiftForm] = useState({ name: '', starts_at: '10:00', ends_at: '18:00' });
  const [holForm, setHolForm] = useState({ name: '', holiday_date: '', kind: 'public' });
  const [swapForm, setSwapForm] = useState({ employee_shift_id: '', to_employee_id: '', note: '' });
  const [leaveForm, setLeaveForm] = useState({ employee_id: '', kind: 'annual', from_date: '', to_date: '', reason: '' });
  const [runs, setRuns] = useState<PayRun[]>([]);
  const [payReport, setPayReport] = useState<PayReport | null>(null);
  const [runDetail, setRunDetail] = useState<{ run: PayRun; items: PayItem[]; adjustments: PayAdj[] } | null>(null);
  const [payForm, setPayForm] = useState({ period_start: '', period_end: '' });
  const [adjForm, setAdjForm] = useState({ employee_id: '', kind: 'bonus', label: '', amount: '' });
  const [slip, setSlip] = useState<Payslip | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [productivity, setProductivity] = useState<Productivity[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [taskForm, setTaskForm] = useState({ employee_id: '', title: '', due_date: '', priority: 'normal' });
  const [evalForm, setEvalForm] = useState({ employee_id: '', period_start: '', period_end: '', rating: '4', strengths: '', improvements: '' });
  const [swapOpen, setSwapOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [docFor, setDocFor] = useState<Employee | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [df, setDf] = useState({ title: '', kind: '', reference: '', expires_on: '' });

  const loadHr = useCallback(async () => {
    try {
      const res = await api<{ employees: Employee[]; branches: { id: number; name: string }[] }>('/hr/employees');
      setEmployees(res.employees);
      setBranches(res.branches);
    } catch {}
  }, []);
  const loadAttendance = useCallback(async (date = '') => {
    try {
      const res = await api<{ attendance: Att[]; summary: AttSummary; absent: Absent[] }>(`/hr/attendance${date ? `?date=${date}` : ''}`);
      setAttendance(res.attendance);
      setAttSummary(res.summary);
      setAbsent(res.absent || []);
    } catch {}
  }, []);
  const loadPeriod = useCallback(async (days = 7) => {
    try {
      const res = await api<{ rows: PeriodRow[] }>(`/hr/attendance/summary?days=${days}`);
      setPeriod(res.rows);
    } catch {}
  }, []);
  useEffect(() => { loadHr(); loadAttendance(); loadPeriod(); }, [loadHr, loadAttendance, loadPeriod]);
  const loadShifts = useCallback(async () => {
    try {
      const res = await api<{ shifts: Shift[] }>('/hr/shifts');
      setShifts(res.shifts);
    } catch {}
  }, []);
  const loadSchedule = useCallback(async (ws: string) => {
    try {
      const from = new Date(ws + 'T00:00:00');
      const to = new Date(from);
      to.setDate(to.getDate() + 6);
      const res = await api<{ assignments: Assignment[]; employees: SchedEmp[]; holidays: Holiday[] }>(
        `/hr/schedule?from=${ws}&to=${isoDay(to)}`);
      setAssignments(res.assignments);
      setSchedEmps(res.employees);
      setHolidays(res.holidays);
    } catch {}
  }, []);
  const loadHolidays = useCallback(async () => {
    try {
      const res = await api<{ holidays: Holiday[] }>('/hr/holidays');
      setHolidayList(res.holidays);
    } catch {}
  }, []);
  const loadRequests = useCallback(async () => {
    try {
      const [sw, lv] = await Promise.all([
        api<{ swaps: Swap[] }>('/hr/swaps'),
        api<{ leaves: Leave[] }>('/hr/leaves'),
      ]);
      setSwaps(sw.swaps);
      setLeaves(lv.leaves);
    } catch {}
  }, []);
  useEffect(() => { loadShifts(); loadSchedule(weekStart); loadRequests(); loadHolidays(); }, [loadShifts, loadSchedule, loadRequests, loadHolidays]);

  const loadPayroll = useCallback(async () => {
    try {
      const [rs, rep] = await Promise.all([
        api<{ runs: PayRun[] }>('/hr/payroll'),
        api<PayReport>('/hr/payroll/report'),
      ]);
      setRuns(rs.runs);
      setPayReport(rep);
    } catch {}
  }, []);
  useEffect(() => { loadPayroll(); }, [loadPayroll]);

  const openRun = async (id: number) => {
    try {
      const res = await api<{ run: PayRun; items: PayItem[]; adjustments: PayAdj[] }>(`/hr/payroll/${id}`);
      setRunDetail(res);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const createRun = async () => {
    if (!payForm.period_start || !payForm.period_end) return push('اختر فترة الرواتب', 'err');
    try {
      await api('/hr/payroll/run', { method: 'POST', body: payForm });
      setPayForm({ period_start: '', period_end: '' });
      await loadPayroll();
      push('تم إنشاء مسيّر الرواتب');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const addAdjust = async () => {
    if (!runDetail) return;
    if (!adjForm.employee_id || !adjForm.label.trim() || !Number(adjForm.amount)) return push('الموظف والبيان والمبلغ مطلوبون', 'err');
    try {
      await api(`/hr/payroll/${runDetail.run.id}/adjust`, { method: 'POST', body: { ...adjForm, employee_id: Number(adjForm.employee_id), amount: Number(adjForm.amount) } });
      setAdjForm({ employee_id: '', kind: 'bonus', label: '', amount: '' });
      await openRun(runDetail.run.id);
      await loadPayroll();
      push('تم إضافة البند');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const payAction = async (action: 'approve' | 'pay') => {
    if (!runDetail) return;
    try {
      await api(`/hr/payroll/${runDetail.run.id}/${action}`, { method: 'POST', body: {} });
      await openRun(runDetail.run.id);
      await loadPayroll();
      push(action === 'approve' ? 'تم اعتماد المسيّر' : 'تم تسجيل الصرف');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const openSlip = async (employeeId: number) => {
    if (!runDetail) return;
    try {
      const res = await api<{ payslip: Payslip }>(`/hr/payroll/${runDetail.run.id}/payslip/${employeeId}`);
      setSlip(res.payslip);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const loadTeam = useCallback(async () => {
    try {
      const [tk, ev, pr, ac] = await Promise.all([
        api<{ tasks: Task[] }>('/hr/tasks'),
        api<{ evaluations: Evaluation[] }>('/hr/evaluations'),
        api<{ rows: Productivity[] }>('/hr/productivity?days=30'),
        api<{ activity: Activity[] }>('/hr/activity?limit=40'),
      ]);
      setTasks(tk.tasks);
      setEvaluations(ev.evaluations);
      setProductivity(pr.rows);
      setActivity(ac.activity);
    } catch {}
  }, []);
  useEffect(() => { loadTeam(); }, [loadTeam]);

  const addTask = async () => {
    if (!taskForm.employee_id || !taskForm.title.trim()) return push('الموظف وعنوان المهمة مطلوبان', 'err');
    try {
      await api('/hr/tasks', { method: 'POST', body: { ...taskForm, employee_id: Number(taskForm.employee_id), due_date: taskForm.due_date || null } });
      setTaskForm({ employee_id: '', title: '', due_date: '', priority: 'normal' });
      await loadTeam();
      push('تم إسناد المهمة');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const setTaskStatus = async (id: number, status: string) => {
    try {
      await api(`/hr/tasks/${id}/status`, { method: 'POST', body: { status } });
      await loadTeam();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const addEvaluation = async () => {
    if (!evalForm.employee_id) return push('اختر الموظف', 'err');
    try {
      await api('/hr/evaluations', {
        method: 'POST',
        body: { ...evalForm, employee_id: Number(evalForm.employee_id), rating: Number(evalForm.rating),
          period_start: evalForm.period_start || null, period_end: evalForm.period_end || null },
      });
      setEvalForm({ employee_id: '', period_start: '', period_end: '', rating: '4', strengths: '', improvements: '' });
      await loadTeam();
      push('تم حفظ التقييم');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const weekDays = (() => {
    const base = new Date(weekStart + 'T00:00:00');
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(d.getDate() + i);
      return isoDay(d);
    });
  })();

  const shiftOn = (employeeId: number, day: string) => {
    const a = assignments.find((x) => x.employee_id === employeeId && String(x.work_date).slice(0, 10) === day);
    return a ? String(a.shift_id || '') : '';
  };

  const setCell = async (employeeId: number, day: string, shiftId: string) => {
    try {
      const existing = assignments.find((x) => x.employee_id === employeeId && String(x.work_date).slice(0, 10) === day);
      if (!shiftId) {
        if (existing) await api(`/hr/schedule/${existing.id}`, { method: 'DELETE' });
      } else {
        await api('/hr/schedule', { method: 'POST', body: { employee_id: employeeId, shift_id: Number(shiftId), work_date: day } });
      }
      await loadSchedule(weekStart);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const addShift = async () => {
    if (!shiftForm.name.trim()) return push('اسم الشيفت مطلوب', 'err');
    try {
      await api('/hr/shifts', { method: 'POST', body: shiftForm });
      setShiftForm({ name: '', starts_at: '10:00', ends_at: '18:00' });
      await loadShifts();
      push('تمت إضافة الشيفت');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const addHoliday = async () => {
    if (!holForm.name.trim() || !holForm.holiday_date) return push('اسم العطلة وتاريخها مطلوبان', 'err');
    try {
      await api('/hr/holidays', { method: 'POST', body: holForm });
      setHolForm({ name: '', holiday_date: '', kind: 'public' });
      await loadHolidays();
      await loadSchedule(weekStart);
      push('تمت إضافة العطلة');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const delHoliday = async (id: number) => {
    try {
      await api(`/hr/holidays/${id}`, { method: 'DELETE' });
      await loadHolidays();
      await loadSchedule(weekStart);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const requestSwap = async () => {
    if (!swapForm.employee_shift_id || !swapForm.to_employee_id) return push('اختر الشيفت والموظف البديل', 'err');
    try {
      await api('/hr/swaps', { method: 'POST', body: { ...swapForm, employee_shift_id: Number(swapForm.employee_shift_id), to_employee_id: Number(swapForm.to_employee_id) } });
      setSwapOpen(false);
      setSwapForm({ employee_shift_id: '', to_employee_id: '', note: '' });
      await loadRequests();
      push('تم إرسال طلب التبديل');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const decideSwap = async (id: number, decision: 'approved' | 'rejected') => {
    try {
      await api(`/hr/swaps/${id}/decide`, { method: 'POST', body: { decision } });
      await loadRequests();
      await loadSchedule(weekStart);
      push(decision === 'approved' ? 'تم اعتماد التبديل' : 'تم رفض التبديل');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const requestLeave = async () => {
    if (!leaveForm.employee_id || !leaveForm.from_date || !leaveForm.to_date) return push('الموظف والتواريخ مطلوبة', 'err');
    try {
      await api('/hr/leaves', { method: 'POST', body: { ...leaveForm, employee_id: Number(leaveForm.employee_id) } });
      setLeaveOpen(false);
      setLeaveForm({ employee_id: '', kind: 'annual', from_date: '', to_date: '', reason: '' });
      await loadRequests();
      push('تم إرسال طلب الإجازة');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const decideLeave = async (id: number, decision: 'approved' | 'rejected') => {
    try {
      await api(`/hr/leaves/${id}/decide`, { method: 'POST', body: { decision } });
      await loadRequests();
      await loadAttendance(attDate);
      push(decision === 'approved' ? 'تم اعتماد الإجازة' : 'تم رفض الإجازة');
    } catch (e: any) {
      push(e.message, 'err');
    }
  };


  const saveEmployee = async () => {
    if (ef.full_name.trim().length < 2) return push('اسم الموظف مطلوب', 'err');
    try {
      const body: any = { ...ef, branch_id: Number(ef.branch_id) || null, salary: ef.salary === '' ? null : Number(ef.salary) };
      if (empEdit) await api(`/hr/employees/${empEdit.id}`, { method: 'PATCH', body });
      else await api('/hr/employees', { method: 'POST', body });
      push(empEdit ? 'تم تحديث بيانات الموظف' : 'تمت إضافة الموظف');
      setEmpOpen(false);
      setEmpEdit(null);
      await loadHr();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const openEmployee = (emp: Employee | null) => {
    setEmpEdit(emp);
    setEf(emp ? {
      full_name: emp.full_name || '', position: emp.position || '', department: emp.department || '',
      phone: emp.phone || '', address: emp.address || '', branch_id: String(emp.branch_id || ''),
      hire_date: emp.hire_date ? String(emp.hire_date).slice(0, 10) : '', salary: emp.salary ? String(Number(emp.salary)) : '',
      salary_period: emp.salary_period || 'month', national_id: emp.national_id || '',
      emergency_name: emp.emergency_name || '', emergency_phone: emp.emergency_phone || '',
      status: emp.status || 'active', notes: emp.notes || '',
    } : {
      full_name: '', position: '', department: '', phone: '', address: '', branch_id: '', hire_date: '',
      salary: '', salary_period: 'month', national_id: '', emergency_name: '', emergency_phone: '', status: 'active', notes: '',
    });
    setEmpOpen(true);
  };

  const punch = async (emp: Employee, dir: 'in' | 'out') => {
    try {
      await api(`/hr/attendance/clock-${dir}`, { method: 'POST', body: { employee_id: emp.id } });
      push(dir === 'in' ? 'تم تسجيل الحضور' : 'تم تسجيل الانصراف');
      await loadHr();
      await loadAttendance(attDate);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const toggleBreak = async (a: Att) => {
    try {
      await api(`/hr/attendance/${a.id}/break`, { method: 'POST', body: { action: a.open_break_id ? 'end' : 'start' } });
      push(a.open_break_id ? 'انتهت الاستراحة' : 'بدأت الاستراحة');
      await loadAttendance(attDate);
      await loadPeriod(periodDays);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const markAbsent = async (employeeId: number) => {
    try {
      await api('/hr/attendance/absent', { method: 'POST', body: { employee_id: employeeId, date: attDate || undefined } });
      push('تم تسجيل الغياب');
      await loadAttendance(attDate);
      await loadPeriod(periodDays);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const openDocs = async (emp: Employee) => {
    setDocFor(emp);
    setDf({ title: '', kind: '', reference: '', expires_on: '' });
    try {
      const res = await api<{ documents: Doc[] }>(`/hr/employees/${emp.id}/documents`);
      setDocs(res.documents);
    } catch {}
  };

  const addDoc = async () => {
    if (!docFor) return;
    if (!df.title.trim()) return push('اسم المستند مطلوب', 'err');
    try {
      await api(`/hr/employees/${docFor.id}/documents`, { method: 'POST', body: { ...df, expires_on: df.expires_on || null } });
      const res = await api<{ documents: Doc[] }>(`/hr/employees/${docFor.id}/documents`);
      setDocs(res.documents);
      setDf({ title: '', kind: '', reference: '', expires_on: '' });
      push('تم حفظ المستند');
      await loadHr();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const add = async () => {
    try {
      await api('/staff', { method: 'POST', body: form });
      push('تمت إضافة الموظف');
      setAddOpen(false);
      setForm({ name: '', pin: '', role: 'cashier' });
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const saveEdit = async () => {
    if (!edit) return;
    try {
      await api(`/staff/${edit.id}`, { method: 'PATCH', body: { name: edit.name, pin: edit.pin || undefined, role: edit.role } });
      push('تم تحديث بيانات الموظف');
      setEdit(null);
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const toggle = async (id: number, active: boolean) => {
    try {
      await api(`/staff/${id}`, { method: 'PATCH', body: { active: !active } });
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const saveSettings = async () => {
    try {
      await api('/settings', { method: 'PATCH', body: s });
      push('تم حفظ الإعدادات');
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <Card className="p-5">
        <SectionTitle title="الموظفين" sub="كل موظف له رمز دخول خاص"
          action={<button className="btn-primary py-2" onClick={() => setAddOpen(true)}><Icon name="plus" className="w-4 h-4" /> إضافة</button>} />
        <div className="divide-y divide-ink-50">
          {staff.map((st) => (
            <div key={st.id} className="py-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-ember-500 text-white grid place-items-center font-extrabold">{st.name.slice(0, 1)}</div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-[14px]">{st.name}</div>
                <div className="text-[11px] text-ink-400">{ROLE_LABEL[st.role] || st.role} {st.active ? '' : '· موقوف'}</div>
              </div>
              <button onClick={() => setEdit({ id: st.id, name: st.name, pin: '', role: st.role })} className="p-2 rounded-lg text-ink-400 hover:bg-ink-50"><Icon name="edit" className="w-4 h-4" /></button>
              <button onClick={() => toggle(st.id, st.active)} className={`text-[11px] font-bold rounded-lg px-2.5 py-1.5 ${st.active ? 'bg-ink-50 text-ink-500' : 'bg-emerald-50 text-emerald-700'}`}>
                {st.active ? 'إيقاف' : 'تفعيل'}
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5 lg:col-span-2">
        <SectionTitle title="الموارد البشرية" sub="بيانات الموظفين، الراتب، المستندات والحضور"
          action={<button className="btn-primary py-2" onClick={() => openEmployee(null)}><Icon name="plus" className="w-4 h-4" /> موظف</button>} />
        <div className="divide-y divide-ink-50">
          {employees.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-ink-400">لا يوجد موظفون بعد</p>
          ) : employees.map((emp) => (
            <div key={emp.id} className="py-3 flex flex-wrap items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-ink-100 text-ink-600 grid place-items-center font-extrabold text-[13px]">
                {(emp.full_name || emp.user_name || '?').slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[14px]">{emp.full_name || emp.user_name}</span>
                  <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${EMP_STATUS[emp.status]?.cls || 'bg-ink-100 text-ink-600'}`}>
                    {EMP_STATUS[emp.status]?.label || emp.status}
                  </span>
                  {emp.department && <span className="text-[10px] text-ink-400">{emp.department}</span>}
                </div>
                <div className="text-[11px] text-ink-400">
                  {emp.position || 'بدون وظيفة'}
                  {emp.branch_name ? ` · ${emp.branch_name}` : ''}
                  {emp.salary ? ` · ${money(emp.salary, 'ج.م')} ${PERIOD[emp.salary_period] || ''}` : ' · بدون راتب مسجل'}
                  {emp.hire_date ? ` · من ${arDate(emp.hire_date)}` : ''}
                  {emp.phone ? ` · ${emp.phone}` : ''}
                </div>
                {(emp.emergency_name || emp.emergency_phone) && (
                  <div className="text-[11px] text-ink-400">في الطوارئ: {emp.emergency_name || ''} {emp.emergency_phone || ''}</div>
                )}
              </div>
              <button onClick={() => openDocs(emp)} className="text-[11px] font-bold rounded-lg px-2.5 py-1.5 bg-ink-50 text-ink-500 hover:bg-ink-100">
                مستندات ({emp.documents_count})
              </button>
              {emp.open_attendance_id ? (
                <button onClick={() => punch(emp, 'out')} className="text-[11px] font-bold rounded-lg px-2.5 py-1.5 bg-rose-50 text-rose-600">انصراف</button>
              ) : (
                <button onClick={() => punch(emp, 'in')} disabled={emp.status === 'terminated'}
                  className="text-[11px] font-bold rounded-lg px-2.5 py-1.5 bg-emerald-50 text-emerald-700 disabled:opacity-40">حضور</button>
              )}
              <button onClick={() => openEmployee(emp)} className="p-2 rounded-lg text-ink-400 hover:bg-ink-50"><Icon name="edit" className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5 lg:col-span-2">
        <SectionTitle title="الحضور والانصراف" sub="سجل اليوم، مع عدد الساعات والتأخير والإضافي"
          action={<input type="date" className="field !py-1.5 !px-2 !w-auto text-[12px]" value={attDate}
            onChange={(e) => { setAttDate(e.target.value); loadAttendance(e.target.value); }} />} />
        {attSummary && (
          <div className="flex flex-wrap gap-2 mb-3 text-[11px] font-bold">
            <span className="rounded-lg px-2.5 py-1 bg-emerald-50 text-emerald-700">حاضر {attSummary.present}</span>
            <span className="rounded-lg px-2.5 py-1 bg-amber-50 text-amber-700">متأخر {attSummary.late}</span>
            <span className="rounded-lg px-2.5 py-1 bg-rose-50 text-rose-600">غائب {attSummary.absent}</span>
            <span className="rounded-lg px-2.5 py-1 bg-cream-100 text-ink-600">تأخير {attSummary.late_minutes} د</span>
            <span className="rounded-lg px-2.5 py-1 bg-cream-100 text-ink-600">إضافي {attSummary.overtime_minutes} د</span>
            <span className="rounded-lg px-2.5 py-1 bg-cream-100 text-ink-600">استراحات {attSummary.break_minutes} د</span>
          </div>
        )}
        {attendance.length === 0 ? (
          <p className="py-6 text-center text-[12px] text-ink-400">لا توجد سجلات حضور لهذا اليوم</p>
        ) : (
          <div className="divide-y divide-ink-50">
            {attendance.map((a) => (
              <div key={a.id} className="py-2.5 flex flex-wrap items-center gap-2 text-[12px]">
                <span className="font-bold flex-1 min-w-[9rem]">{a.employee || '—'} <span className="text-ink-400 font-normal">{a.position || ''}</span></span>
                {a.day_status === 'absent' ? (
                  <span className="rounded-lg px-2 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-600">غائب</span>
                ) : a.day_status === 'late' ? (
                  <span className="rounded-lg px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-700">متأخر {a.minutes_late} د</span>
                ) : (
                  <span className="rounded-lg px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-700">حاضر</span>
                )}
                {a.check_in && <span className="num text-ink-500">{new Date(a.check_in).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span>}
                <span className="num text-ink-400">{a.check_out ? new Date(a.check_out).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : a.check_in ? 'لم يسجل انصراف' : '—'}</span>
                {a.check_in && !a.check_out && (
                  <button onClick={() => toggleBreak(a)}
                    className={`text-[10px] font-bold rounded-lg px-2 py-1 ${a.open_break_id ? 'bg-amber-100 text-amber-700' : 'bg-cream-100 text-ink-600'}`}>
                    {a.open_break_id ? 'إنهاء الاستراحة' : 'استراحة'}
                  </button>
                )}
                {a.break_minutes > 0 && <span className="num text-[10px] text-ink-400">استراحة {a.break_minutes} د</span>}
                <span className="num font-bold w-16 text-left">{a.hours ? `${a.hours} س` : '—'}</span>
                {a.overtime_minutes > 0 && <span className="num text-[10px] font-bold text-emerald-700">+{a.overtime_minutes} د إضافي</span>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <SectionTitle title="الغياب" sub={attDate ? `المجدولون بدون حضور في ${attDate}` : 'المجدولون اليوم بدون تسجيل حضور'} />
        {absent.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-ink-400">كل من عليه شيفت سجّل حضوره</p>
        ) : (
          <div className="divide-y divide-ink-50">
            {absent.map((x) => (
              <div key={x.employee_id} className="py-2 flex items-center gap-2 text-[12px]">
                <span className="font-bold flex-1">{x.employee || '—'} <span className="text-ink-400 font-normal">{x.shift_name || ''}</span></span>
                <button onClick={() => markAbsent(x.employee_id)}
                  className="text-[10px] font-bold rounded-lg px-2 py-1 bg-rose-50 text-rose-600">سجّل غياب</button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5 lg:col-span-2">
        <SectionTitle title="ملخص الحضور" sub="حضور، تأخير، غياب وإضافي لكل موظف"
          action={
            <select className="field !py-1.5 !px-2 !w-auto text-[12px]" value={periodDays}
              onChange={(e) => { const d = Number(e.target.value); setPeriodDays(d); loadPeriod(d); }}>
              <option value={7}>آخر ٧ أيام</option>
              <option value={30}>آخر ٣٠ يوم</option>
            </select>
          } />
        {period.length === 0 ? (
          <p className="py-6 text-center text-[12px] text-ink-400">لا توجد سجلات في هذه الفترة</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-ink-400 text-[11px]">
                  <th className="text-right font-bold py-1.5">الموظف</th>
                  <th className="text-center font-bold">أيام حضور</th>
                  <th className="text-center font-bold">أيام تأخير</th>
                  <th className="text-center font-bold">دقائق تأخير</th>
                  <th className="text-center font-bold">أيام غياب</th>
                  <th className="text-center font-bold">إضافي (د)</th>
                  <th className="text-center font-bold">ساعات العمل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-50">
                {period.map((r) => (
                  <tr key={r.employee_id}>
                    <td className="py-2 font-bold">{r.employee || '—'} <span className="text-ink-400 font-normal">{r.position || ''}</span></td>
                    <td className="text-center num">{r.days_present}</td>
                    <td className="text-center num text-amber-700">{r.late_days}</td>
                    <td className="text-center num text-amber-700">{r.late_minutes}</td>
                    <td className="text-center num text-rose-600">{r.absent_days}</td>
                    <td className="text-center num text-emerald-700">{r.overtime_minutes}</td>
                    <td className="text-center num font-bold">{r.hours || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-5 lg:col-span-2">
        <SectionTitle title="الرواتب" sub="مسيّرات الرواتب، المكافآت والخصومات"
          action={payReport ? <span className="num text-[11px] text-ink-500">صافي {Number(payReport.totals.net).toLocaleString('ar-EG')} ج.م · {payReport.totals.runs} مسيّر</span> : undefined} />
        {runs.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-ink-400">لا مسيّرات رواتب بعد</p>
        ) : (
          <div className="divide-y divide-ink-50">
            {runs.map((r) => (
              <button key={r.id} onClick={() => openRun(r.id)} className="w-full py-2 flex items-center gap-2 text-[12px] text-right">
                <span className="font-bold flex-1 num" dir="ltr">{String(r.period_start).slice(0, 10)} → {String(r.period_end).slice(0, 10)}</span>
                <span className="text-[10px] text-ink-400">{r.employees} موظف</span>
                <span className="num font-bold">{Number(r.total_net || 0).toLocaleString('ar-EG')} ج.م</span>
                <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${RUN_STATUS[r.status]?.cls || ''}`}>{RUN_STATUS[r.status]?.label || r.status}</span>
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Field label="من"><input className="field" type="date" value={payForm.period_start} onChange={(e) => setPayForm({ ...payForm, period_start: e.target.value })} /></Field>
          <Field label="إلى"><input className="field" type="date" value={payForm.period_end} onChange={(e) => setPayForm({ ...payForm, period_end: e.target.value })} /></Field>
        </div>
        <button className="btn-dark w-full mt-1" onClick={createRun}>إنشاء مسيّر رواتب</button>
      </Card>

      <Card className="p-5">
        <SectionTitle title="المهام" sub="مهام الفريق وحالة كل مهمة" />
        {tasks.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-ink-400">لا مهام مسندة</p>
        ) : (
          <div className="divide-y divide-ink-50 max-h-64 overflow-auto">
            {tasks.slice(0, 12).map((tk) => (
              <div key={tk.id} className="py-2 text-[12px]">
                <div className="flex items-center gap-2">
                  <span className="font-bold flex-1">{tk.title}</span>
                  <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${TASK_STATUS[tk.status]?.cls || ''}`}>{TASK_STATUS[tk.status]?.label || tk.status}</span>
                </div>
                <div className="flex items-center gap-2 mt-1 text-[10px] text-ink-400">
                  <span>{tk.employee || '—'}</span>
                  {tk.due_date && <span className="num" dir="ltr">· {String(tk.due_date).slice(0, 10)}</span>}
                  <span>· {PRIORITY[tk.priority] || tk.priority}</span>
                  {tk.late && <span className="text-rose-600 font-bold">· متأخرة</span>}
                  {tk.status !== 'done' && (
                    <button className="text-emerald-700 font-bold" onClick={() => setTaskStatus(tk.id, 'done')}>إنجاز</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Field label="الموظف">
            <select className="field" value={taskForm.employee_id} onChange={(e) => setTaskForm({ ...taskForm, employee_id: e.target.value })}>
              <option value="">اختر الموظف</option>
              {schedEmps.map((e) => <option key={e.id} value={e.id}>{e.employee}</option>)}
            </select>
          </Field>
          <Field label="الأولوية">
            <select className="field" value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>
              <option value="low">منخفضة</option>
              <option value="normal">عادية</option>
              <option value="high">عالية</option>
            </select>
          </Field>
        </div>
        <Field label="المهمة"><input className="field" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} placeholder="جرد المخزن، تنظيف الماكينة…" /></Field>
        <Field label="تاريخ الاستحقاق"><input className="field" type="date" value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} /></Field>
        <button className="btn-dark w-full" onClick={addTask}>إسناد مهمة</button>
      </Card>

      <Card className="p-5">
        <SectionTitle title="تقييمات الأداء" sub="تقييم دوري لكل موظف" />
        {evaluations.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-ink-400">لا تقييمات بعد</p>
        ) : (
          <div className="divide-y divide-ink-50 max-h-48 overflow-auto">
            {evaluations.map((ev) => (
              <div key={ev.id} className="py-2 text-[12px]">
                <div className="flex items-center gap-2">
                  <span className="font-bold flex-1">{ev.employee || '—'}</span>
                  <span className="num text-amber-600 font-bold">{'★'.repeat(ev.rating)}{'☆'.repeat(5 - ev.rating)}</span>
                </div>
                <p className="text-[10px] text-ink-400 mt-0.5">
                  {ev.period_start && ev.period_end ? <span className="num" dir="ltr">{String(ev.period_start).slice(0, 10)} → {String(ev.period_end).slice(0, 10)}</span> : 'بدون فترة'}
                  {ev.strengths ? ` · ${ev.strengths}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Field label="الموظف">
            <select className="field" value={evalForm.employee_id} onChange={(e) => setEvalForm({ ...evalForm, employee_id: e.target.value })}>
              <option value="">اختر الموظف</option>
              {schedEmps.map((e) => <option key={e.id} value={e.id}>{e.employee}</option>)}
            </select>
          </Field>
          <Field label="التقييم">
            <select className="field" value={evalForm.rating} onChange={(e) => setEvalForm({ ...evalForm, rating: e.target.value })}>
              <option value="5">٥ — ممتاز</option>
              <option value="4">٤ — جيد جداً</option>
              <option value="3">٣ — جيد</option>
              <option value="2">٢ — ضعيف</option>
              <option value="1">١ — ضعيف جداً</option>
            </select>
          </Field>
          <Field label="من"><input className="field" type="date" value={evalForm.period_start} onChange={(e) => setEvalForm({ ...evalForm, period_start: e.target.value })} /></Field>
          <Field label="إلى"><input className="field" type="date" value={evalForm.period_end} onChange={(e) => setEvalForm({ ...evalForm, period_end: e.target.value })} /></Field>
        </div>
        <Field label="نقاط القوة"><input className="field" value={evalForm.strengths} onChange={(e) => setEvalForm({ ...evalForm, strengths: e.target.value })} /></Field>
        <Field label="ما يحتاج تحسيناً"><input className="field" value={evalForm.improvements} onChange={(e) => setEvalForm({ ...evalForm, improvements: e.target.value })} /></Field>
        <button className="btn-dark w-full" onClick={addEvaluation}>حفظ التقييم</button>
      </Card>

      <Card className="p-5 lg:col-span-2">
        <SectionTitle title="إنتاجية الفريق" sub="آخر ٣٠ يوم: حضور، مهام، طلبات ومبيعات" />
        {productivity.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-ink-400">لا بيانات</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-ink-400 text-[11px]">
                  <th className="text-right font-bold py-1.5">الموظف</th>
                  <th className="text-center font-bold">أيام حضور</th>
                  <th className="text-center font-bold">دقائق تأخير</th>
                  <th className="text-center font-bold">ساعات</th>
                  <th className="text-center font-bold">مهام منجزة</th>
                  <th className="text-center font-bold">مهام متأخرة</th>
                  <th className="text-center font-bold">طلبات</th>
                  <th className="text-center font-bold">مبيعات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-50">
                {productivity.map((r) => (
                  <tr key={r.employee_id}>
                    <td className="py-1.5 font-bold">{r.employee || '—'} <span className="text-ink-400 font-normal">{r.position || ''}</span></td>
                    <td className="text-center num">{r.days_present}</td>
                    <td className="text-center num text-amber-700">{r.late_minutes}</td>
                    <td className="text-center num">{Number(r.hours).toFixed(1)}</td>
                    <td className="text-center num text-emerald-700">{r.tasks_done}/{r.tasks_total}</td>
                    <td className="text-center num text-rose-600">{r.tasks_late}</td>
                    <td className="text-center num">{r.orders}</td>
                    <td className="text-center num font-bold">{Number(r.sales).toLocaleString('ar-EG')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-5 lg:col-span-2">
        <SectionTitle title="سجل النشاط" sub="كل إجراء على الموظفين والحضور والرواتب" />
        {activity.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-ink-400">لا نشاط مسجل</p>
        ) : (
          <div className="divide-y divide-ink-50 max-h-72 overflow-auto">
            {activity.map((a) => (
              <div key={a.id} className="py-1.5 flex items-center gap-2 text-[11px]">
                <span className="font-bold flex-1">{ACTION_LABEL[a.action] || a.action}</span>
                <span className="text-ink-400">{a.actor}</span>
                <span className="num text-ink-400" dir="ltr">{new Date(a.created_at).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <SectionTitle title="الشيفتات" sub="مواعيد العمل الأسبوعية" />
        <div className="divide-y divide-ink-50">
          {shifts.map((sh) => (
            <div key={sh.id} className="py-2 flex items-center gap-2 text-[12px]">
              <span className="font-bold flex-1">{sh.name}</span>
              <span className="num text-ink-500">{String(sh.starts_at).slice(0, 5)} — {String(sh.ends_at).slice(0, 5)}</span>
              <span className="text-[10px] text-ink-400">{sh.upcoming} شيفت قادم</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3">
          <input className="field" placeholder="اسم الشيفت" value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} />
          <input className="field num" type="time" value={shiftForm.starts_at} onChange={(e) => setShiftForm({ ...shiftForm, starts_at: e.target.value })} />
          <input className="field num" type="time" value={shiftForm.ends_at} onChange={(e) => setShiftForm({ ...shiftForm, ends_at: e.target.value })} />
        </div>
        <button className="btn-dark w-full mt-2" onClick={addShift}>إضافة شيفت</button>
      </Card>

      <Card className="p-5">
        <SectionTitle title="العطلات" sub="الأيام المغلقة أو مدفوعة الأجر" />
        <div className="divide-y divide-ink-50 max-h-40 overflow-auto">
          {holidayList.length === 0 && <p className="py-3 text-center text-[12px] text-ink-400">لا عطلات مسجلة</p>}
          {holidayList.map((h) => (
            <div key={h.id} className="py-2 flex items-center gap-2 text-[12px]">
              <span className="font-bold flex-1">{h.name}</span>
              <span className="num text-ink-500">{String(h.holiday_date).slice(0, 10)}</span>
              <button onClick={() => delHoliday(h.id)} className="text-[10px] text-rose-600 font-bold">حذف</button>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3">
          <input className="field" placeholder="اسم العطلة" value={holForm.name} onChange={(e) => setHolForm({ ...holForm, name: e.target.value })} />
          <input className="field num" type="date" value={holForm.holiday_date} onChange={(e) => setHolForm({ ...holForm, holiday_date: e.target.value })} />
          <select className="field" value={holForm.kind} onChange={(e) => setHolForm({ ...holForm, kind: e.target.value })}>
            <option value="public">رسمية</option>
            <option value="religious">دينية</option>
            <option value="company">خاصة بالمطعم</option>
          </select>
        </div>
        <button className="btn-dark w-full mt-2" onClick={addHoliday}>إضافة عطلة</button>
      </Card>

      <Card className="p-5 lg:col-span-2">
        <SectionTitle title="جدول الشيفتات" sub="الأسبوع من السبت إلى الجمعة"
          action={
            <div className="flex items-center gap-1">
              <button className="btn-ghost !py-1 !px-2 text-[11px]"
                onClick={() => { const d = new Date(weekStart + 'T00:00:00'); d.setDate(d.getDate() - 7); const ws = isoDay(d); setWeekStart(ws); loadSchedule(ws); }}>السابق</button>
              <span className="num text-[11px] text-ink-500">{weekStart}</span>
              <button className="btn-ghost !py-1 !px-2 text-[11px]"
                onClick={() => { const d = new Date(weekStart + 'T00:00:00'); d.setDate(d.getDate() + 7); const ws = isoDay(d); setWeekStart(ws); loadSchedule(ws); }}>التالي</button>
            </div>
          } />
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-ink-400">
                <th className="text-right font-bold py-1.5">الموظف</th>
                {weekDays.map((d) => {
                  const hol = holidays.find((h) => String(h.holiday_date).slice(0, 10) === d);
                  return (
                    <th key={d} className={`text-center font-bold ${hol ? 'text-rose-600' : ''}`}>
                      {d.slice(5)}{hol ? ' •' : ''}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {schedEmps.map((e) => (
                <tr key={e.id}>
                  <td className="py-1.5 font-bold whitespace-nowrap">{e.employee || '—'} <span className="text-ink-400 font-normal">{e.position || ''}</span></td>
                  {weekDays.map((d) => (
                    <td key={d} className="text-center py-1">
                      <select className="field !py-0.5 !px-1 !text-[10px] !w-auto" value={shiftOn(e.id, d)}
                        onChange={(ev) => setCell(e.id, d, ev.target.value)}>
                        <option value="">—</option>
                        {shifts.map((sh) => <option key={sh.id} value={sh.id}>{sh.name}</option>)}
                      </select>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle title="طلبات التبديل" sub="تبديل الشيفتات بين الموظفين"
          action={<button className="btn-ghost !py-1 !px-2 text-[11px]" onClick={() => setSwapOpen(true)}>طلب تبديل</button>} />
        {swaps.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-ink-400">لا طلبات تبديل</p>
        ) : (
          <div className="divide-y divide-ink-50">
            {swaps.slice(0, 8).map((s) => (
              <div key={s.id} className="py-2 text-[12px]">
                <div className="flex items-center gap-2">
                  <span className="font-bold flex-1">{s.from_employee || '—'} ← {s.to_employee || '—'}</span>
                  <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${REQ_STATUS[s.status]?.cls || ''}`}>{REQ_STATUS[s.status]?.label || s.status}</span>
                </div>
                <div className="flex items-center gap-2 mt-1 text-[10px] text-ink-400">
                  <span>{String(s.work_date).slice(0, 10)} · {s.shift_name || ''}</span>
                  {s.status === 'pending' && (
                    <>
                      <button className="text-emerald-700 font-bold" onClick={() => decideSwap(s.id, 'approved')}>اعتماد</button>
                      <button className="text-rose-600 font-bold" onClick={() => decideSwap(s.id, 'rejected')}>رفض</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <SectionTitle title="طلبات الإجازة" sub="سنوية، مرضية، بدون راتب"
          action={<button className="btn-ghost !py-1 !px-2 text-[11px]" onClick={() => setLeaveOpen(true)}>طلب إجازة</button>} />
        {leaves.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-ink-400">لا طلبات إجازة</p>
        ) : (
          <div className="divide-y divide-ink-50">
            {leaves.slice(0, 8).map((l) => (
              <div key={l.id} className="py-2 text-[12px]">
                <div className="flex items-center gap-2">
                  <span className="font-bold flex-1">{l.employee || '—'} <span className="text-ink-400 font-normal">{LEAVE_KIND[l.kind] || l.kind}</span></span>
                  <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${REQ_STATUS[l.status]?.cls || ''}`}>{REQ_STATUS[l.status]?.label || l.status}</span>
                </div>
                <div className="flex items-center gap-2 mt-1 text-[10px] text-ink-400">
                  <span className="num">{String(l.from_date).slice(0, 10)} → {String(l.to_date).slice(0, 10)} · {l.days} يوم</span>
                  {l.status === 'pending' && (
                    <>
                      <button className="text-emerald-700 font-bold" onClick={() => decideLeave(l.id, 'approved')}>اعتماد</button>
                      <button className="text-rose-600 font-bold" onClick={() => decideLeave(l.id, 'rejected')}>رفض</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <SectionTitle title="إعدادات المطعم" sub="الاسم والنسب المطبقة على الفواتير" />
        <Field label="اسم المطعم"><input className="field" value={s.restaurant_name || ''} onChange={(e) => setS({ ...s, restaurant_name: e.target.value })} /></Field>
        <Field label="وصف مختصر"><input className="field" value={s.tagline || ''} onChange={(e) => setS({ ...s, tagline: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="نسبة الخدمة %"><input className="field num" value={s.service_rate || ''} onChange={(e) => setS({ ...s, service_rate: e.target.value })} /></Field>
          <Field label="نسبة الضريبة %"><input className="field num" value={s.tax_rate || ''} onChange={(e) => setS({ ...s, tax_rate: e.target.value })} /></Field>
        </div>
        <Field label="الهاتف"><input className="field num" value={s.phone || ''} onChange={(e) => setS({ ...s, phone: e.target.value })} /></Field>
        <Field label="العنوان"><input className="field" value={s.address || ''} onChange={(e) => setS({ ...s, address: e.target.value })} /></Field>
        <button className="btn-dark w-full mt-1" onClick={saveSettings}>حفظ الإعدادات</button>
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="موظف جديد">
        <Field label="الاسم"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="رمز الدخول (٤ أرقام)"><input className="field num" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} inputMode="numeric" /></Field>
        <Field label="الصلاحية">
          <select className="field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </Field>
        <button className="btn-primary w-full" onClick={add}>إضافة</button>
      </Modal>

      <Modal open={!!runDetail} onClose={() => setRunDetail(null)} title="مسيّر رواتب" wide>
        {runDetail && (
          <>
            <div className="flex flex-wrap gap-2 mb-2 text-[11px] font-bold">
              <span className="rounded-lg px-2.5 py-1 bg-ink-100 text-ink-600" dir="ltr">
                {String(runDetail.run.period_start).slice(0, 10)} → {String(runDetail.run.period_end).slice(0, 10)}
              </span>
              <span className="rounded-lg px-2.5 py-1 bg-cream-100 text-ink-600">إجمالي {Number(runDetail.run.total_gross || 0).toLocaleString('ar-EG')}</span>
              <span className="rounded-lg px-2.5 py-1 bg-rose-50 text-rose-600">خصومات {Number(runDetail.run.total_deductions || 0).toLocaleString('ar-EG')}</span>
              <span className="rounded-lg px-2.5 py-1 bg-emerald-50 text-emerald-700">صافي {Number(runDetail.run.total_net || 0).toLocaleString('ar-EG')}</span>
              <span className={`rounded-lg px-2.5 py-1 ${RUN_STATUS[runDetail.run.status]?.cls || ''}`}>{RUN_STATUS[runDetail.run.status]?.label || runDetail.run.status}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-ink-400">
                    <th className="text-right font-bold py-1">الموظف</th>
                    <th className="text-center font-bold">الأساسي</th>
                    <th className="text-center font-bold">إضافي</th>
                    <th className="text-center font-bold">مكافآت</th>
                    <th className="text-center font-bold">غياب</th>
                    <th className="text-center font-bold">إجمالي</th>
                    <th className="text-center font-bold">صافي</th>
                    <th className="text-center font-bold">قسيمة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-50">
                  {runDetail.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-1.5 font-bold whitespace-nowrap">{it.employee || '—'} <span className="text-ink-400 font-normal">{it.position || ''}</span></td>
                      <td className="text-center num">{Number(it.base).toLocaleString('ar-EG')}</td>
                      <td className="text-center num text-emerald-700">{Number(it.overtime_pay).toLocaleString('ar-EG')}</td>
                      <td className="text-center num text-emerald-700">{Number(it.bonus).toLocaleString('ar-EG')}</td>
                      <td className="text-center num text-rose-600">{Number(it.absence_deduction).toLocaleString('ar-EG')}</td>
                      <td className="text-center num">{Number(it.gross).toLocaleString('ar-EG')}</td>
                      <td className="text-center num font-bold">{Number(it.net).toLocaleString('ar-EG')}</td>
                      <td className="text-center"><button className="text-[10px] font-bold text-ink-600" onClick={() => openSlip(it.employee_id)}>عرض</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {runDetail.adjustments.length > 0 && (
              <div className="mt-3 text-[11px]">
                <p className="font-bold mb-1">البنود</p>
                {runDetail.adjustments.map((a) => (
                  <div key={a.id} className="flex items-center gap-2 py-0.5 text-ink-500">
                    <span className="flex-1">{a.employee} · {a.label}</span>
                    <span className={`num font-bold ${a.kind === 'bonus' ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {a.kind === 'bonus' ? '+' : '−'}{Number(a.amount).toLocaleString('ar-EG')}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {runDetail.run.status === 'draft' && (
              <div className="mt-3">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="الموظف">
                    <select className="field" value={adjForm.employee_id} onChange={(e) => setAdjForm({ ...adjForm, employee_id: e.target.value })}>
                      <option value="">اختر الموظف</option>
                      {runDetail.items.map((it) => <option key={it.employee_id} value={it.employee_id}>{it.employee}</option>)}
                    </select>
                  </Field>
                  <Field label="النوع">
                    <select className="field" value={adjForm.kind} onChange={(e) => setAdjForm({ ...adjForm, kind: e.target.value })}>
                      <option value="bonus">مكافأة</option>
                      <option value="deduction">خصم</option>
                    </select>
                  </Field>
                  <Field label="البيان"><input className="field" value={adjForm.label} onChange={(e) => setAdjForm({ ...adjForm, label: e.target.value })} placeholder="مكافأة التزام، خصم تأخير…" /></Field>
                  <Field label="المبلغ"><input className="field num" value={adjForm.amount} onChange={(e) => setAdjForm({ ...adjForm, amount: e.target.value })} inputMode="decimal" /></Field>
                </div>
                <button className="btn-ghost w-full mt-1" onClick={addAdjust}>إضافة بند</button>
                <button className="btn-dark w-full mt-2" onClick={() => payAction('approve')}>اعتماد المسيّر</button>
              </div>
            )}
            {runDetail.run.status === 'approved' && (
              <button className="btn-dark w-full mt-3" onClick={() => payAction('pay')}>تسجيل الصرف</button>
            )}
          </>
        )}
      </Modal>

      <Modal open={!!slip} onClose={() => setSlip(null)} title="قسيمة راتب">
        {slip && (
          <div className="text-[12px]">
            <div className="text-center mb-2">
              <p className="font-bold text-[14px]">{slip.restaurant}</p>
              <p className="text-[11px] text-ink-400">قسيمة راتب · <span dir="ltr">{String(slip.period_start).slice(0, 10)} → {String(slip.period_end).slice(0, 10)}</span></p>
            </div>
            <div className="divide-y divide-ink-50">
              <div className="flex py-1.5"><span className="flex-1 text-ink-500">الموظف</span><span className="font-bold">{slip.employee}</span></div>
              <div className="flex py-1.5"><span className="flex-1 text-ink-500">الوظيفة</span><span>{slip.position || '—'} · {slip.branch_name || ''}</span></div>
              <div className="flex py-1.5"><span className="flex-1 text-ink-500">أيام الحضور / الغياب / الإجازة</span><span className="num">{Number(slip.days_present)} / {Number(slip.days_absent)} / {Number(slip.days_leave)}</span></div>
              <div className="flex py-1.5"><span className="flex-1 text-ink-500">ساعات العمل</span><span className="num">{Number(slip.hours)}</span></div>
              <div className="flex py-1.5"><span className="flex-1 text-ink-500">الراتب الأساسي</span><span className="num">{Number(slip.base).toLocaleString('ar-EG')}</span></div>
              <div className="flex py-1.5"><span className="flex-1 text-ink-500">أجر إضافي ({slip.overtime_minutes} د)</span><span className="num">{Number(slip.overtime_pay).toLocaleString('ar-EG')}</span></div>
              {slip.adjustments.map((a, i) => (
                <div key={i} className="flex py-1.5"><span className="flex-1 text-ink-500">{a.label}</span>
                  <span className={`num ${a.kind === 'bonus' ? 'text-emerald-700' : 'text-rose-600'}`}>{a.kind === 'bonus' ? '+' : '−'}{Number(a.amount).toLocaleString('ar-EG')}</span></div>
              ))}
              <div className="flex py-1.5"><span className="flex-1 text-ink-500">خصم غياب</span><span className="num text-rose-600">−{Number(slip.absence_deduction).toLocaleString('ar-EG')}</span></div>
              <div className="flex py-2 font-bold"><span className="flex-1">الصافي</span><span className="num text-[14px]">{Number(slip.net).toLocaleString('ar-EG')} ج.م</span></div>
            </div>
            <p className="text-[10px] text-ink-400 text-center mt-2">حالة المسيّر: {RUN_STATUS[slip.run_status]?.label || slip.run_status}</p>
          </div>
        )}
      </Modal>

      <Modal open={swapOpen} onClose={() => setSwapOpen(false)} title="طلب تبديل شيفت">
        <Field label="الشيفت">
          <select className="field" value={swapForm.employee_shift_id} onChange={(e) => setSwapForm({ ...swapForm, employee_shift_id: e.target.value })}>
            <option value="">اختر الشيفت</option>
            {assignments.map((a) => (
              <option key={a.id} value={a.id}>{a.employee} · {String(a.work_date).slice(0, 10)} · {a.shift_name || ''}</option>
            ))}
          </select>
        </Field>
        <Field label="الموظف البديل">
          <select className="field" value={swapForm.to_employee_id} onChange={(e) => setSwapForm({ ...swapForm, to_employee_id: e.target.value })}>
            <option value="">اختر الموظف</option>
            {schedEmps.map((e) => <option key={e.id} value={e.id}>{e.employee}</option>)}
          </select>
        </Field>
        <Field label="السبب"><input className="field" value={swapForm.note} onChange={(e) => setSwapForm({ ...swapForm, note: e.target.value })} /></Field>
        <button className="btn-primary w-full" onClick={requestSwap}>إرسال الطلب</button>
      </Modal>

      <Modal open={leaveOpen} onClose={() => setLeaveOpen(false)} title="طلب إجازة">
        <Field label="الموظف">
          <select className="field" value={leaveForm.employee_id} onChange={(e) => setLeaveForm({ ...leaveForm, employee_id: e.target.value })}>
            <option value="">اختر الموظف</option>
            {schedEmps.map((e) => <option key={e.id} value={e.id}>{e.employee}</option>)}
          </select>
        </Field>
        <Field label="النوع">
          <select className="field" value={leaveForm.kind} onChange={(e) => setLeaveForm({ ...leaveForm, kind: e.target.value })}>
            {Object.entries(LEAVE_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="من"><input className="field" type="date" value={leaveForm.from_date} onChange={(e) => setLeaveForm({ ...leaveForm, from_date: e.target.value })} /></Field>
          <Field label="إلى"><input className="field" type="date" value={leaveForm.to_date} onChange={(e) => setLeaveForm({ ...leaveForm, to_date: e.target.value })} /></Field>
        </div>
        <Field label="السبب"><input className="field" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} /></Field>
        <button className="btn-primary w-full" onClick={requestLeave}>إرسال الطلب</button>
      </Modal>

      <Modal open={empOpen} onClose={() => { setEmpOpen(false); setEmpEdit(null); }} title={empEdit ? 'تعديل موظف' : 'موظف جديد'} wide>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="الاسم"><input className="field" value={ef.full_name} onChange={(e) => setEf({ ...ef, full_name: e.target.value })} /></Field>
          <Field label="الوظيفة"><input className="field" value={ef.position} onChange={(e) => setEf({ ...ef, position: e.target.value })} placeholder="كاشير، شيف، ويتر…" /></Field>
          <Field label="القسم"><input className="field" value={ef.department} onChange={(e) => setEf({ ...ef, department: e.target.value })} placeholder="الصالة، المطبخ، الكاشير" /></Field>
          <Field label="الفرع">
            <select className="field" value={ef.branch_id} onChange={(e) => setEf({ ...ef, branch_id: e.target.value })}>
              <option value="">الفرع الرئيسي</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="الهاتف"><input className="field num" value={ef.phone} onChange={(e) => setEf({ ...ef, phone: e.target.value })} /></Field>
          <Field label="العنوان"><input className="field" value={ef.address} onChange={(e) => setEf({ ...ef, address: e.target.value })} /></Field>
          <Field label="تاريخ التعيين"><input className="field" type="date" value={ef.hire_date} onChange={(e) => setEf({ ...ef, hire_date: e.target.value })} /></Field>
          <Field label="الرقم القومي"><input className="field num" value={ef.national_id} onChange={(e) => setEf({ ...ef, national_id: e.target.value })} /></Field>
          <Field label="الراتب"><input className="field num" value={ef.salary} onChange={(e) => setEf({ ...ef, salary: e.target.value })} inputMode="decimal" /></Field>
          <Field label="دورة الراتب">
            <select className="field" value={ef.salary_period} onChange={(e) => setEf({ ...ef, salary_period: e.target.value })}>
              <option value="month">بالشهر</option>
              <option value="day">باليوم</option>
              <option value="hour">بالساعة</option>
            </select>
          </Field>
          <Field label="اسم شخص للطوارئ"><input className="field" value={ef.emergency_name} onChange={(e) => setEf({ ...ef, emergency_name: e.target.value })} /></Field>
          <Field label="هاتف الطوارئ"><input className="field num" value={ef.emergency_phone} onChange={(e) => setEf({ ...ef, emergency_phone: e.target.value })} /></Field>
          <Field label="الحالة">
            <select className="field" value={ef.status} onChange={(e) => setEf({ ...ef, status: e.target.value })}>
              {Object.entries(EMP_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Field>
          <Field label="ملاحظات"><input className="field" value={ef.notes} onChange={(e) => setEf({ ...ef, notes: e.target.value })} /></Field>
        </div>
        <button className="btn-primary w-full mt-3" onClick={saveEmployee}>حفظ</button>
      </Modal>

      <Modal open={!!docFor} onClose={() => setDocFor(null)} title={`مستندات ${docFor?.full_name || ''}`} wide>
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-6"><input className="field" placeholder="اسم المستند" value={df.title} onChange={(e) => setDf({ ...df, title: e.target.value })} /></div>
          <div className="col-span-3"><input className="field" placeholder="مرجع" value={df.reference} onChange={(e) => setDf({ ...df, reference: e.target.value })} /></div>
          <div className="col-span-2"><input className="field" type="date" value={df.expires_on} onChange={(e) => setDf({ ...df, expires_on: e.target.value })} /></div>
          <button className="col-span-1 btn-primary !py-2 !px-0" onClick={addDoc}><Icon name="plus" className="w-4 h-4" /></button>
        </div>
        <div className="space-y-1.5 mt-3">
          {docs.length === 0 ? (
            <p className="text-[12px] text-ink-400">لا توجد مستندات مسجلة.</p>
          ) : docs.map((d) => (
            <div key={d.id} className="flex items-center gap-2 rounded-xl border border-ink-100 px-2.5 py-1.5 text-[12px]">
              <span className="font-bold flex-1">{d.title}</span>
              {d.reference && <span className="text-[11px] text-ink-400 num">{d.reference}</span>}
              {d.expires_on && <span className="text-[11px] text-ink-400 num">ينتهي {arDate(d.expires_on)}</span>}
            </div>
          ))}
        </div>
      </Modal>

      <Modal open={!!edit} onClose={() => setEdit(null)} title="تعديل موظف">
        {edit && (
          <>
            <Field label="الاسم"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="رمز جديد (اتركه فارغاً للإبقاء على القديم)"><input className="field num" value={edit.pin} onChange={(e) => setEdit({ ...edit, pin: e.target.value })} /></Field>
            <Field label="الصلاحية">
              <select className="field" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>
                {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </Field>
            <button className="btn-primary w-full" onClick={saveEdit}>حفظ</button>
          </>
        )}
      </Modal>
    </div>
  );
}
