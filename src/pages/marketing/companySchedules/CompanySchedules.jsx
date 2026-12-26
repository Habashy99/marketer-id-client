import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import Header from "../../../components/header";
import SearchableSelect from "../../../components/SearchableSelect";
import { useAuth } from "../../../context/authContext";
import { isAdmin, hasPermission } from "../../../helpers/permissions";
import { sendHttpReq } from "../../../lib/httpHandler";

/* -------------------------------------------------------------------------- */
/* Configuration                                                              */
/* -------------------------------------------------------------------------- */

const PERMISSION_ID = 50;

const API = "company-schedules";
const SUPPLIERS_ENDPOINT = "retail/suppliers/search";
const BRANCHES_ENDPOINT = "retail/branches";

const API_BASE = "http://127.0.0.1:3000";

const DAYS = [
  { id: "saturday", label: "السبت" },
  { id: "sunday", label: "الأحد" },
  { id: "monday", label: "الاثنين" },
  { id: "tuesday", label: "الثلاثاء" },
  { id: "wednesday", label: "الأربعاء" },
  { id: "thursday", label: "الخميس" },
  { id: "friday", label: "الجمعة" },
];

const EMPTY_FORM = {
  name: "",
  notes: "",
  startDate: "",
  branches: [],
  departments: [],
};

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function getCurrentDate() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseLocalDate(value) {
  if (!value) return null;

  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);

  if (!year || !month || !day) return null;

  return new Date(year, month - 1, day, 12, 0, 0);
}

function toDateString(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function addDays(dateString, days) {
  const date = parseLocalDate(dateString);

  if (!date) return "";

  date.setDate(date.getDate() + days);

  return toDateString(date);
}

function formatDate(value) {
  const date = parseLocalDate(value);

  if (!date) return "—";

  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatShortDate(value) {
  const date = parseLocalDate(value);

  if (!date) return "—";

  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
  }).format(date);
}

function getYearEnd(dateString) {
  if (!dateString) return "";

  return `${dateString.slice(0, 4)}-12-31`;
}

function getWeekCount(startDate) {
  if (!startDate) return 0;

  const start = parseLocalDate(startDate);
  const end = parseLocalDate(getYearEnd(startDate));

  if (!start || !end || start > end) return 0;

  return Math.floor((end - start) / (7 * 24 * 60 * 60 * 1000)) + 1;
}

function getWeeklyOccurrences(startDate) {
  if (!startDate) return [];

  const yearEnd = getYearEnd(startDate);
  const occurrences = [];

  let currentDate = startDate;
  let index = 1;

  while (currentDate <= yearEnd) {
    const endDate = addDays(currentDate, 6);

    occurrences.push({
      id: `${startDate}_${index}`,
      number: index,
      startDate: currentDate,
      endDate: endDate > yearEnd ? yearEnd : endDate,
    });

    currentDate = addDays(currentDate, 7);
    index += 1;
  }

  return occurrences;
}

/* -------------------------------------------------------------------------- */
/* API response normalization                                                 */
/* -------------------------------------------------------------------------- */

function getRows(result) {
  if (Array.isArray(result)) return result;

  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result?.departments)) return result.departments;
  if (Array.isArray(result?.designs)) return result.designs;
  if (Array.isArray(result?.branches)) return result.branches;
  if (Array.isArray(result?.rows)) return result.rows;

  return [];
}

function getObject(result) {
  if (!result || typeof result !== "object") return null;

  if (result.data && !Array.isArray(result.data)) {
    return result.data;
  }

  return result;
}

function getBranchOptions(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((branch) => ({
      value: String(
        branch.id ??
          branch.Id ??
          branch.branch_id ??
          branch.branchId ??
          branch.value ??
          "",
      ),
      label: String(
        branch.a_name ??
          branch.A_Name ??
          branch.branch_name ??
          branch.branchName ??
          branch.name ??
          branch.Name ??
          branch.label ??
          "",
      ),
    }))
    .filter((item) => item.value && item.label);
}

function getEntryKey(departmentId, dayId) {
  return `${departmentId}_${dayId}`;
}

function getEmptyEntries(departments = []) {
  const entries = {};

  (Array.isArray(departments) ? departments : []).forEach((department) => {
    DAYS.forEach((day) => {
      entries[getEntryKey(department.id, day.id)] = [];
    });
  });

  return entries;
}

function normalizeDepartment(department = {}) {
  const id =
    department.id ??
    department.Id ??
    department.departmentId ??
    department.DepartmentId ??
    "";

  return {
    id: String(id),
    dbId: Number(id),
    label: department.name ?? department.Name ?? department.label ?? "",
    icon: department.icon ?? department.Icon ?? "📌",
    sortOrder: department.sortOrder ?? department.SortOrder ?? 0,
    isActive: (department.isActive ?? department.IsActive) !== false,
  };
}

function normalizeDesign(design = {}) {
  const rawDepartments = Array.isArray(design.departments)
    ? design.departments
    : Array.isArray(design.Departments)
      ? design.Departments
      : [];

  const departments = rawDepartments
    .map(normalizeDepartment)
    .filter((department) => department.id);

  const entries = getEmptyEntries(departments);

  const rawEntries = Array.isArray(design.entries)
    ? design.entries
    : Array.isArray(design.Entries)
      ? design.Entries
      : Array.isArray(design.scheduleEntries)
        ? design.scheduleEntries
        : [];

  rawEntries.forEach((entry) => {
    const departmentId = String(entry.departmentId ?? entry.DepartmentId ?? "");

    const rawDay = entry.day ?? entry.dayCode ?? entry.DayCode ?? "";

    const day = String(rawDay).toLowerCase();

    if (!departmentId || !DAYS.some((item) => item.id === day)) {
      return;
    }

    const key = getEntryKey(departmentId, day);

    if (!Array.isArray(entries[key])) {
      entries[key] = [];
    }

    const supplierId = entry.supplierId ?? entry.SupplierId ?? "";

    const supplierName = entry.supplierName ?? entry.SupplierName ?? "";

    if (!supplierId && !supplierName) return;

    entries[key].push({
      id: String(supplierId || supplierName),
      name: String(supplierName || supplierId),
    });
  });

  return {
    id: String(design.id ?? design.Id ?? ""),
    name: design.name ?? design.Name ?? "",
    notes: design.notes ?? design.Notes ?? "",
    departments,
    entries,
    startDate: design.startDate ?? design.StartDate ?? getCurrentDate(),
    branches: Array.isArray(design.branches) ? design.branches : [],
    createdAt: design.createdAt ?? design.CreatedAt,
    updatedAt: design.updatedAt ?? design.UpdatedAt,
  };
}
function normalizeStartDate(value) {
  if (!value) return getCurrentDate();

  // لو التاريخ جاي كـ JavaScript Date
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  const dateString = String(value).trim();

  // يقبل YYYY-MM-DD أو ISO مثل YYYY-MM-DDTHH:mm:ss.sssZ
  const match = dateString.match(/^(\d{4}-\d{2}-\d{2})/);

  if (match) return match[1];

  return getCurrentDate();
}
function serializeDesign(design) {
  const entries = [];

  Object.entries(design.entries || {}).forEach(([key, companies]) => {
    const separatorIndex = key.lastIndexOf("_");

    if (separatorIndex < 0) return;

    const departmentId = Number(key.slice(0, separatorIndex));
    const day = key.slice(separatorIndex + 1);

    if (!departmentId || !DAYS.some((item) => item.id === day)) {
      return;
    }

    (Array.isArray(companies) ? companies : []).forEach((company, index) => {
      entries.push({
        departmentId,
        day,
        supplierId: String(company.id),
        supplierName: String(company.name),
        sortOrder: index,
      });
    });
  });

  return {
    name: String(design.name || "").trim(),
    notes: String(design.notes || "").trim(),

    // توحيد صيغة التاريخ قبل إرساله للـ Backend
    startDate: normalizeStartDate(design.startDate),

    departments: (Array.isArray(design.departments)
      ? design.departments
      : []
    ).map((department) => Number(department.dbId || department.id)),

    entries,
  };
}

function getCompanyCount(design) {
  return Object.values(design?.entries || {}).reduce(
    (total, companies) =>
      total + (Array.isArray(companies) ? companies.length : 0),
    0,
  );
}

function getActiveDepartments(design) {
  return Array.isArray(design?.departments) ? design.departments.length : 0;
}

/* -------------------------------------------------------------------------- */
/* Reusable UI components                                                     */
/* -------------------------------------------------------------------------- */

function StatCard({ icon, label, value, description }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>

          <p className="mt-2 text-2xl font-extrabold text-gray-900">{value}</p>

          <p className="mt-1 text-xs text-gray-400">{description}</p>
        </div>

        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-xl">
          {icon}
        </div>
      </div>
    </div>
  );
}

function EmptyCell() {
  return (
    <div className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50/70">
      <span className="text-xs text-gray-400">لا توجد شركات</span>
    </div>
  );
}

function CompanyChip({ company, readOnly = false, onRemove }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-orange-100 bg-orange-50 px-2.5 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full bg-orange-500" />

        <span className="truncate text-xs font-bold text-gray-800">
          {company.name}
        </span>
      </div>

      {!readOnly && (
        <button
          type="button"
          onClick={onRemove}
          title="حذف الشركة"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-400 transition hover:bg-red-100 hover:text-red-600"
        >
          ×
        </button>
      )}
    </div>
  );
}

function Modal({ title, subtitle, onClose, children, footer }) {
  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-100 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-extrabold text-gray-900">{title}</h2>

            {subtitle && (
              <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-xl text-gray-500 hover:bg-gray-200"
          >
            ×
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5 sm:p-6">
          {children}
        </div>

        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50 px-5 py-4 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

function BranchBadges({ branches }) {
  if (!Array.isArray(branches) || !branches.length) {
    return <span className="text-xs text-red-500">لم يتم تحديد فروع</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {branches.map((branch) => (
        <span
          key={branch.value}
          className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"
        >
          {branch.label}
        </span>
      ))}
    </div>
  );
}

function PlaceBadges({ places }) {
  if (!Array.isArray(places) || !places.length) {
    return <span className="text-xs text-gray-400">لم يتم تحديد أقسام</span>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {places.map((place) => (
        <span
          key={place.id}
          className="inline-flex items-center gap-1.5 rounded-full border border-orange-100 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-700"
        >
          <span>{place.icon}</span>
          {place.label}
        </span>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Weekly table                                                               */
/* -------------------------------------------------------------------------- */

function WeeklyTable({
  week,
  onCellClick,
  readOnly = false,
  occurrence = null,
}) {
  const yearEnd = getYearEnd(week?.startDate);

  const selectedPlaces = Array.isArray(week?.departments)
    ? week.departments
    : [];

  const entries = week?.entries || {};

  if (!selectedPlaces.length) {
    return (
      <div className="p-8 text-center text-sm text-gray-400">
        لم يتم تحديد أقسام لهذا التصميم.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-245 border-collapse text-right">
        <thead>
          <tr>
            <th className="sticky right-0 z-20 w-36 border-b border-l border-gray-200 bg-slate-900 px-4 py-4 text-sm font-extrabold text-white">
              القسم
            </th>

            {DAYS.map((day, index) => {
              const date = occurrence
                ? addDays(occurrence.startDate, index)
                : null;

              const isOutsideYear = occurrence && date > yearEnd;

              return (
                <th
                  key={day.id}
                  className="min-w-40 border-b border-l border-slate-700 bg-slate-900 px-3 py-4 text-center text-sm font-extrabold text-white last:border-l-0"
                >
                  <p>{day.label}</p>

                  {occurrence && (
                    <p className="mt-1 text-xs font-medium text-slate-300">
                      {isOutsideYear ? "خارج السنة" : formatShortDate(date)}
                    </p>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody>
          {selectedPlaces.map((place, placeIndex) => (
            <tr
              key={place.id}
              className={placeIndex % 2 === 0 ? "bg-white" : "bg-slate-50/60"}
            >
              <td className="sticky right-0 z-10 border-b border-l border-gray-200 bg-white px-3 py-4 align-top">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-lg">
                    {place.icon}
                  </span>

                  <span className="text-sm font-extrabold text-gray-800">
                    {place.label}
                  </span>
                </div>
              </td>

              {DAYS.map((day, dayIndex) => {
                const key = getEntryKey(place.id, day.id);

                const companies = Array.isArray(entries[key])
                  ? entries[key]
                  : [];

                const date = occurrence
                  ? addDays(occurrence.startDate, dayIndex)
                  : null;

                const isOutsideYear = occurrence && date > yearEnd;

                if (isOutsideYear) {
                  return (
                    <td
                      key={day.id}
                      className="border-b border-l border-gray-100 bg-gray-100/70 p-2 align-top last:border-l-0"
                    >
                      <div className="flex min-h-20 items-center justify-center text-xs text-gray-300">
                        —
                      </div>
                    </td>
                  );
                }

                return (
                  <td
                    key={day.id}
                    className="border-b border-l border-gray-100 p-2 align-top last:border-l-0"
                  >
                    {readOnly ? (
                      companies.length ? (
                        <div className="flex flex-col gap-1.5">
                          {companies.map((company) => (
                            <CompanyChip
                              key={company.id}
                              company={company}
                              readOnly
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="flex min-h-20 items-center justify-center text-xs text-gray-300">
                          —
                        </div>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => onCellClick(place, day)}
                        className="group flex min-h-25 w-full flex-col gap-2 rounded-xl p-1.5 text-right transition hover:bg-orange-50/70 focus:outline-none focus:ring-2 focus:ring-orange-300"
                      >
                        {companies.length ? (
                          <>
                            <div className="flex w-full flex-col gap-1.5">
                              {companies.map((company) => (
                                <CompanyChip
                                  key={company.id}
                                  company={company}
                                  readOnly
                                />
                              ))}
                            </div>

                            <span className="mt-auto self-center rounded-lg px-2 py-1 text-[11px] font-bold text-orange-600 opacity-0 transition group-hover:bg-orange-100 group-hover:opacity-100">
                              تعديل الشركات +
                            </span>
                          </>
                        ) : (
                          <>
                            <EmptyCell />

                            <span className="text-center text-[11px] font-bold text-orange-600 opacity-0 transition group-hover:opacity-100">
                              + إضافة شركة
                            </span>
                          </>
                        )}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main page                                                                  */
/* -------------------------------------------------------------------------- */

export default function CompanySchedules() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const canView = isAdmin(user) || hasPermission(user, PERMISSION_ID);

  const [designs, setDesigns] = useState([]);
  const [selectedDesignId, setSelectedDesignId] = useState("");

  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);
  const [departmentsError, setDepartmentsError] = useState("");

  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchesError, setBranchesError] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showDesignModal, setShowDesignModal] = useState(false);
  const [editingDesignId, setEditingDesignId] = useState(null);
  const [designForm, setDesignForm] = useState(EMPTY_FORM);

  const [showDepartmentModal, setShowDepartmentModal] = useState(false);
  const [departmentName, setDepartmentName] = useState("");
  const [departmentIcon, setDepartmentIcon] = useState("📌");
  const [departmentSaving, setDepartmentSaving] = useState(false);

  const [activeCell, setActiveCell] = useState(null);

  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState("success");

  const selectedDesign = useMemo(
    () => designs.find((design) => design.id === selectedDesignId) || null,
    [designs, selectedDesignId],
  );

  const yearlyOccurrences = useMemo(
    () =>
      selectedDesign ? getWeeklyOccurrences(selectedDesign.startDate) : [],
    [selectedDesign],
  );

  const statistics = useMemo(
    () => ({
      companies: selectedDesign ? getCompanyCount(selectedDesign) : 0,

      departments: selectedDesign ? getActiveDepartments(selectedDesign) : 0,

      branches: selectedDesign?.branches?.length || 0,

      occurrences: yearlyOccurrences.length,
    }),
    [selectedDesign, yearlyOccurrences],
  );

  /* ---------------------------------------------------------------------- */
  /* Authentication                                                         */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    if (!user) {
      navigate("/login");
      return;
    }

    if (!canView) {
      navigate("/");
    }
  }, [user, canView, navigate]);

  /* ---------------------------------------------------------------------- */
  /* Notifications                                                           */
  /* ---------------------------------------------------------------------- */

  function showMessage(message, type = "success") {
    setNotice(message);
    setNoticeType(type);

    window.setTimeout(() => {
      setNotice("");
    }, 3500);
  }

  /* ---------------------------------------------------------------------- */
  /* Load departments                                                        */
  /* ---------------------------------------------------------------------- */

  async function loadDepartments() {
    try {
      setDepartmentsLoading(true);
      setDepartmentsError("");

      const result = await sendHttpReq(`${API}/departments`);

      const rows = getRows(result)
        .filter((item) => {
          const isActive = item.isActive ?? item.IsActive;
          return isActive !== false && isActive !== 0;
        })
        .map(normalizeDepartment);

      setDepartments(rows);

      return rows;
    } catch (error) {
      console.error("Failed to load departments:", error);

      setDepartmentsError(error.message || "تعذر تحميل الأقسام.");

      return [];
    } finally {
      setDepartmentsLoading(false);
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Load designs                                                            */
  /* ---------------------------------------------------------------------- */

  async function loadDesigns(preferredId = null) {
    try {
      setLoading(true);

      const result = await sendHttpReq(`${API}/designs`);

      const rows = getRows(result);

      const normalized = rows
        .map((design) => ({
          id: String(design.id ?? design.Id ?? ""),
          name: design.name ?? design.Name ?? "",
          notes: design.notes ?? design.Notes ?? "",
          departmentCount:
            design.departmentCount ?? design.DepartmentCount ?? 0,
          companyCount: design.companyCount ?? design.CompanyCount ?? 0,

          // Defaults prevent undefined values before details load.
          departments: [],
          entries: {},
          branches: [],
          startDate: getCurrentDate(),
        }))
        .filter((design) => design.id);

      setDesigns((previous) => {
        return normalized.map((item) => {
          const existing = previous.find((old) => old.id === item.id);

          return existing
            ? {
                ...item,
                ...existing,
                name: item.name || existing.name,
                notes: item.notes || existing.notes,
              }
            : item;
        });
      });

      if (preferredId) {
        setSelectedDesignId(String(preferredId));
      } else if (!normalized.some((design) => design.id === selectedDesignId)) {
        setSelectedDesignId(normalized[0]?.id || "");
      }

      return normalized;
    } catch (error) {
      console.error("Failed to load designs:", error);

      showMessage(error.message || "تعذر تحميل التصميمات.", "error");

      return [];
    } finally {
      setLoading(false);
    }
  }

  async function loadDesignDetails(id) {
    if (!id) return null;

    try {
      const result = await sendHttpReq(`${API}/designs/${id}`);

      const data = getObject(result);

      if (!data) {
        throw new Error("لم يتم العثور على بيانات التصميم.");
      }

      const normalized = normalizeDesign(data);

      if (!normalized.id) {
        normalized.id = String(id);
      }

      setDesigns((previous) => {
        const exists = previous.some((item) => item.id === normalized.id);

        return exists
          ? previous.map((item) =>
              item.id === normalized.id
                ? {
                    ...item,
                    ...normalized,
                  }
                : item,
            )
          : [...previous, normalized];
      });

      return normalized;
    } catch (error) {
      console.error("Failed to load design details:", error);

      showMessage(error.message || "تعذر تحميل بيانات التصميم.", "error");

      return null;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Initial loading                                                         */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    if (!user || !canView) return;

    loadDepartments();
    loadDesigns();

    // Initial requests only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, canView]);

  /* ---------------------------------------------------------------------- */
  /* Load selected design                                                    */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    if (!selectedDesignId) return;

    loadDesignDetails(selectedDesignId);

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDesignId]);

  /* ---------------------------------------------------------------------- */
  /* Load branches                                                           */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false;

    async function loadBranches() {
      try {
        setBranchesLoading(true);
        setBranchesError("");

        const result = await sendHttpReq(BRANCHES_ENDPOINT);

        if (cancelled) return;

        setBranches(getBranchOptions(getRows(result)));
      } catch (error) {
        if (cancelled) return;

        console.error("Failed to load branches:", error);

        setBranchesError(
          error.message || "تعذر تحميل الفروع. راجع مسار جلب الفروع.",
        );
      } finally {
        if (!cancelled) {
          setBranchesLoading(false);
        }
      }
    }

    loadBranches();

    return () => {
      cancelled = true;
    };
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Department management                                                   */
  /* ---------------------------------------------------------------------- */

  async function createDepartment(event) {
    event.preventDefault();

    if (!departmentName.trim()) {
      showMessage("يرجى كتابة اسم القسم.", "error");
      return;
    }

    try {
      setDepartmentSaving(true);

      const result = await sendHttpReq(`${API}/departments`, "POST", {
        name: departmentName.trim(),
        icon: departmentIcon.trim() || null,
        sortOrder: departments.length + 1,
      });

      const updatedDepartments = await loadDepartments();

      setDepartmentName("");
      setDepartmentIcon("📌");
      setShowDepartmentModal(false);

      showMessage(result?.message || "تمت إضافة القسم بنجاح.");

      return updatedDepartments;
    } catch (error) {
      console.error("Create department failed:", error);

      showMessage(error.message || "تعذر إضافة القسم.", "error");
    } finally {
      setDepartmentSaving(false);
    }
  }

  async function deleteDepartment(department) {
    const confirmed = window.confirm(
      `هل تريد حذف القسم "${department.label}"؟`,
    );

    if (!confirmed) return;

    try {
      const result = await sendHttpReq(
        `${API}/departments/${department.dbId}`,
        "DELETE",
      );

      await loadDepartments();

      showMessage(result?.message || "تم حذف القسم.");
    } catch (error) {
      console.error("Delete department failed:", error);

      showMessage(error.message || "تعذر حذف القسم.", "error");
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Design CRUD                                                             */
  /* ---------------------------------------------------------------------- */

  function openCreateDesign() {
    setEditingDesignId(null);

    setDesignForm({
      ...EMPTY_FORM,
      startDate: getCurrentDate(),
    });

    setShowDesignModal(true);
  }

  function openEditDesign(design) {
    setEditingDesignId(design.id);

    setDesignForm({
      name: design.name || "",
      notes: design.notes || "",
      startDate: design.startDate || getCurrentDate(),
      branches: Array.isArray(design.branches) ? [...design.branches] : [],
      departments: (Array.isArray(design.departments)
        ? design.departments
        : []
      ).map((department) => String(department.id)),
    });

    setShowDesignModal(true);
  }

  function closeDesignModal() {
    setShowDesignModal(false);
    setEditingDesignId(null);
    setDesignForm({ ...EMPTY_FORM });
  }

  function updateDesignForm(key, value) {
    setDesignForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function toggleBranch(branch) {
    setDesignForm((previous) => {
      const currentBranches = Array.isArray(previous.branches)
        ? previous.branches
        : [];

      const exists = currentBranches.some(
        (item) => item.value === branch.value,
      );

      return {
        ...previous,
        branches: exists
          ? currentBranches.filter((item) => item.value !== branch.value)
          : [...currentBranches, branch],
      };
    });
  }

  function toggleDepartment(department) {
    setDesignForm((previous) => {
      const currentDepartments = Array.isArray(previous.departments)
        ? previous.departments
        : [];

      const departmentId = String(department.id);

      const exists = currentDepartments.includes(departmentId);

      return {
        ...previous,
        departments: exists
          ? currentDepartments.filter((id) => id !== departmentId)
          : [...currentDepartments, departmentId],
      };
    });
  }

  async function saveDesign(event) {
    event.preventDefault();

    if (!designForm.name.trim()) {
      showMessage("يرجى كتابة اسم التصميم.", "error");
      return;
    }

    if (!designForm.departments.length) {
      showMessage("يرجى اختيار قسم واحد على الأقل.", "error");
      return;
    }

    if (!designForm.startDate) {
      showMessage("يرجى تحديد تاريخ بداية الجدول.", "error");
      return;
    }

    const startDate = parseLocalDate(designForm.startDate);

    if (!startDate || startDate.getDay() !== 6) {
      showMessage("يجب أن يكون تاريخ بداية الجدول يوم السبت.", "error");
      return;
    }

    const selectedDepartments = departments.filter((department) =>
      designForm.departments.includes(String(department.id)),
    );

    const currentDesign = editingDesignId
      ? designs.find((design) => design.id === editingDesignId)
      : null;

    const previousEntries = currentDesign?.entries || {};

    const entries = getEmptyEntries(selectedDepartments);

    Object.entries(previousEntries).forEach(([key, value]) => {
      if (entries[key]) {
        entries[key] = Array.isArray(value) ? value : [];
      }
    });

    const payload = {
      name: designForm.name.trim(),
      notes: designForm.notes.trim(),

      // التعديل الثالث: إرسال تاريخ بداية الجدول للسيرفر
      startDate: designForm.startDate,

      departments: designForm.departments.map(Number),

      entries: Object.entries(entries).flatMap(([key, companies]) => {
        const separatorIndex = key.lastIndexOf("_");

        const departmentId = Number(key.slice(0, separatorIndex));

        const day = key.slice(separatorIndex + 1);

        return (Array.isArray(companies) ? companies : []).map(
          (company, index) => ({
            departmentId,
            day,
            supplierId: String(company.id),
            supplierName: String(company.name),
            sortOrder: index,
          }),
        );
      }),
    };

    try {
      setSaving(true);

      const result = editingDesignId
        ? await sendHttpReq(`${API}/designs/${editingDesignId}`, "PUT", payload)
        : await sendHttpReq(`${API}/designs`, "POST", payload);

      const savedDesignId = String(
        result?.data?.id ??
          result?.data?.Id ??
          result?.id ??
          result?.Id ??
          editingDesignId ??
          "",
      );

      closeDesignModal();

      await loadDesigns(savedDesignId || null);

      if (savedDesignId) {
        await loadDesignDetails(savedDesignId);
      }

      showMessage(
        result?.message ||
          (editingDesignId ? "تم تحديث التصميم." : "تم إنشاء التصميم بنجاح."),
      );
    } catch (error) {
      console.error("Save design failed:", error);

      showMessage(error.message || "تعذر حفظ التصميم.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteDesign(design) {
    const confirmed = window.confirm(
      `هل أنت متأكد من حذف تصميم "${design.name}"؟ سيتم حذف جميع مواعيده.`,
    );

    if (!confirmed) return;

    try {
      await sendHttpReq(`${API}/designs/${design.id}`, "DELETE");

      const remaining = designs.filter((item) => item.id !== design.id);

      setDesigns(remaining);

      if (selectedDesignId === design.id) {
        setSelectedDesignId(remaining[0]?.id || "");
      }

      showMessage("تم حذف التصميم بنجاح.");
    } catch (error) {
      console.error("Delete design failed:", error);

      showMessage(error.message || "تعذر حذف التصميم.", "error");
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Save design entries                                                     */
  /* ---------------------------------------------------------------------- */

  async function persistDesignChanges(updatedDesign) {
    const payload = serializeDesign(updatedDesign);

    try {
      setSaving(true);

      const result = await sendHttpReq(
        `${API}/designs/${updatedDesign.id}`,
        "PUT",
        payload,
      );

      const responseData = getObject(result);

      const saved =
        responseData?.departments || responseData?.entries
          ? normalizeDesign(responseData)
          : updatedDesign;

      setDesigns((previous) =>
        previous.map((design) =>
          design.id === saved.id
            ? {
                ...design,
                ...saved,
              }
            : design,
        ),
      );

      return true;
    } catch (error) {
      console.error("Persist design changes failed:", error);

      showMessage(error.message || "تعذر حفظ التعديلات.", "error");

      return false;
    } finally {
      setSaving(false);
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Company entries                                                         */
  /* ---------------------------------------------------------------------- */

  function openCell(place, day) {
    if (!selectedDesign) return;

    setActiveCell({
      place,
      day,
      key: getEntryKey(place.id, day.id),
    });
  }

  async function addCompanyToCell(company) {
    if (!selectedDesign || !activeCell || !company) return;

    const normalizedCompany = {
      id: String(company.value),
      name: String(company.label),
    };

    const currentEntries = Array.isArray(
      selectedDesign.entries?.[activeCell.key],
    )
      ? selectedDesign.entries[activeCell.key]
      : [];

    const alreadyExists = currentEntries.some(
      (item) => String(item.id) === normalizedCompany.id,
    );

    if (alreadyExists) {
      showMessage("الشركة موجودة بالفعل في هذا اليوم والقسم.", "error");
      return;
    }

    const updatedDesign = {
      ...selectedDesign,
      entries: {
        ...(selectedDesign.entries || {}),
        [activeCell.key]: [...currentEntries, normalizedCompany],
      },
    };

    setDesigns((previous) =>
      previous.map((design) =>
        design.id === updatedDesign.id ? updatedDesign : design,
      ),
    );

    const saved = await persistDesignChanges(updatedDesign);

    if (saved) {
      showMessage(`تمت إضافة ${normalizedCompany.name}`);
    } else {
      await loadDesignDetails(selectedDesign.id);
    }
  }

  async function removeCompany(departmentId, dayId, companyId) {
    if (!selectedDesign) return;

    const confirmed = window.confirm(
      "هل تريد حذف الشركة من هذا اليوم والقسم في جميع تكرارات الأسبوع؟",
    );

    if (!confirmed) return;

    const key = getEntryKey(departmentId, dayId);

    const currentEntries = Array.isArray(selectedDesign.entries?.[key])
      ? selectedDesign.entries[key]
      : [];

    const updatedDesign = {
      ...selectedDesign,
      entries: {
        ...(selectedDesign.entries || {}),
        [key]: currentEntries.filter(
          (company) => String(company.id) !== String(companyId),
        ),
      },
    };

    setDesigns((previous) =>
      previous.map((design) =>
        design.id === updatedDesign.id ? updatedDesign : design,
      ),
    );

    const saved = await persistDesignChanges(updatedDesign);

    if (saved) {
      showMessage("تم حذف الشركة من جميع تكرارات هذا الموعد.");
    } else {
      await loadDesignDetails(selectedDesign.id);
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Excel export                                                            */
  /* ---------------------------------------------------------------------- */

  function exportDesign(design) {
    if (!design) return;

    const url = `${API_BASE}/${API}/designs/${design.id}/export`;

    window.open(url, "_blank", "noopener,noreferrer");
  }

  /* ---------------------------------------------------------------------- */
  /* Permission                                                              */
  /* ---------------------------------------------------------------------- */

  if (!user || !canView) return null;

  /* ---------------------------------------------------------------------- */
  /* Render                                                                  */
  /* ---------------------------------------------------------------------- */

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50">
      <Header />

      <main className="mx-auto max-w-[1600px] px-3 py-5 sm:px-5 lg:px-8 lg:py-7">
        {/* Page heading */}
        <div className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-gray-400">
              <span>نظام التسويق</span>
              <span>/</span>
              <span className="font-semibold text-orange-600">
                مواعيد الشركات
              </span>
            </div>

            <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
              مواعيد الشركات
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500">
              تنظيم أيام نزول الشركات حسب الأقسام، مع حفظ التصميمات ومواعيدها
              على قاعدة البيانات.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/marketing")}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-bold text-gray-700 shadow-sm transition hover:border-gray-300 hover:bg-gray-50"
            >
              العودة لنظام التسويق
            </button>

            <button
              type="button"
              onClick={() => setShowDepartmentModal(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-orange-200 bg-white px-4 py-3 text-sm font-bold text-orange-700 shadow-sm transition hover:bg-orange-50"
            >
              إدارة الأقسام
            </button>

            <button
              type="button"
              onClick={openCreateDesign}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-orange-600/20 transition hover:bg-orange-700"
            >
              <span className="text-lg">+</span>
              إنشاء تصميم
            </button>
          </div>
        </div>

        {/* Database notice */}
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-lg">
            💾
          </div>

          <div>
            <p className="text-sm font-extrabold text-blue-900">
              الحفظ على قاعدة البيانات
            </p>

            <p className="mt-1 text-xs leading-6 text-blue-800">
              التصميمات والأقسام والشركات ومواعيدها الأسبوعية يتم حفظها على
              السيرفر، ويمكن الوصول إليها من أجهزة أخرى.
            </p>
          </div>
        </div>

        {/* Statistics */}
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon="📅"
            label="التصميمات"
            value={designs.length}
            description="إجمالي التصميمات المحفوظة"
          />

          <StatCard
            icon="🏢"
            label="الشركات في التصميم"
            value={statistics.companies}
            description="إجمالي الشركات في الخانات"
          />

          <StatCard
            icon="📍"
            label="الأقسام المختارة"
            value={statistics.departments}
            description="الأقسام في التصميم الحالي"
          />

          <StatCard
            icon="🔁"
            label="تكرارات السنة"
            value={statistics.occurrences}
            description="عدد الأسابيع حتى نهاية السنة"
          />
        </div>

        {/* Designs selector */}
        <section className="mb-5 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-xl">
                🗓️
              </div>

              <div>
                <h2 className="font-extrabold text-gray-900">التصميمات</h2>

                <p className="mt-1 text-xs text-gray-500">
                  اختر التصميم الذي تريد عرضه أو تعديله
                </p>
              </div>
            </div>

            {designs.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedDesignId}
                  onChange={(event) => setSelectedDesignId(event.target.value)}
                  className="min-w-48 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm font-bold text-gray-800 outline-none focus:border-orange-500"
                >
                  {designs.map((design) => (
                    <option key={design.id} value={design.id}>
                      {design.name}
                    </option>
                  ))}
                </select>

                {selectedDesign && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditDesign(selectedDesign)}
                      className="rounded-xl border border-gray-200 px-3 py-2.5 text-sm font-bold text-gray-600 transition hover:bg-gray-50"
                    >
                      تعديل التصميم
                    </button>

                    <button
                      type="button"
                      onClick={() => exportDesign(selectedDesign)}
                      className="rounded-xl border border-green-200 px-3 py-2.5 text-sm font-bold text-green-700 transition hover:bg-green-50"
                    >
                      تصدير Excel
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteDesign(selectedDesign)}
                      className="rounded-xl border border-red-100 px-3 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-50"
                    >
                      حذف التصميم
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {selectedDesign && (
            <div className="flex flex-col gap-4 border-t border-gray-100 bg-gray-50/70 px-4 py-4 sm:px-5">
              <div>
                <p className="mb-2 text-xs font-bold text-gray-500">
                  الأقسام التي يحتوي عليها التصميم
                </p>

                <PlaceBadges places={selectedDesign.departments} />
              </div>

              {selectedDesign.notes && (
                <div>
                  <p className="mb-1 text-xs font-bold text-gray-500">
                    ملاحظات التصميم
                  </p>

                  <p className="text-sm text-gray-700">
                    {selectedDesign.notes}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                <span>
                  عدد الشركات:{" "}
                  <strong className="text-gray-800">
                    {statistics.companies}
                  </strong>
                </span>

                <span>·</span>

                <span>
                  عدد الأقسام:{" "}
                  <strong className="text-gray-800">
                    {statistics.departments}
                  </strong>
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Loading */}
        {loading && (
          <div className="mb-5 rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
            جاري تحميل التصميمات...
          </div>
        )}

        {/* Departments error */}
        {departmentsError && (
          <div className="mb-5 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
            {departmentsError}

            <button
              type="button"
              onClick={loadDepartments}
              className="mr-3 font-bold underline"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Weekly schedule */}
        {!loading && !selectedDesign ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-16 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-3xl">
              🗓️
            </div>

            <h3 className="text-lg font-extrabold text-gray-800">
              لم يتم إنشاء أي تصميم بعد
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
              ابدأ بإنشاء تصميم جديد، وحدد الأقسام التي يحتوي عليها، ثم أضف
              الشركات داخل الأيام المناسبة.
            </p>

            <button
              type="button"
              onClick={openCreateDesign}
              className="mt-5 rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-700"
            >
              إنشاء أول تصميم
            </button>
          </div>
        ) : selectedDesign ? (
          <>
            <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">
                  {selectedDesign.name}
                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  اضغط على أي خانة لإضافة الشركات أو تعديلها.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-green-700">
                <span className="h-2 w-2 rounded-full bg-green-500" />

                {saving ? "جاري حفظ التعديلات..." : "الحفظ على قاعدة البيانات"}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <WeeklyTable week={selectedDesign} onCellClick={openCell} />

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 bg-gray-50 px-4 py-3">
                <p className="text-xs text-gray-500">
                  الأقسام المختارة: {statistics.departments}
                  {" · "}
                  أيام الأسبوع: {DAYS.length}
                </p>

                <p className="text-xs font-semibold text-gray-500">
                  التعديلات تطبق على جميع تكرارات هذا التصميم
                </p>
              </div>
            </div>

            {/* Yearly schedule */}
            <section className="mt-9">
              <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-xl">
                      📆
                    </div>

                    <div>
                      <h2 className="text-xl font-black text-slate-900">
                        جدول السنة
                      </h2>

                      <p className="mt-1 text-sm text-gray-500">
                        معاينة تكرارات الجدول المختار حتى نهاية السنة.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">
                    {yearlyOccurrences.length} أسبوع
                  </span>

                  <span className="rounded-lg bg-green-50 px-3 py-2 text-sm font-bold text-green-700">
                    تكرار أسبوعي
                  </span>
                </div>
              </div>

              <div className="mb-5 rounded-xl border border-blue-100 bg-blue-50 p-3">
                <p className="text-xs leading-6 text-blue-800">
                  <strong>ملاحظة:</strong> كل أسبوع يعرض نفس الأقسام والشركات
                  الموجودة في التصميم الأساسي، مع تغيير التواريخ فقط. أي تعديل
                  على التصميم الأساسي سيظهر في جميع أسابيع السنة.
                </p>
              </div>

              <div className="space-y-5">
                {yearlyOccurrences.map((occurrence) => (
                  <div
                    key={occurrence.id}
                    className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-slate-900 px-4 py-4 text-white sm:px-5">
                      <div>
                        <h3 className="font-extrabold">
                          الأسبوع {occurrence.number}
                        </h3>

                        <p className="mt-1 text-xs text-slate-300">
                          {formatDate(occurrence.startDate)}
                          {" — "}
                          {formatDate(occurrence.endDate)}
                        </p>
                      </div>

                      <span className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold">
                        {occurrence.number} من {yearlyOccurrences.length}
                      </span>
                    </div>

                    <WeeklyTable
                      week={selectedDesign}
                      occurrence={occurrence}
                      readOnly
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Summary */}
            <div className="mt-7 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-center gap-2">
                <span className="text-xl">📋</span>

                <h3 className="font-extrabold text-gray-900">ملخص التصميم</h3>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-bold text-gray-500">
                    الأقسام التي يحتوي عليها التصميم
                  </p>

                  <PlaceBadges places={selectedDesign.departments} />
                </div>

                <div>
                  <p className="mb-2 text-xs font-bold text-gray-500">
                    الملاحظات
                  </p>

                  <p className="text-sm text-gray-700">
                    {selectedDesign.notes || "لا توجد ملاحظات."}
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </main>

      {/* Create / Edit design modal */}
      {showDesignModal && (
        <Modal
          title={editingDesignId ? "تعديل التصميم" : "إنشاء تصميم جديد"}
          subtitle="حدد اسم التصميم والأقسام التي يحتوي عليها."
          onClose={closeDesignModal}
          footer={
            <>
              <button
                type="button"
                onClick={closeDesignModal}
                disabled={saving}
                className="rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                إلغاء
              </button>

              <button
                type="submit"
                form="company-design-form"
                disabled={saving}
                className="rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving
                  ? "جاري الحفظ..."
                  : editingDesignId
                    ? "حفظ التعديلات"
                    : "إنشاء التصميم"}
              </button>
            </>
          }
        >
          <form
            id="company-design-form"
            onSubmit={saveDesign}
            className="space-y-6"
          >
            {/* Design name */}
            <div>
              <label className="mb-2 block text-sm font-bold text-gray-700">
                اسم التصميم
              </label>

              <input
                type="text"
                value={designForm.name}
                onChange={(event) =>
                  updateDesignForm("name", event.target.value)
                }
                placeholder="مثال: تصميم مواعيد الشركات"
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm outline-none transition focus:border-orange-500 focus:bg-white"
                required
              />
            </div>

            {/* Notes */}
            <div>
              <label className="mb-2 block text-sm font-bold text-gray-700">
                ملاحظات التصميم
              </label>

              <textarea
                value={designForm.notes}
                onChange={(event) =>
                  updateDesignForm("notes", event.target.value)
                }
                rows={3}
                placeholder="ملاحظات إضافية (اختياري)"
                className="w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm outline-none transition focus:border-orange-500 focus:bg-white"
              />
            </div>

            {/* Start date */}
            <div>
              <label className="mb-2 block text-sm font-bold text-gray-700">
                تاريخ بداية الأسبوع
              </label>

              <input
                type="date"
                value={designForm.startDate}
                onChange={(event) =>
                  updateDesignForm("startDate", event.target.value)
                }
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm outline-none transition focus:border-orange-500 focus:bg-white"
              />

              {designForm.startDate && (
                <div className="mt-3 rounded-xl border border-green-100 bg-green-50 p-3">
                  <p className="text-xs font-bold text-green-800">
                    إعدادات المعاينة السنوية
                  </p>

                  <p className="mt-1 text-xs leading-6 text-green-700">
                    سيبدأ التكرار من {formatDate(designForm.startDate)} وحتى{" "}
                    {formatDate(getYearEnd(designForm.startDate))}. عدد الأسابيع
                    المتوقع:{" "}
                    <strong>{getWeekCount(designForm.startDate)}</strong>.
                  </p>

                  {parseLocalDate(designForm.startDate)?.getDay() !== 6 && (
                    <p className="mt-2 text-xs font-bold text-red-600">
                      يجب اختيار يوم السبت كبداية للأسبوع.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Departments selection */}
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <label className="text-sm font-bold text-gray-700">
                  الأقسام التي يحتوي عليها التصميم
                </label>

                <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                  {designForm.departments.length} قسم محدد
                </span>
              </div>

              {departmentsLoading ? (
                <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">
                  جاري تحميل الأقسام...
                </div>
              ) : departments.length === 0 ? (
                <div className="rounded-xl bg-yellow-50 p-4 text-sm text-yellow-700">
                  لا توجد أقسام متاحة. أضف قسمًا أولًا من إدارة الأقسام.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {departments.map((department) => {
                    const checked = designForm.departments.includes(
                      String(department.id),
                    );

                    return (
                      <button
                        key={department.id}
                        type="button"
                        onClick={() => toggleDepartment(department)}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-right transition ${
                          checked
                            ? "border-orange-400 bg-orange-50 ring-1 ring-orange-200"
                            : "border-gray-200 bg-white hover:border-orange-200 hover:bg-orange-50/40"
                        }`}
                      >
                        <span className="text-2xl">{department.icon}</span>

                        <span className="flex-1 text-sm font-bold text-gray-800">
                          {department.label}
                        </span>

                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
                            checked
                              ? "border-orange-600 bg-orange-600 text-white"
                              : "border-gray-300 bg-white"
                          }`}
                        >
                          {checked ? "✓" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="mt-2 text-xs leading-6 text-gray-400">
                اختر الأقسام التي تريد ظهورها داخل هذا التصميم. يمكنك اختيار قسم
                واحد أو أكثر.
              </p>

              {designForm.departments.length > 0 && (
                <div className="mt-3 rounded-xl border border-orange-100 bg-orange-50/50 p-3">
                  <p className="mb-2 text-xs font-bold text-orange-800">
                    الأقسام التي سيتم عرضها
                  </p>

                  <PlaceBadges
                    places={departments.filter((department) =>
                      designForm.departments.includes(String(department.id)),
                    )}
                  />
                </div>
              )}
            </div>

            {/* Branches selection */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <label className="text-sm font-bold text-gray-700">
                  الفروع التي سيطبق عليها التصميم
                </label>

                <span className="text-xs font-bold text-orange-600">
                  {designForm.branches.length} فرع محدد
                </span>
              </div>

              {branchesLoading ? (
                <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">
                  جاري تحميل الفروع...
                </div>
              ) : branchesError ? (
                <div className="rounded-xl bg-red-50 p-4 text-sm text-red-600">
                  {branchesError}
                </div>
              ) : branches.length === 0 ? (
                <div className="rounded-xl bg-yellow-50 p-4 text-sm text-yellow-700">
                  لم يتم العثور على فروع.
                </div>
              ) : (
                <>
                  <SearchableSelect
                    options={branches}
                    value=""
                    onChange={(value, option) => {
                      if (option) toggleBranch(option);
                    }}
                    placeholder="ابحث عن الفرع لإضافته..."
                    isClearable
                  />

                  <p className="mt-2 text-xs text-gray-400">
                    اكتب اسم الفرع واختره، ويمكنك إضافة أكثر من فرع.
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {designForm.branches.map((branch) => (
                      <button
                        key={branch.value}
                        type="button"
                        onClick={() => toggleBranch(branch)}
                        className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                        title="اضغط لإزالة الفرع"
                      >
                        {branch.label}
                        <span className="text-sm">×</span>
                      </button>
                    ))}

                    {!designForm.branches.length && (
                      <p className="text-xs text-gray-400">
                        لم يتم اختيار أي فروع بعد.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </form>
        </Modal>
      )}

      {/* Department management modal */}
      {showDepartmentModal && (
        <Modal
          title="إدارة الأقسام"
          subtitle="إضافة أقسام جديدة لاستخدامها في تصميمات مواعيد الشركات."
          onClose={() => setShowDepartmentModal(false)}
          footer={
            <button
              type="button"
              onClick={() => setShowDepartmentModal(false)}
              className="rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
            >
              إغلاق
            </button>
          }
        >
          <div className="space-y-5">
            <form
              onSubmit={createDepartment}
              className="rounded-xl border border-gray-200 bg-gray-50 p-4"
            >
              <h3 className="mb-3 text-sm font-extrabold text-gray-800">
                إضافة قسم جديد
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
                <div>
                  <label className="mb-2 block text-xs font-bold text-gray-600">
                    اسم القسم
                  </label>

                  <input
                    type="text"
                    value={departmentName}
                    onChange={(event) => setDepartmentName(event.target.value)}
                    placeholder="مثال: مجمد"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm outline-none focus:border-orange-500"
                    required
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold text-gray-600">
                    الأيقونة
                  </label>

                  <input
                    type="text"
                    value={departmentIcon}
                    onChange={(event) => setDepartmentIcon(event.target.value)}
                    placeholder="📌"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-3 text-center text-lg outline-none focus:border-orange-500"
                    maxLength={10}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={departmentSaving}
                className="mt-3 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-orange-700 disabled:opacity-60"
              >
                {departmentSaving ? "جاري الإضافة..." : "+ إضافة القسم"}
              </button>
            </form>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-gray-800">
                  الأقسام الموجودة
                </h3>

                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-600">
                  {departments.length} قسم
                </span>
              </div>

              {departmentsLoading ? (
                <div className="rounded-xl bg-gray-50 p-5 text-center text-sm text-gray-500">
                  جاري تحميل الأقسام...
                </div>
              ) : departments.length ? (
                <div className="space-y-2">
                  {departments.map((department) => (
                    <div
                      key={department.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-xl">
                          {department.icon}
                        </span>

                        <span className="truncate text-sm font-bold text-gray-800">
                          {department.label}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteDepartment(department)}
                        className="shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-red-500 transition hover:bg-red-50"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-400">
                  لا توجد أقسام.
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Add / Remove companies modal */}
      {activeCell && selectedDesign && (
        <Modal
          title={`${activeCell.place.label} - يوم ${activeCell.day.label}`}
          subtitle={`إدارة الشركات في هذا القسم يوم ${activeCell.day.label}. التعديلات ستطبق على جميع تكرارات الأسبوع.`}
          onClose={() => setActiveCell(null)}
          footer={
            <button
              type="button"
              onClick={() => setActiveCell(null)}
              className="rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
            >
              تم
            </button>
          }
        >
          <div className="space-y-5">
            <div className="rounded-xl border border-orange-100 bg-orange-50 p-3">
              <p className="text-xs leading-6 text-orange-800">
                أنت تعدل الآن قائمة الشركات الخاصة بـ{" "}
                <strong>{activeCell.place.label}</strong> يوم{" "}
                <strong>{activeCell.day.label}</strong>. أي إضافة أو حذف هنا
                سيتم حفظه على قاعدة البيانات.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold text-gray-700">
                إضافة شركة
              </label>

              <SearchableSelect
                endpoint={SUPPLIERS_ENDPOINT}
                value=""
                onChange={(value, option) => {
                  if (option) {
                    addCompanyToCell(option);
                  }
                }}
                placeholder="اكتب أول حرفين من اسم الشركة..."
                isClearable
              />

              <p className="mt-2 text-xs text-gray-400">
                اكتب أول حرفين على الأقل، ثم اختر الشركة لإضافتها.
              </p>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-gray-800">
                  الشركات المسجلة
                </h3>

                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-600">
                  {
                    (Array.isArray(selectedDesign.entries?.[activeCell.key])
                      ? selectedDesign.entries[activeCell.key]
                      : []
                    ).length
                  }{" "}
                  شركة
                </span>
              </div>

              {(Array.isArray(selectedDesign.entries?.[activeCell.key])
                ? selectedDesign.entries[activeCell.key]
                : []
              ).length ? (
                <div className="space-y-2">
                  {(Array.isArray(selectedDesign.entries?.[activeCell.key])
                    ? selectedDesign.entries[activeCell.key]
                    : []
                  ).map((company, index) => (
                    <div
                      key={company.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-xs font-extrabold text-orange-700">
                          {index + 1}
                        </span>

                        <span className="truncate text-sm font-bold text-gray-800">
                          {company.name}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          removeCompany(
                            activeCell.place.dbId,
                            activeCell.day.id,
                            company.id,
                          )
                        }
                        className="shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-red-500 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center">
                  <p className="text-sm font-bold text-gray-500">
                    لا توجد شركات مسجلة في هذا اليوم
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    استخدم البحث بالأعلى لإضافة أول شركة.
                  </p>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Toast */}
      {notice && (
        <div
          role="status"
          className={`fixed bottom-5 left-5 z-200 max-w-sm rounded-xl px-5 py-3 text-sm font-bold text-white shadow-2xl ${
            noticeType === "error" ? "bg-red-600" : "bg-slate-900"
          }`}
        >
          {notice}
        </div>
      )}
    </div>
  );
}
