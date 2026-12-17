import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Cropper from "react-easy-crop";
import SearchableSelect from "../SearchableSelect";

import { API_BASE_URL } from "../../lib/apiBase.js";

const INITIAL_FORM = {
  code: "",
  name: "",
  job: "منسق",
  company_name: "",
  branch: "",
  advertising_company_id: "",
  email_discount: "لا",
  health_certificate_issuance_date: "",
  health_certificate_expiry_date: "",
  national_id_number: "",
  mobile: "",
  governorate: "",
  notes: "",
  id_issuance_date: "",
  id_expiry_date: "",
  created_by: "",
  address: "",
  supervisor_name: "",
  number_of_print_copies: "",
  security_situation: "",
  states: "مفعل",
};

const FIELDS = [
  { key: "code", label: "الكود", required: true },
  { key: "name", label: "الاسم", required: true },
  { key: "mobile", label: "الهاتف" },
  { key: "national_id_number", label: "رقم البطاقة الشخصية" },
  { key: "address", label: "العنوان" },
  { key: "supervisor_name", label: "اسم المشرف" },
  {
    key: "number_of_print_copies",
    label: "عدد نسخ الطباعة",
    type: "number",
  },
  {
    key: "health_certificate_issuance_date",
    label: "تاريخ إصدار الشهادة الصحية",
    type: "date",
  },
  {
    key: "health_certificate_expiry_date",
    label: "تاريخ انتهاء الشهادة الصحية",
    type: "date",
  },
  {
    key: "id_issuance_date",
    label: "تاريخ إصدار البطاقة",
    type: "date",
  },
  {
    key: "id_expiry_date",
    label: "تاريخ انتهاء البطاقة",
    type: "date",
  },
  { key: "created_by", label: "تم الإنشاء بواسطة" },
];

const PHOTO_FIELDS = [
  { key: "profilePicture", label: "الصورة الشخصية" },
  { key: "nationalIdPicture", label: "صورة البطاقة الشخصية" },
  { key: "healthCertificatePicture", label: "صورة الشهادة الصحية" },
  { key: "companyAuthorizationPicture", label: "صورة تفويض الشركة" },
  { key: "socialInsurancePicture", label: "صورة التأمينات الاجتماعية" },
  { key: "supervisorNationalIdPicture", label: "صورة بطاقة المشرف" },
];

const INITIAL_PHOTOS = {
  profilePicture: null,
  nationalIdPicture: null,
  healthCertificatePicture: null,
  companyAuthorizationPicture: null,
  socialInsurancePicture: null,
  supervisorNationalIdPicture: null,
};

/* -------------------------------------------------------------------------- */
/*                              Image crop helper                             */
/* -------------------------------------------------------------------------- */

function createCroppedImage(imageFile, croppedAreaPixels) {
  return new Promise((resolve, reject) => {
    const imageUrl = URL.createObjectURL(imageFile);
    const image = new Image();

    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");

        if (!context) {
          throw new Error("تعذر تجهيز الصورة للقص.");
        }

        const width = Math.round(croppedAreaPixels.width);
        const height = Math.round(croppedAreaPixels.height);

        canvas.width = width;
        canvas.height = height;

        context.drawImage(
          image,
          croppedAreaPixels.x,
          croppedAreaPixels.y,
          croppedAreaPixels.width,
          croppedAreaPixels.height,
          0,
          0,
          width,
          height,
        );

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(imageUrl);

            if (!blob) {
              reject(new Error("تعذر إنشاء الصورة بعد القص."));
              return;
            }

            const croppedFile = new File(
              [blob],
              `${imageFile.name.replace(/\.[^/.]+$/, "")}-cropped.jpg`,
              {
                type: "image/jpeg",
                lastModified: Date.now(),
              },
            );

            resolve(croppedFile);
          },
          "image/jpeg",
          0.92,
        );
      } catch (error) {
        URL.revokeObjectURL(imageUrl);
        reject(error);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(imageUrl);
      reject(new Error("تعذر تحميل الصورة."));
    };

    image.src = imageUrl;
  });
}

/* -------------------------------------------------------------------------- */
/*                                Crop modal                                  */
/* -------------------------------------------------------------------------- */

function ImageCropModal({ file, aspect = 1, onCancel, onConfirm }) {
  const [imageUrl, setImageUrl] = useState("");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [cropMode, setCropMode] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) return;

    const url = URL.createObjectURL(file);
    setImageUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleCropComplete = useCallback((_, croppedPixels) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  function handleUploadOriginal() {
    if (processing) return;
    onConfirm(file);
  }

  async function handleCropConfirm() {
    if (!croppedAreaPixels) {
      setError("يرجى تحديد مساحة الصورة أولاً.");
      return;
    }

    try {
      setProcessing(true);
      setError("");

      const croppedFile = await createCroppedImage(file, croppedAreaPixels);

      onConfirm(croppedFile);
    } catch (err) {
      setError(err.message || "حدث خطأ أثناء قص الصورة.");
      setProcessing(false);
    }
  }

  if (!imageUrl) return null;

  return (
    <div
      className="fixed inset-0 z-110 flex items-center justify-center overflow-y-auto bg-black/80 p-4"
      onClick={processing ? undefined : onCancel}
    >
      <div
        dir="rtl"
        className="my-4 w-full max-w-2xl rounded-xl bg-white p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-orange-700">
            {cropMode ? "قص الصورة" : "معاينة الصورة"}
          </h3>

          <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
            الصورة الأصلية محفوظة
          </span>
        </div>

        {!cropMode ? (
          <>
            <div className="flex min-h-62.5 max-h-[65vh] w-full items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-100 p-2">
              <img
                src={imageUrl}
                alt="معاينة الصورة الأصلية"
                className="max-h-[60vh] max-w-full object-contain"
              />
            </div>

            <p className="mt-3 text-sm text-gray-600">
              الصورة ظاهرة بالكامل. يمكنك رفعها كما هي، أو اختيار قص الصورة
              لتحديد جزء معين منها.
            </p>
          </>
        ) : (
          <>
            <div className="relative h-87.5 w-full overflow-hidden rounded-lg bg-gray-900 sm:h-112.5">
              <Cropper
                image={imageUrl}
                crop={crop}
                zoom={zoom}
                aspect={aspect}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={handleCropComplete}
                restrictPosition={false}
              />
            </div>

            <div className="mt-5">
              <label className="mb-2 block text-sm font-semibold">
                تكبير وتصغير الصورة
              </label>

              <input
                type="range"
                min={1}
                max={10}
                step={0.1}
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
                className="w-full accent-orange-600"
              />
            </div>

            <p className="mt-2 text-xs text-gray-500">
              حرّك الصورة وحدد الجزء الذي تريد الاحتفاظ به.
            </p>
          </>
        )}

        {error && (
          <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            className="rounded-lg bg-gray-200 px-4 py-2 hover:bg-gray-300 disabled:opacity-50"
          >
            إلغاء
          </button>

          {!cropMode ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setCropMode(true);
                  setError("");
                }}
                disabled={processing}
                className="rounded-lg border border-orange-600 px-4 py-2 text-orange-700 hover:bg-orange-50 disabled:opacity-50"
              >
                قص الصورة
              </button>

              <button
                type="button"
                onClick={handleUploadOriginal}
                disabled={processing}
                className="rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
              >
                رفع الصورة كاملة
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setCropMode(false);
                  setError("");
                }}
                disabled={processing}
                className="rounded-lg bg-gray-200 px-4 py-2 hover:bg-gray-300 disabled:opacity-50"
              >
                رجوع للمعاينة
              </button>

              <button
                type="button"
                onClick={handleCropConfirm}
                disabled={processing}
                className="rounded-lg bg-orange-600 px-4 py-2 text-white hover:bg-orange-700 disabled:opacity-50"
              >
                {processing ? "جاري تجهيز الصورة..." : "قص ورفع الصورة"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              HR date formatter                             */
/* -------------------------------------------------------------------------- */

function formatHrDate(value) {
  if (!value) return "غير متوفر";

  const dateValue = String(value).slice(0, 10);
  const parts = dateValue.split("-");

  if (parts.length === 3) {
    const [year, month, day] = parts.map(Number);

    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(day)
    ) {
      const date = new Date(year, month - 1, day);

      if (!Number.isNaN(date.getTime())) {
        return new Intl.DateTimeFormat("ar-EG", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }).format(date);
      }
    }
  }

  return dateValue;
}

/* -------------------------------------------------------------------------- */
/*                         HR safety calculation                              */
/* -------------------------------------------------------------------------- */

function isEmployeeSafe(employee) {
  if (!employee) return true;

  if (typeof employee.isSafe === "boolean") {
    return employee.isSafe;
  }

  if (employee.status === "غير سليم") {
    return false;
  }

  if (employee.status === "سليم") {
    return true;
  }

  const fireDate = employee.fireDate;

  if (!fireDate) {
    return true;
  }

  const fireYear = Number(String(fireDate).slice(0, 4));

  if (!Number.isInteger(fireYear)) {
    return true;
  }

  const currentYear = new Date().getFullYear();

  return currentYear - fireYear >= 2;
}

/* -------------------------------------------------------------------------- */
/*                              HR result component                           */
/* -------------------------------------------------------------------------- */

function HrCheckResult({ result }) {
  if (!result) return null;

  if (result.status === "loading") {
    return (
      <div className="mt-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        جاري التحقق من بيانات الموظف في نظام HR...
      </div>
    );
  }

  if (result.status === "error") {
    return (
      <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
        <p className="font-bold text-amber-800">تعذر إتمام فحص HR</p>

        <p className="mt-1 text-sm text-amber-700">
          {result.message || "تعذر الاتصال بنظام HR. يرجى المحاولة مرة أخرى."}
        </p>
      </div>
    );
  }

  // عدم العثور على الموظف يعتبر حالة سليمة ويسمح بالحفظ.
  if (!result.found || !result.employee) {
    return (
      <div className="mt-2 rounded-lg border border-green-300 bg-green-50 p-3">
        <p className="font-bold text-green-800">نتيجة فحص HR</p>

        <p className="mt-1 text-sm text-green-700">
          لم يتم العثور على بيانات موظف مطابقة في نظام HR.
        </p>
        <p className="mt-1 text-green-700">
          الحالة التعيينات: <strong>سليم</strong>
        </p>
        <p className="mt-1 text-xs text-green-700">
          يمكن متابعة حفظ بيانات المنسق.
        </p>
      </div>
    );
  }

  const employee = result.employee;
  const isSafe = isEmployeeSafe(employee);
  const fireDate = employee.fireDate;

  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="border-b border-gray-200 bg-gray-50 p-3">
        <p className="font-bold text-gray-800">
          نتيجة فحص بيانات التعيينات من HR
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2">
        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs text-gray-500">اسم الموظف</p>
          <p className="mt-1 font-bold text-gray-900">
            {employee.employeeName || "غير متوفر"}
          </p>
        </div>

        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs text-gray-500">كود الموظف في HR</p>
          <p className="mt-1 font-bold text-gray-900">
            {employee.employeeId ?? "غير متوفر"}
          </p>
        </div>

        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs text-gray-500">تاريخ بداية العمل</p>
          <p className="mt-1 font-bold text-gray-900">
            {formatHrDate(employee.startWorkDate)}
          </p>
        </div>

        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs text-gray-500">تاريخ ترك العمل</p>
          <p className="mt-1 font-bold text-gray-900">
            {fireDate ? formatHrDate(fireDate) : "لا يوجد تاريخ ترك عمل مسجل"}
          </p>
        </div>

        <div
          className={`rounded-lg border p-3 ${
            isSafe ? "border-green-300 bg-green-50" : "border-red-300 bg-red-50"
          }`}
        >
          <p className="text-xs text-gray-600">
            مرّ عامان على الأقل منذ ترك العمل؟
          </p>

          <p
            className={`mt-1 font-bold ${
              isSafe ? "text-green-700" : "text-red-700"
            }`}
          >
            {isSafe ? "نعم" : "لا"}
          </p>
        </div>

        <div
          className={`rounded-lg border p-3 ${
            isSafe ? "border-green-300 bg-green-50" : "border-red-300 bg-red-50"
          }`}
        >
          <p className="text-xs text-gray-600">حالة التعيينات</p>

          <p
            className={`mt-1 text-lg font-bold ${
              isSafe ? "text-green-700" : "text-red-700"
            }`}
          >
            {isSafe ? "سليم" : "غير سليم"}
          </p>
        </div>
      </div>

      {!isSafe && (
        <div className="mx-3 mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-bold">لا يمكن حفظ المنسق</p>
          <p className="mt-1">
            الموظف غير سليم وفقًا لمعيار مدة ترك العمل في نظام HR.
          </p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                         Create coordinator modal                           */
/* -------------------------------------------------------------------------- */

export default function CreateCoordinatorModal({
  open,
  onClose,
  onSubmit,
  saving = false,
  branches = [],
  advertisingCompanies = [],
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [photos, setPhotos] = useState(INITIAL_PHOTOS);
  const [error, setError] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState(null);

  const [securityCheck, setSecurityCheck] = useState(null);
  const [checkingSecurity, setCheckingSecurity] = useState(false);

  const [hrCheckResult, setHrCheckResult] = useState(null);
  const [checkingHr, setCheckingHr] = useState(false);

  const hrRequestIdRef = useRef(0);
  const securityRequestIdRef = useRef(0);

  const branchOptions = useMemo(
    () =>
      branches.map((branch) => ({
        value: String(branch.id),
        label: branch.a_name,
      })),
    [branches],
  );

  const advertisingCompanyOptions = useMemo(
    () =>
      advertisingCompanies.map((company) => ({
        value: String(company.id),
        label: company.name,
      })),
    [advertisingCompanies],
  );

  function updateField(key, value) {
    setForm((previous) => {
      const updatedForm = {
        ...previous,
        [key]: value,
      };

      if (key === "health_certificate_issuance_date" && value) {
        const date = new Date(`${value}T12:00:00`);
        date.setFullYear(date.getFullYear() + 1);

        updatedForm.health_certificate_expiry_date = [
          date.getFullYear(),
          String(date.getMonth() + 1).padStart(2, "0"),
          String(date.getDate()).padStart(2, "0"),
        ].join("-");
      }

      return updatedForm;
    });
  }

  /* --------------------------- Security check ---------------------------- */

  async function checkNationalId(value) {
    const nationalId = String(value || "").trim();
    const requestId = ++securityRequestIdRef.current;

    if (!nationalId) {
      setSecurityCheck(null);
      setCheckingSecurity(false);
      return { success: true, exists: false };
    }

    if (!/^\d{14}$/.test(nationalId)) {
      const result = {
        success: false,
        error: "الرقم القومي يجب أن يتكون من 14 رقمًا.",
      };

      setSecurityCheck(result);
      return result;
    }

    try {
      setCheckingSecurity(true);

      const response = await fetch(
        `${API_BASE_URL}/security/check-national-id/${encodeURIComponent(nationalId)}`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "فشل التحقق من الرقم القومي.");
      }

      const result = {
        ...data,
        national_id_number: nationalId,
      };

      if (
        requestId === securityRequestIdRef.current &&
        form.national_id_number === nationalId
      ) {
        setSecurityCheck(result);
      }

      return result;
    } catch (err) {
      const result = {
        success: false,
        error: err.message || "تعذر التحقق من الرقم القومي.",
        national_id_number: nationalId,
      };

      if (
        requestId === securityRequestIdRef.current &&
        form.national_id_number === nationalId
      ) {
        setSecurityCheck(result);
      }

      return result;
    } finally {
      if (requestId === securityRequestIdRef.current) {
        setCheckingSecurity(false);
      }
    }
  }

  /* ------------------------------ HR check ------------------------------- */

  async function checkHrNationalId(nationalId, requestId) {
    if (!/^\d{14}$/.test(nationalId)) {
      return null;
    }

    if (requestId === hrRequestIdRef.current) {
      setCheckingHr(true);
      setHrCheckResult({
        status: "loading",
        nationalId,
      });
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/hr-check/check-national-id`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ nationalId }),
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "تعذر الحصول على بيانات الموظف من نظام HR.",
        );
      }

      const result = {
        status: "completed",
        nationalId,
        found: Boolean(data.found),
        employee: data.employee || null,
      };

      if (requestId === hrRequestIdRef.current) {
        setHrCheckResult(result);
      }

      return result;
    } catch (err) {
      const result = {
        status: "error",
        nationalId,
        message:
          err.message || "تعذر الاتصال بنظام HR. يرجى المحاولة مرة أخرى.",
      };

      if (requestId === hrRequestIdRef.current) {
        setHrCheckResult(result);
      }

      return result;
    } finally {
      if (requestId === hrRequestIdRef.current) {
        setCheckingHr(false);
      }
    }
  }

  // فحص HR تلقائيًا بعد اكتمال الرقم القومي.
  useEffect(() => {
    const nationalId = form.national_id_number;
    const requestId = ++hrRequestIdRef.current;

    if (!open || !/^\d{14}$/.test(nationalId)) {
      setHrCheckResult(null);
      setCheckingHr(false);
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      checkHrNationalId(nationalId, requestId);
    }, 400);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [form.national_id_number, open]);

  function handleNationalIdChange(value) {
    const nationalId = value.replace(/\D/g, "").slice(0, 14);

    // إبطال أي نتائج تخص الرقم السابق.
    hrRequestIdRef.current += 1;
    securityRequestIdRef.current += 1;

    updateField("national_id_number", nationalId);

    setSecurityCheck(null);
    setCheckingSecurity(false);
    setHrCheckResult(null);
    setCheckingHr(false);
    setError("");
  }

  /* ----------------------------- Photo upload ---------------------------- */

  function handlePhotoChange(event, photoKey) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("يرجى اختيار صورة بصيغة JPEG أو PNG أو WebP.");
      return;
    }

    setError("");

    setPendingPhoto({
      key: photoKey,
      file,
    });
  }

  function handlePhotoConfirm(selectedFile) {
    if (!pendingPhoto) return;

    setPhotos((previous) => ({
      ...previous,
      [pendingPhoto.key]: selectedFile,
    }));

    setPendingPhoto(null);
  }

  function handlePhotoCancel() {
    setPendingPhoto(null);
  }

  /* ------------------------------- Submit -------------------------------- */

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!form.code.trim()) {
      setError("يرجى إدخال كود المنسق.");
      return;
    }

    if (!form.name.trim()) {
      setError("يرجى إدخال اسم المنسق.");
      return;
    }

    if (!form.branch) {
      setError("يرجى اختيار الفرع.");
      return;
    }

    const nationalId = form.national_id_number.trim();

    if (nationalId) {
      if (!/^\d{14}$/.test(nationalId)) {
        setError("الرقم القومي يجب أن يتكون من 14 رقمًا.");
        return;
      }

      // إعادة فحص الأمن قبل الحفظ.
      const securityResult = await checkNationalId(nationalId);

      if (form.national_id_number !== nationalId) {
        setError("تم تغيير الرقم القومي. يرجى مراجعة نتيجة الفحص.");
        return;
      }

      if (!securityResult.success) {
        setError(
          securityResult.error || "تعذر التحقق من الرقم القومي في إدارة الأمن.",
        );
        return;
      }

      if (securityResult.blocked) {
        setError(
          "لا يمكن إضافة هذا الشخص لأنه مسجل بحالة بلوك في إدارة الأمن.",
        );
        return;
      }

      // فحص HR قبل الحفظ، حتى لو لم ينته الفحص التلقائي.
      let hrResult = hrCheckResult;

      if (
        !hrResult ||
        hrResult.nationalId !== nationalId ||
        hrResult.status !== "completed"
      ) {
        const requestId = ++hrRequestIdRef.current;

        hrResult = await checkHrNationalId(nationalId, requestId);
      }

      if (form.national_id_number !== nationalId) {
        setError("تم تغيير الرقم القومي أثناء الفحص. يرجى إعادة المحاولة.");
        return;
      }

      if (!hrResult || hrResult.status === "error") {
        setError(
          hrResult?.message ||
            "تعذر إتمام فحص HR. يرجى المحاولة مرة أخرى قبل الحفظ.",
        );
        return;
      }

      if (hrResult.status !== "completed") {
        setError("لم تكتمل نتيجة فحص HR. يرجى المحاولة مرة أخرى.");
        return;
      }

      // منع الحفظ فقط إذا تم العثور على الموظف وكانت حالته غير سليمة.
      // found: false تعتبر حالة سليمة ويسمح بالحفظ.
      if (
        hrResult.found &&
        hrResult.employee &&
        !isEmployeeSafe(hrResult.employee)
      ) {
        setError(
          "لا يمكن حفظ المنسق: حالة التعيينات غير سليم، لأن تاريخ ترك العمل أقل من سنتين.",
        );
        return;
      }
    }

    try {
      const formData = new FormData();

      Object.entries({
        ...form,
        code: form.code.trim(),
        name: form.name.trim(),
        number_of_print_copies:
          form.number_of_print_copies === ""
            ? ""
            : Number(form.number_of_print_copies),
        advertising_company_id: form.advertising_company_id || "",
      }).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      });

      PHOTO_FIELDS.forEach((photo) => {
        const file = photos[photo.key];

        if (file instanceof File) {
          formData.append(photo.key, file);
        }
      });

      await onSubmit(formData);

      setForm({ ...INITIAL_FORM });
      setPhotos({ ...INITIAL_PHOTOS });
      setPendingPhoto(null);
      setSecurityCheck(null);
      setHrCheckResult(null);
      setCheckingHr(false);
      setError("");
    } catch (err) {
      setError(err.message || "فشل إنشاء المنسق.");
    }
  }

  function handleClose() {
    if (saving) return;

    hrRequestIdRef.current += 1;
    securityRequestIdRef.current += 1;

    setHrCheckResult(null);
    setSecurityCheck(null);
    setCheckingHr(false);
    setCheckingSecurity(false);
    setError("");

    onClose();
  }

  const inputClasses =
    "w-full rounded-lg border border-gray-300 bg-white p-2.5 focus:border-orange-500 focus:outline-none";

  const hrIsUnsafe =
    hrCheckResult?.status === "completed" &&
    hrCheckResult?.found === true &&
    Boolean(hrCheckResult?.employee) &&
    !isEmployeeSafe(hrCheckResult.employee);

  const hrIsNotChecked =
    Boolean(form.national_id_number) &&
    hrCheckResult?.nationalId !== form.national_id_number;

  if (!open) return null;

  return (
    <>
      <div
        dir="rtl"
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
        onClick={saving ? undefined : handleClose}
      >
        <div
          className="my-8 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          {/* Header */}
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold text-orange-700">
              إضافة منسق جديد
            </h2>

            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="rounded-lg bg-gray-200 px-4 py-2 hover:bg-gray-300 disabled:opacity-50"
            >
              إغلاق
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Basic fields */}
              {FIELDS.map((field) => (
                <div key={field.key}>
                  <label className="mb-1 block text-sm font-semibold">
                    {field.label}
                  </label>

                  {field.key === "national_id_number" ? (
                    <>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={14}
                        value={form.national_id_number}
                        disabled={saving}
                        onChange={(event) =>
                          handleNationalIdChange(event.target.value)
                        }
                        onBlur={(event) => checkNationalId(event.target.value)}
                        className={inputClasses}
                        placeholder="أدخل الرقم القومي المكون من 14 رقمًا"
                      />

                      {/* Security result */}
                      {checkingSecurity && (
                        <p className="mt-2 text-sm text-gray-500">
                          جاري التحقق من الرقم القومي في إدارة الأمن...
                        </p>
                      )}

                      {securityCheck?.blocked && (
                        <div className="mt-2 rounded-lg border border-red-300 bg-red-50 p-3 text-red-700">
                          <p className="font-bold">
                            هذا الشخص مسجل بحالة بلوك في إدارة الأمن!
                          </p>

                          {securityCheck.notes && (
                            <p className="mt-1 text-sm">
                              الملاحظات: {securityCheck.notes}
                            </p>
                          )}
                        </div>
                      )}

                      {securityCheck?.exists && !securityCheck.blocked && (
                        <div className="mt-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
                          هذا الشخص مسجل في إدارة الأمن، وحالته:{" "}
                          <strong>{securityCheck.security_status}</strong>
                        </div>
                      )}

                      {securityCheck &&
                        securityCheck.success &&
                        !securityCheck.exists &&
                        !securityCheck.error && (
                          <div className="mt-2 rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800">
                            <p className="font-bold">
                              رقم قومي جديد، غير مسجل في إدارة الأمن.
                            </p>

                            <p className="mt-1">
                              الحالة الأمنية: <strong>سليم</strong>
                            </p>
                          </div>
                        )}

                      {securityCheck?.error && (
                        <p className="mt-2 text-sm text-red-600">
                          {securityCheck.error}
                        </p>
                      )}

                      {/* HR result */}
                      <HrCheckResult result={hrCheckResult} />
                    </>
                  ) : (
                    <input
                      type={field.type || "text"}
                      required={Boolean(field.required)}
                      min={field.type === "number" ? 0 : undefined}
                      value={form[field.key] ?? ""}
                      disabled={saving}
                      onChange={(event) =>
                        updateField(field.key, event.target.value)
                      }
                      className={inputClasses}
                    />
                  )}
                </div>
              ))}

              {/* Company / Supplier */}
              <div>
                <label className="mb-2 block text-sm font-semibold">
                  الشركة / المورد
                </label>

                <SearchableSelect
                  endpoint="retail/suppliers/search"
                  value={form.company_name}
                  onChange={(value) => updateField("company_name", value)}
                  placeholder="ابحث عن الشركة / المورد..."
                  isDisabled={saving}
                  isClearable
                />
              </div>

              {/* Branch */}
              <div>
                <label className="mb-2 block text-sm font-semibold">
                  الفرع
                </label>

                <SearchableSelect
                  options={branchOptions}
                  value={form.branch}
                  onChange={(value) => updateField("branch", value)}
                  placeholder="ابحث عن الفرع..."
                  isDisabled={saving}
                  isClearable
                />
              </div>

              {/* Advertising company */}
              <div>
                <label className="mb-2 block text-sm font-semibold">
                  شركة الدعاية
                </label>

                <SearchableSelect
                  options={advertisingCompanyOptions}
                  value={form.advertising_company_id}
                  onChange={(value) =>
                    updateField("advertising_company_id", value)
                  }
                  placeholder="ابحث عن شركة الدعاية..."
                  isDisabled={saving}
                  isClearable
                />
              </div>

              {/* Governorate */}
              <div>
                <label className="mb-1 block text-sm font-semibold">
                  المحافظة
                </label>

                <select
                  value={form.governorate}
                  disabled={saving}
                  onChange={(event) =>
                    updateField("governorate", event.target.value)
                  }
                  className={inputClasses}
                >
                  <option value="">اختر المحافظة</option>
                  <option value="القاهرة">القاهرة</option>
                  <option value="الإسكندرية">الإسكندرية</option>
                  <option value="البحر الأحمر">البحر الأحمر</option>
                </select>
              </div>

              {/* Job */}
              <div>
                <label className="mb-1 block text-sm font-semibold">
                  الوظيفة
                </label>

                <select
                  value={form.job}
                  disabled={saving}
                  onChange={(event) => updateField("job", event.target.value)}
                  className={inputClasses}
                >
                  <option value="منسق">منسق</option>
                  <option value="منسقة">منسقة</option>
                  <option value="مندوب">مندوب</option>
                  <option value="مندوبة">مندوبة</option>
                </select>
              </div>

              {/* Status */}
              <div>
                <label className="mb-1 block text-sm font-semibold">
                  الحالة
                </label>

                <select
                  value={form.states}
                  disabled={saving}
                  onChange={(event) =>
                    updateField("states", event.target.value)
                  }
                  className={inputClasses}
                >
                  <option value="مفعل">مفعل</option>
                  <option value="غير مفعل">غير مفعل</option>
                  <option value="مؤقت">مؤقت</option>
                </select>
              </div>

              {/* Email discount */}
              <div>
                <label className="mb-1 block text-sm font-semibold">
                  خصم إيميل
                </label>

                <select
                  value={form.email_discount}
                  disabled={saving}
                  onChange={(event) =>
                    updateField("email_discount", event.target.value)
                  }
                  className={inputClasses}
                >
                  <option value="لا">لا</option>
                  <option value="نعم">نعم</option>
                </select>
              </div>

              {/* Notes */}
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-semibold">
                  ملاحظات
                </label>

                <textarea
                  rows={3}
                  value={form.notes}
                  disabled={saving}
                  onChange={(event) => updateField("notes", event.target.value)}
                  className={inputClasses}
                />
              </div>

              {/* Photos */}
              <div className="sm:col-span-2">
                <h3 className="mb-3 font-bold text-gray-800">صور المستندات</h3>

                <p className="mb-3 text-sm text-gray-500">
                  بعد اختيار الصورة يمكنك رفعها كاملة أو قص الجزء الذي تريده.
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {PHOTO_FIELDS.map((photo) => (
                    <label
                      key={photo.key}
                      className="flex cursor-pointer flex-col gap-2 rounded-lg border border-orange-200 p-3 transition hover:border-orange-500 hover:bg-orange-50"
                    >
                      <span className="font-semibold text-gray-800">
                        {photo.label}
                      </span>

                      <span className="break-all text-sm text-orange-700">
                        {photos[photo.key]?.name || "لم يتم اختيار صورة"}
                      </span>

                      <span className="text-xs text-gray-500">
                        اضغط لاختيار صورة
                      </span>

                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={saving}
                        className="w-full text-sm"
                        onChange={(event) =>
                          handlePhotoChange(event, photo.key)
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Error */}
            {error && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-red-50 p-3 text-red-700"
              >
                {error}
              </p>
            )}

            {/* Footer */}
            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={
                  saving ||
                  checkingSecurity ||
                  checkingHr ||
                  Boolean(pendingPhoto) ||
                  Boolean(securityCheck?.blocked) ||
                  hrIsUnsafe ||
                  hrIsNotChecked
                }
                className="rounded-lg bg-orange-600 px-5 py-2.5 text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "جاري الحفظ..."
                  : checkingSecurity || checkingHr
                    ? "جاري التحقق..."
                    : hrIsUnsafe
                      ? "غير مسموح بالحفظ - غير سليم"
                      : "حفظ المنسق"}
              </button>

              <button
                type="button"
                onClick={handleClose}
                disabled={saving}
                className="rounded-lg bg-gray-200 px-5 py-2.5 hover:bg-gray-300 disabled:opacity-50"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      </div>

      {pendingPhoto && (
        <ImageCropModal
          file={pendingPhoto.file}
          aspect={pendingPhoto.key === "profilePicture" ? 1 : 4 / 3}
          onCancel={handlePhotoCancel}
          onConfirm={handlePhotoConfirm}
        />
      )}
    </>
  );
}
