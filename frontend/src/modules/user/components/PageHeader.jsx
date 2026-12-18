import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";

/**
 * Urban-Company-style page header for customer pages.
 *  - Mobile: a plain sticky white bar with a back arrow and the page title.
 *  - Desktop: the usual TopNav, then the back arrow and title under it.
 * `back` is a path, a function, or omitted to go one step back in history.
 * `right` is an optional slot for an action on the right of the bar.
 */
const PageHeader = ({ title, subtitle, back, right = null }) => {
  const navigate = useNavigate();
  const goBack = () => {
    if (typeof back === "function") return back();
    if (typeof back === "string") return navigate(back);
    if (window.history.length > 1) return navigate(-1);
    return navigate("/home");
  };

  return (
    <>
      <div className="hidden md:block"><TopNav /></div>
      <div className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur md:static md:bg-transparent md:backdrop-blur-none">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-2 md:mt-4 md:px-4">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-900 hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-semibold leading-tight text-slate-900 dark:text-white">{title}</h1>
            {subtitle && <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          {right}
        </div>
      </div>
    </>
  );
};

export default PageHeader;
