
import { useState } from "react";

const EMAIL_DISCOUNT_OPTIONS = [
  { value: "", label: "الكل" },
  { value: "نعم", label: "نعم" },
  { value: "لا", label: "لا" },
];

export default function CoordinatorsToolbar({
  search,
  setSearch,
  job,
  setJob,
  filter,
  setFilter,

  emailDiscount,
  setEmailDiscount,

  company,
  setCompany,
  onFilterCompany,

  advertisingCompanyId,
  setAdvertisingCompanyId,
  advertisingCompanies,
  onFilterAdvertisingCompany,

  branch,
  setBranch,
  onFilterBranch,

  onCreateCoordinator,
  onCreateException,
  onDeleteException,

  canAddCoordinator,
  canAddException,
  canDeleteException,
}) {
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  return (
    <div className="mb-5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      {/* Main toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="min-w-55 flex-1">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="بحث بالاسم أو الكود أو الرقم القومي..."
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          />
        </div>

        {/* Job filter */}
        <div className="min-w-40">
          <select
            value={job}
            onChange={(event) => setJob(event.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
          >
            <option value="">كل الوظائف</option>
            <option value="مندوب">مندوب</option>
            <option value="مندوبة">مندوبة</option>
            <option value="منسق">منسق</option>
            <option value="منسقة">منسقة</option>
          </select>
        </div>

        {/* General status filter */}
        <div className="min-w-40">
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 outline-none focus:border-orange-500"
          >
            <option value="">كل الحالات</option>
            <option value="expired">منتهي / غير مفعل</option>
          </select>
        </div>

        {/* Email discount filter */}
        <div className="min-w-40">
          <select
            value={emailDiscount}
            onChange={(event) => setEmailDiscount(event.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            aria-label="فلتر خصم الإيميلات"
          >
            <option value="">خصم الإيميلات: الكل</option>
            {EMAIL_DISCOUNT_OPTIONS.filter((option) => option.value).map(
              (option) => (
                <option key={option.value} value={option.value}>
                  خصم الإيميلات: {option.label}
                </option>
              ),
            )}
          </select>
        </div>

        {/* Advanced filters toggle */}
        <button
          type="button"
          onClick={() => setShowAdvancedFilters((current) => !current)}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
        >
          {showAdvancedFilters ? "إخفاء الفلاتر" : "فلاتر إضافية"}
        </button>
      </div>

      {/* Advanced filters */}
      {showAdvancedFilters && (
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-gray-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Supplier filter */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              المورد
            </label>

            <div className="flex gap-2">
              <input
                type="text"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onFilterCompany();
                }}
                placeholder="اسم أو رقم المورد"
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-orange-500"
              />

              <button
                type="button"
                onClick={onFilterCompany}
                className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
              >
                تطبيق
              </button>
            </div>
          </div>

          {/* Advertising company filter */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              شركة الدعاية
            </label>

            <div className="flex gap-2">
              <select
                value={advertisingCompanyId}
                onChange={(event) =>
                  setAdvertisingCompanyId(event.target.value)
                }
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 outline-none focus:border-orange-500"
              >
                <option value="">كل شركات الدعاية</option>

                {advertisingCompanies.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onFilterAdvertisingCompany}
                className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
              >
                تطبيق
              </button>
            </div>
          </div>

          {/* Branch filter */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              الفرع
            </label>

            <div className="flex gap-2">
              <input
                type="text"
                value={branch}
                onChange={(event) => setBranch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onFilterBranch();
                }}
                placeholder="اسم أو رقم الفرع"
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-orange-500"
              />

              <button
                type="button"
                onClick={onFilterBranch}
                className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
              >
                تطبيق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
        {canAddCoordinator && (
          <button
            type="button"
            onClick={onCreateCoordinator}
            className="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-orange-700"
          >
            + إضافة مندوب / منسق
          </button>
        )}

        {canAddException && (
          <button
            type="button"
            onClick={onCreateException}
            className="rounded-lg border border-blue-300 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-700 transition hover:bg-blue-100"
          >
            + إضافة استثناء
          </button>
        )}

        {canDeleteException && (
          <button
            type="button"
            onClick={onDeleteException}
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700 transition hover:bg-red-100"
          >
            حذف استثناء
          </button>
        )}
      </div>
    </div>
  );
}
