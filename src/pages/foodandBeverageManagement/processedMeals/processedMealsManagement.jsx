
import { useNavigate } from "react-router-dom";
import Header from "../../../components/header";
import { useAuth } from "../../../context/authContext";
import { hasPermission } from "../../../helpers/permissions";

const foodDevelopmentScreens = [
  {
    title: "تكلفة التصنيع",
    description:
      "إدارة منتجات الوجبات المصنعة والخامات والمكونات المستخدمة، ومتابعة تكاليف التصنيع وحساب تكلفة إنتاج كل منتج.",
    icon: "🍕",
    path: "/foodandBeverageManagement/processedMeals/manufacturing",
    number: "01",
    permission: 61,
  },
  {
    title: "هوامش الربح",
    description:
      "إدارة وتحديد هوامش الربح لمنتجات الوجبات المصنعة ومراجعة تكاليف التصنيع وتحديد أسعار البيع المناسبة.",
    icon: "💰",
    path: "/foodandBeverageManagement/processedMeals/margins",
    number: "02",
    permission: 62,
  },
  {
    title: "تقارير",
    description:
      "مراجعة تكاليف منتجات الوجبات المصنعة ومقارنتها بالتكاليف السابقة وأسعار البيع الحالية، ومتابعة نسب الزيادة واقتراح أسعار بيع جديدة.",
    icon: "📊",
    path: "/foodandBeverageManagement/processedMeals/reports",
    number: "03",
    permission: 63,
  },
];

function ProcessedMealsManagement() {
  const navigate = useNavigate();
  const { user, isAuthLoading } = useAuth();

  // عرض الشاشات التي يمتلك المستخدم صلاحيتها فقط
  const visibleScreens = foodDevelopmentScreens.filter((screen) =>
    hasPermission(user, screen.permission)
  );

  // انتظار تحميل بيانات المستخدم والصلاحيات
  if (isAuthLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="text-center">
          <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-red-200 border-t-red-600" />

          <p className="text-sm font-semibold text-slate-600">
            جاري تحميل الصلاحيات...
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="sticky top-0 z-50">
        <Header user={true} />
      </div>

      <main
        dir="rtl"
        className="min-h-screen bg-slate-100 px-4 py-8 sm:px-8"
      >
        <div className="mb-10 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:px-7">
          <div>
            <h3 className="font-extrabold text-slate-800">
              منظومة تسعير المنتجات المصنعة
            </h3>

            <p className="mt-2 text-sm leading-7 text-slate-500">
              إدارة تكاليف تصنيع المنتجات المصنعة وتحديد هوامش الربح وأسعار البيع.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate("/foodandBeverageManagement")}
            className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-6 py-3 font-bold text-white transition hover:bg-slate-900"
          >
            <span>العودة إلى إدارة الأغذية والمشروبات</span>
            <span>←</span>
          </button>
        </div>

        <div className="mx-auto max-w-7xl">
          {/* Breadcrumb */}
          <div className="mb-6 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-400">
            <button
              type="button"
              onClick={() => navigate("/foodandBeverageManagement")}
              className="transition hover:text-red-600"
            >
              إدارة الأغذية والمشروبات
            </button>

            <span>/</span>

            <span className="text-red-600">
              إدارة قطاع المنتجات المصنعة
            </span>
          </div>

          {/* Header */}
          <div className="mb-10 overflow-hidden rounded-3xl bg-linear-to-l from-red-700 via-red-600 to-orange-500 shadow-lg">
            <div className="relative overflow-hidden px-6 py-10 sm:px-10">
              {/* Decorative circles */}
              <div className="absolute -left-16 -top-20 h-64 w-64 rounded-full bg-white/10" />

              <div className="absolute -bottom-28 right-1/3 h-72 w-72 rounded-full bg-white/10" />

              <div className="relative flex flex-col justify-between gap-7 md:flex-row md:items-center">
                <div>
                  <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl border border-white/20 bg-white/20 text-5xl shadow-lg backdrop-blur-sm">
                    🍕
                  </div>

                  <h1 className="text-3xl font-extrabold text-white sm:text-4xl">
                    إدارة قطاع المنتجات المصنعة
                  </h1>

                  <p className="mt-4 max-w-2xl text-sm leading-8 text-red-50 sm:text-base">
                    منظومة إدارة تكاليف تصنيع المنتجات المصنعة ومكوناتها،
                    وتحديد هوامش الربح ومتابعة أسعار البيع والتقارير الخاصة بالمنتجات.
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row md:flex-col">
                  <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/15 px-5 py-4 backdrop-blur-sm">
                    <span className="flex h-3 w-3 rounded-full bg-green-300 shadow-[0_0_10px_rgba(134,239,172,0.8)]" />

                    <div>
                      <p className="text-xs text-red-100">
                        حالة القطاع
                      </p>

                      <p className="mt-1 font-bold text-white">
                        متاح للعمل
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/20 bg-white/15 px-5 py-4 backdrop-blur-sm">
                    <p className="text-xs text-red-100">
                      الشاشات المتاحة
                    </p>

                    <p className="mt-1 text-2xl font-extrabold text-white">
                      {String(visibleScreens.length).padStart(2, "0")}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section Title */}
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-800">
                شاشات إدارة المنتجات المصنعة
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                اختر إحدى الخدمات المتاحة لحسابك للبدء في إدارة بيانات القطاع.
              </p>
            </div>

            <span className="w-fit rounded-xl border border-red-100 bg-red-50 px-4 py-2 text-sm font-bold text-red-700">
              قطاع المنتجات المصنعة
            </span>
          </div>

          {/* Pricing Screens */}
          {visibleScreens.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {visibleScreens.map((screen) => (
                <button
                  key={screen.path}
                  type="button"
                  onClick={() => navigate(screen.path)}
                  className="group relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 text-right shadow-sm transition duration-300 hover:-translate-y-2 hover:border-red-300 hover:shadow-xl sm:p-8"
                >
                  {/* Decorative Background */}
                  <div className="absolute -left-12 -top-12 h-40 w-40 rounded-full bg-red-50 opacity-70 transition duration-500 group-hover:scale-150" />

                  <div className="relative">
                    <div className="mb-7 flex items-center justify-between">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-4xl transition duration-300 group-hover:scale-110 group-hover:bg-red-100">
                        {screen.icon}
                      </div>

                      <span className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-extrabold text-slate-400 transition group-hover:bg-red-50 group-hover:text-red-600">
                        {screen.number}
                      </span>
                    </div>

                    <h3 className="text-xl font-extrabold text-slate-800 transition group-hover:text-red-600 sm:text-2xl">
                      {screen.title}
                    </h3>

                    <p className="mt-4 min-h-16 text-sm leading-8 text-slate-500">
                      {screen.description}
                    </p>

                    <div className="mt-7 flex items-center justify-between border-t border-slate-100 pt-5">
                      <span className="text-sm font-extrabold text-slate-700 transition group-hover:text-red-600">
                        الدخول إلى الشاشة
                      </span>

                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-l from-red-700 to-orange-500 text-xl text-white shadow-md transition duration-300 group-hover:-translate-x-1">
                        ←
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
              <div className="mb-4 text-5xl">🔒</div>

              <h3 className="text-xl font-extrabold text-slate-800">
                لا توجد شاشات متاحة
              </h3>

              <p className="mt-3 text-sm leading-7 text-slate-500">
                لا يمتلك حسابك صلاحية الوصول إلى أي شاشة داخل قطاع المنتجات
                المصنعة. يرجى التواصل مع مسؤول النظام لمنحك الصلاحيات المطلوبة.
              </p>
            </div>
          )}
        </div>
      </main>
    </>
  );
}

export default ProcessedMealsManagement;
